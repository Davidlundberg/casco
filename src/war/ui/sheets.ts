import { btn, cap, h } from '../../ui/dom';
import type { Army, Battle, Choice, Colony, Ending, Mirror, News, Order, Person, Stores, Tactic, Town, Turn, War } from '../types';
import { BUILDING, eye, face, leanOf, LEAN_WORDS, mark, roadMark, storeIcon, svg } from './art';
import { gauge, TICKS } from './hud';
import { loadPaint, put, sprite } from './paint';

export const num = (n: number) => n.toLocaleString('en-US');
/** the rules write plain figures; a count of a thousand or more gets its comma, a year does not */
export const told = (text: string) => text.replace(/\b\d{4,5}(?= (?:\w+ )?(?:men|regulars|townsmen)\b)/g, (n) => num(Number(n)));

/** the rules end an order's words with what it may set off; that sentence is shown as a warning */
export const warned = (text: string): (string | Node)[] => {
  const at = text.indexOf('This may bring');
  return at < 0 ? [text] : [text.slice(0, at), h('span', { class: 'w-warn' }, text.slice(at))];
};

/** where a road stands, with its next step on a line of its own */
const nowLines = (now: string) => {
  const at = now.indexOf('Next:');
  return at < 0 ? [h('p', { class: 'w-now' }, told(now))] : [h('p', { class: 'w-now' }, told(now.slice(0, at).trim())), h('p', { class: 'w-nextstep' }, told(now.slice(at)))];
};

export type Group = Choice['group'];
export const GROUPS: Group[] = ['Build', 'People', 'Secret', 'Army'];

const card = (label: string, cls: string, ...kids: (Node | null | false)[]) =>
  h('div', { class: `w-scrim ${cls}` }, h('section', { class: 'w-card linen', role: 'dialog', 'aria-label': label }, ...kids));
const sheet = (label: string, cls: string, ...kids: (Node | null | false)[]) =>
  h('section', { class: `w-sheet wood ${cls}`, role: 'dialog', 'aria-label': label }, ...kids);

export function costRow(c: Partial<Stores>) {
  const parts = (['coin', 'powder', 'influence'] as const).filter((k) => c[k]);
  if (!parts.length) return null;
  return h('span', { class: 'w-cost', 'aria-label': `costs ${parts.map((k) => `${c[k]} ${k}`).join(', ')}` },
    ...parts.map((k) => h('span', { class: 'w-price' }, storeIcon(k), h('span', {}, String(c[k])))));
}

/** one order, everything about it, and why not when it cannot be given */
export function choiceRow(c: Choice, people: War['people'], lit: boolean, onTap: () => void) {
  const who = c.person ? people[c.person] : null;
  return btn([
    who ? face(who, 'small') : null,
    h('span', { class: 'w-optbody' },
      h('span', { class: 'w-opthead' }, h('b', {}, c.title), c.road ? roadMark(c.road) : null),
      h('span', { class: 'w-does' }, ...warned(c.does)),
      costRow(c.cost),
      c.risk ? h('span', { class: 'w-risk' }, c.risk) : null,
      who && c.says ? h('span', { class: 'w-says' }, `${who.name}: \u201C${c.says}\u201D`) : null,
      c.blocked ? h('span', { class: 'w-why' }, c.blocked) : null),
  ], onTap, { class: `w-opt choice wood${c.blocked ? ' blocked' : ''}${lit ? ' lit' : ''}`, 'data-key': c.key, 'aria-disabled': c.blocked ? 'true' : null, 'aria-pressed': lit ? 'true' : 'false' });
}
const giveKey = (picked: Choice | undefined, give: (c: Choice) => void, refused: (why: string) => void) =>
  btn(picked ? 'Give the order' : 'Pick an order', () => (picked ? give(picked) : refused('Tap an order above first.')),
    { class: `key brass w-give${picked ? '' : ' idle'}`, 'data-go': 'give' });

/** open ones first; what cannot be done now sits below, with why */
const ordered = (list: Choice[], first: string | null = null) => [...list].sort((a, b) => Number(b.key === first) - Number(a.key === first) || Number(!!a.blocked) - Number(!!b.blocked));

/* ---------- a town ---------- */
/** a painted thumbnail of a building, drawn once its sheet has arrived */
function thumb(art: string) {
  const c = document.createElement('canvas');
  const res = Math.min(2, devicePixelRatio || 1);
  c.width = 56 * res; c.height = 46 * res;
  c.className = 'w-thumb';
  const g = c.getContext('2d')!;
  g.scale(res, res);
  let tries = 0;
  const draw = () => {
    const s = sprite(art);
    if (!s) { if (tries++ < 40) setTimeout(draw, 250); return; }
    const k = Math.min(54 / (s.w / s.d), 44 / (s.h / s.d));
    put(g, s, 28 + ((s.ax - s.w / 2) / s.d) * k, 45 - ((s.h - s.ay) / s.d) * k, k);
    c.dataset.painted = art;
  };
  void loadPaint().then(draw);
  return c;
}
function plots(town: Town, going: Choice[]) {
  const pips = (n: number) => h('span', { class: 'w-pips', role: 'img', 'aria-label': `level ${n} of 3` },
    ...[1, 2, 3].map((i) => h('i', { class: i <= n ? 'on' : '' })));
  const bigger = (id: string) => going.some((c) => c.key.endsWith(`|${id}`));
  const built = town.built.map((b) => h('div', { class: `w-plot built${bigger(b.id) ? ' going' : ''}`, 'data-built-plot': b.id },
    thumb(BUILDING[b.id]?.art ?? 'cabin'), h('span', {}, cap(b.name)), pips(b.level), bigger(b.id) ? h('small', {}, 'enlarging') : null));
  // what has been ordered this turn stands as a marked plot until the turn plays
  const rising = going.filter((c) => c.kind === 'build' && BUILDING[c.key.split('|')[2]!] && !town.built.some((b) => c.key.endsWith(`|${b.id}`)))
    .map((c) => h('div', { class: 'w-plot going' }, thumb('frame'), h('span', {}, c.title.replace(/^(Build|Enlarge|Finish) (a |the )?(great )?/, '')), h('small', {}, 'going up')));
  const empty = Array.from({ length: Math.max(0, town.places - built.length - rising.length) }, () => h('div', { class: 'w-plot empty' }, h('span', {}, 'Empty plot')));
  return h('div', { class: 'w-plots', 'aria-label': `${built.length} of ${town.places} building places used` }, ...built, ...rising, ...empty);
}

export function leanBar(lean: number) {
  const x = (v: number) => 4 + ((Math.max(-100, Math.min(100, v)) + 100) / 200) * 192;
  const s = svg('svg', { viewBox: '0 0 200 14', preserveAspectRatio: 'none', class: 'w-lean-bar', 'aria-hidden': 'true' });
  const band = (from: number, to: number, fill: string) => svg('rect', { x: x(from), y: 4, width: x(to) - x(from), height: 6, fill });
  s.append(band(-100, -34, '#9c2f22'), band(-34, 34, '#c9b57e'), band(34, 100, '#3d77bd'));
  s.append(svg('rect', { x: x(lean) - 2.5, y: 0, width: 5, height: 14, fill: '#fff', stroke: '#1b1006', class: 'w-at' }));
  return h('div', { class: 'w-leanline', role: 'img', 'aria-label': `lean ${lean} on a scale from the Crown to yours` },
    h('small', {}, 'Crown'), s, h('small', {}, 'Yours'));
}

export function townSheet(o: {
  town: Town; choices: Choice[]; people: War['people']; lit: string | null; tab: Group; rumour: string; orders: Order[];
  show(tab: Group): void; select(key: string): void; refused(why: string): void; give(c: Choice): void; back(): void;
}) {
  const { town } = o;
  const groups = GROUPS.filter((g) => o.choices.some((c) => c.group === g) || (g === 'Build' && town.built.length > 0));
  const tab = groups.includes(o.tab) ? o.tab : (groups[0] ?? 'Build');
  const picked = o.choices.find((c) => c.key === o.lit && !c.blocked && c.group === tab);
  const lean = leanOf(town.lean);
  const head = h('header', { class: 'w-place' },
    h('h2', {}, town.name, h('small', {}, town.sizeName)),
    h('p', { class: 'w-gold w-standing' }, mark(lean), ` ${LEAN_WORDS[lean]}${town.held === 'crown' ? ', regulars hold it' : town.held === 'us' ? ', your men hold it' : ''}`,
      town.spy ? h('span', { class: 'w-eyes' }, eye(), ' your eyes') : null),
    leanBar(town.lean),
    h('p', { class: 'w-gives' }, town.gives));
  const tabs = h('div', { class: 'w-tabs', role: 'tablist' }, ...groups.map((g) => btn(g, () => o.show(g), {
    class: `w-tab ${g === tab ? 'brass on' : 'wood'}`, role: 'tab', 'aria-selected': g === tab ? 'true' : 'false', 'data-tab': g,
  })));
  const mine = o.choices.filter((c) => c.group === tab);
  const going = o.choices.filter((c) => c.group === 'Build' && o.orders.some((x) => x.key === c.key));
  const list = h('div', { class: 'w-list' });
  if (tab === 'Build') list.append(plots(town, going));
  if ((tab === 'Secret' || tab === 'Army') && town.id === 'boston' && o.rumour) list.append(h('p', { class: 'w-rumour' }, o.rumour));
  list.append(...ordered(mine, o.lit).map((c) => choiceRow(c, o.people, picked === c, () => (c.blocked ? o.refused(c.blocked) : o.select(c.key)))));
  if (!o.choices.length) list.append(h('p', {}, 'Nothing can be ordered here now.'));
  return sheet(town.name, 'w-town-sheet', head, groups.length ? tabs : null, list,
    h('div', { class: 'w-btns' }, btn('Back', o.back, { class: 'key iron' }), giveKey(picked, o.give, o.refused)));
}

/* ---------- the cause ---------- */
function seal(c: Colony, onTap: () => void) {
  const r = 20, len = 2 * Math.PI * r;
  const s = svg('svg', { viewBox: '0 0 48 48', class: 'w-seal-art', 'aria-hidden': 'true' });
  s.append(svg('circle', { cx: 24, cy: 24, r: 23, fill: c.with ? '#8e2a17' : '#3d2616', stroke: '#1b1006', 'stroke-width': 1.5 }),
    svg('circle', { cx: 24, cy: 24, r, fill: 'none', stroke: '#1b1006', 'stroke-width': 4 }),
    svg('circle', { cx: 24, cy: 24, r, fill: 'none', stroke: c.with ? '#ffe29a' : '#c7a055', 'stroke-width': 3, 'stroke-dasharray': `${(len * Math.max(0, Math.min(100, c.lean))) / 100} ${len}`, transform: 'rotate(-90 24 24)' }));
  const t = svg('text', { x: 24, y: 29, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: c.with ? '#fff1cf' : '#d8c8a4' });
  t.textContent = c.id.toUpperCase();
  s.append(t);
  return btn([s, h('small', {}, c.name)], onTap, { class: `w-seal${c.with ? ' with' : ''}`, 'data-colony': c.id, 'aria-label': `${c.name}, ${c.with ? 'stands with you' : 'not yet with you'}, lean ${c.lean} of 100` });
}

export function causeSheet(o: {
  war: War; choices: Choice[]; lit: string | null; open: string | null;
  policy(id: War['policies'][number]['id']): void; select(key: string): void; expand(title: string | null): void;
  refused(why: string): void; give(c: Choice): void; back(): void;
}) {
  const w = o.war;
  const picked = o.choices.find((c) => c.key === o.lit && !c.blocked);
  const row = (c: Choice) => choiceRow(c, w.people, picked === c, () => (c.blocked ? o.refused(c.blocked) : o.select(c.key)));
  const roads = w.roads.map((r) => {
    const g = gauge(r.part * 100, r.id);
    return h('article', { class: `w-roadcard wood${r.done ? ' done' : ''}`, 'data-road-card': r.id },
      h('header', {}, roadMark(r.id), h('h4', {}, r.title), r.done ? h('em', { class: 'w-done' }, '\u2605 done') : null),
      h('p', {}, r.need), g.el, ...nowLines(r.now));
  });
  const temper = gauge(w.temper, 'temper big', true);
  const ticks = h('div', { class: 'w-ticknames', 'aria-hidden': 'true' }, ...TICKS.map(([at, name]) => {
    const el = h('span', {}, name);
    el.style.left = `${at}%`;
    return el;
  }));
  const will = gauge(w.will, 'will big');
  const count = w.colonies.filter((c) => c.with).length;

  // orders in no town: several people can write to the same colony, so those sit under its name
  const to = (c: Choice) => w.colonies.find((col) => c.title.endsWith(col.name))?.name ?? c.title;
  const byName = new Map<string, Choice[]>();
  for (const c of o.choices) byName.set(to(c), [...(byName.get(to(c)) ?? []), c]);
  const names = [...byName].sort((a, b) => Number(a[1].every((c) => c.blocked)) - Number(b[1].every((c) => c.blocked)));
  const abroad: HTMLElement[] = [];
  for (const [name, list] of names) {
    if (list.length === 1) { abroad.push(row(list[0]!)); continue; }
    const open = o.open === name || list.some((c) => c.key === o.lit);
    const dead = list.every((c) => c.blocked);
    abroad.push(btn([h('b', {}, `Letters to ${name}`), h('small', {}, dead ? list[0]!.blocked! : list.map((c) => (c.person ? w.people[c.person].name : '')).filter(Boolean).join(', '))],
      () => o.expand(open ? null : name), { class: `w-group wood${dead ? ' blocked' : ''}`, 'data-group': name, 'aria-expanded': String(open) }));
    if (open) abroad.push(...ordered(list).map((c) => { const el = row(c); el.classList.add('sub'); return el; }));
  }
  const seals = h('div', { class: 'w-seals' }, ...w.colonies.map((c) => seal(c, () => {
    if (!byName.has(c.name)) { o.refused(c.with ? `${c.name} stands with you.` : `No letter can go to ${c.name} just now.`); return; }
    o.expand(c.name);
  })));

  const switches = w.policies.map((p) => btn([
    h('span', { class: 'w-switch', 'aria-hidden': 'true' }, h('i')),
    h('span', { class: 'w-optbody' }, h('b', {}, p.title), h('span', { class: 'w-does' }, ...warned(p.does)), p.blocked ? h('span', { class: 'w-why' }, p.blocked) : null,
      h('em', {}, p.on ? 'On' : 'Off')),
  ], () => (p.blocked ? o.refused(p.blocked) : o.policy(p.id)), {
    class: `w-policy wood${p.on ? ' on' : ''}${p.blocked ? ' blocked' : ''}${o.lit === `policy:${p.id}` && !p.on ? ' lit' : ''}`, role: 'switch', 'aria-checked': p.on ? 'true' : 'false', 'aria-label': p.title, 'data-policy': p.id, 'aria-disabled': p.blocked ? 'true' : null,
  }));

  const list = h('div', { class: 'w-list w-cause-list' },
    ...roads,
    h('h3', {}, "The Crown's temper"), h('div', { class: 'w-meter' }, h('div', { class: 'w-meterrow' }, temper.el, h('b', {}, String(w.temper))), ticks, h('p', {}, w.temperSays)),
    h('h3', {}, "London's will"), h('div', { class: 'w-meter' }, h('div', { class: 'w-meterrow' }, will.el, h('b', {}, String(Math.ceil(w.will)))), h('p', {}, w.willSays)),
    h('h3', {}, 'The thirteen colonies'), h('p', { class: 'w-count' }, `${count} of ${w.colonies.length} stand with you`), seals,
    h('h3', {}, 'Standing choices'), ...switches,
    h('h3', {}, 'Congress, London and letters'), ...(abroad.length ? abroad : [h('p', {}, 'Nothing can be sent now.')]),
    h('h3', {}, 'Native nations'),
    ...w.nations.map((n) => h('article', { class: 'w-nation linen', 'data-nation': n.id }, h('h4', {}, n.name), h('p', {}, n.stance), h('p', {}, h('b', {}, 'Wants: '), n.wants))),
    w.rumour ? h('p', { class: 'w-rumour' }, w.rumour) : null);
  return sheet('The cause', 'w-tall w-cause', h('h2', {}, 'The cause'), list,
    h('div', { class: 'w-btns' }, btn('Back', o.back, { class: 'key iron' }), giveKey(picked, o.give, o.refused)));
}

/* ---------- people, orders, the war so far ---------- */
export function peopleSheet(o: {
  people: Person[]; armies: Army[]; towns: War['towns']; pick(piece: string): void; refused(why: string): void; back(): void;
}) {
  const list = h('div', { class: 'w-list' });
  if (o.armies.length) list.append(h('h3', {}, 'Your armies'), ...o.armies.map((a) => btn([flag(), h('span', { class: 'w-optbody' },
    h('b', {}, a.name), h('span', { class: 'w-does' }, `${a.leader}, ${num(a.men)} men`), h('span', { class: 'w-where' }, `At ${o.towns[a.at].name}. ${a.spent ? 'Has acted' : 'Can act'}.`))],
  () => o.pick(`a:${a.id}`), { class: `w-person wood${a.spent ? ' blocked' : ''}`, 'data-army': a.id })), h('h3', {}, 'Your people'));
  const row = (p: Person) => {
    const acts = p.side === 'us' && p.here && p.alive && !p.held;
    const state = !p.alive ? 'Dead' : p.held ? 'Held' : p.side === 'crown' ? 'Against you' : !p.here ? 'Not yet with you' : p.spent ? 'Has acted' : 'Can act';
    const trust = gauge(p.trust, 'trust');
    list.append(btn([face(p, 'round'), h('span', { class: 'w-optbody' },
      h('b', {}, p.name), h('span', { class: 'w-does' }, `${p.role}. ${p.skill}`), h('span', { class: 'w-where' }, !p.alive || p.held ? `${p.where.replace(/\.$/, '')}.` : `${p.where}. ${state}.`),
      p.side === 'us' && p.alive ? h('span', { class: 'w-trust', role: 'img', 'aria-label': `trust ${p.trust} of 100` }, h('small', {}, 'Trust'), trust.el) : null)],
    () => (acts ? o.pick(`p:${p.id}`) : o.refused(p.side === 'crown' ? `${p.name} takes no orders from you.` : `${p.name}: ${p.where}.`)),
    { class: `w-person wood${acts && !p.spent ? '' : ' blocked'}`, 'data-person': p.id }));
  };
  for (const p of o.people.filter((p) => p.side === 'us')) row(p);
  list.append(h('h3', {}, 'The other side'));
  for (const p of o.people.filter((p) => p.side === 'crown')) row(p);
  return sheet('People and armies', 'w-tall', h('h2', {}, 'People and armies'), list, h('div', { class: 'w-btns' }, btn('Back', o.back, { class: 'key iron' })));
}

const flag = () => h('span', { class: 'w-flag', 'aria-hidden': 'true' });

/** the piece in hand: who it is, and what it can do where the player has pointed */
export function pieceBar(o: {
  person: Person | null; army: Army | null; town: Town | null; choices: Choice[]; people: War['people'];
  /** what it can do that is in no town */
  away: Choice[]; lit: string | null; anywhere: boolean;
  /** the order it already carries */
  sent: Order | null; sentTo: string | null;
  give(c: Choice): void; undo(key: string): void; refused(why: string): void; drop(): void;
  /** the orders in no town are unfolded */
  unfolded: boolean; unfold(): void;
  /** the town the player is being walked to */
  goTo: string | null;
}) {
  const p = o.person, a = o.army;
  const who = p ? `${p.name}, ${p.role.charAt(0).toLowerCase()}${p.role.slice(1)}` : `${a!.name}, ${num(a!.men)} men`;
  const spent = p ? p.spent : a!.spent;
  const state = o.sent ? 'Has orders for this turn.' : spent ? 'Has already acted this turn.' : p ? 'Not yet sent this turn.' : 'Not yet moved this turn.';
  const row = (c: Choice) => choiceRow(c, o.people, o.lit === c.key, () => (c.blocked ? o.refused(c.blocked) : o.give(c)));
  const open = o.choices.filter((c) => !c.blocked);
  const one = open.length === 1 ? open[0]! : null;
  const body: (Node | null)[] = [];
  if (o.sent) {
    body.push(h('div', { class: 'w-given linen' }, h('span', {}, `${o.sentTo ? `Sent to ${o.sentTo}.` : `Ordered: ${o.sent.title}.`} Take it back?`), btn('Take it back', () => o.undo(o.sent!.key), { class: 'key iron', 'data-undo': o.sent.key })));
  } else if (o.town) {
    body.push(h('h3', {}, o.town.name), ...ordered(o.choices, o.lit).map(row));
    if (!o.choices.length) body.push(h('p', { class: 'w-pick' }, spent ? `${p ? p.name : a!.name} has already acted this turn.` : `${p ? p.name.split(' ').pop() : a!.name} has nothing to do at ${o.town.name}.`));
  } else {
    const folded = o.anywhere && o.away.length > 1 && !o.unfolded && !o.away.some((c) => c.key === o.lit);
    body.push(h('p', { class: 'w-pick' }, o.goTo ? `Tap ${o.goTo}.` : o.anywhere ? 'Tap a lit town.' : o.away.length ? 'Choose what to do.' : 'Nothing to send this piece on now.'),
      ...(folded ? [btn(`Letters and other work (${o.away.length})`, o.unfold, { class: 'key wood', 'data-go': 'away' })] : ordered(o.away).map(row)));
  }
  return h('section', { class: 'w-pieceplate wood', 'aria-label': who },
    h('header', {}, p ? face(p, 'round') : flag(), h('h2', {}, `${who}.`, h('small', {}, state)),
      btn('Back', o.drop, { class: 'key iron', 'data-go': 'drop' })),
    h('div', { class: 'w-list' }, ...body),
    one && !o.sent && o.town ? btn(one.kind === 'march' ? 'March' : p ? 'Send' : 'Give the order', () => o.give(one), { class: 'key brass', 'data-go': 'send' }) : null);
}

export function ordersSheet(orders: Order[], undo: (key: string) => void, back: () => void) {
  return sheet('Orders given', 'w-short',
    h('h2', {}, orders.length === 1 ? '1 order given' : `${orders.length} orders given`),
    h('div', { class: 'w-list' }, ...(orders.length
      ? orders.map((o) => h('div', { class: 'w-given linen' }, h('span', {}, o.title), btn('Undo', () => undo(o.key), { class: 'key iron', 'data-undo': o.key, 'aria-label': `Undo: ${o.title}` })))
      : [h('p', {}, 'No orders given.')])),
    h('div', { class: 'w-btns' }, btn('Back', back, { class: 'key iron' })));
}

export function warSheet(o: { rumour: string; chronicle: string[]; back(): void; title(): void }) {
  return sheet('Your war so far', 'w-tall',
    h('h2', {}, 'Your war so far'),
    h('div', { class: 'w-list' },
      o.rumour ? h('p', { class: 'w-rumour' }, o.rumour) : null,
      ...(o.chronicle.length ? [...o.chronicle].reverse().map((line) => h('p', {}, told(line))) : [h('p', {}, 'Nothing is written yet.')])),
    h('div', { class: 'w-btns' }, btn('To the title', o.title, { class: 'key iron' }), btn('Back', o.back, { class: 'key brass' })));
}

/** asked once before anything that cannot be lightly taken: an attack, a risk, the war itself */
export function askCard(o: { title: string; risk: string; starts: boolean; yes(): void; no(): void }) {
  return h('div', { class: 'w-scrim w-ask' }, h('section', { class: 'w-card wood nails', role: 'alertdialog', 'aria-label': o.starts ? 'Begin the war' : 'Are you sure' },
    h('h1', {}, `${o.title}?`),
    o.risk ? h('p', { class: 'w-risk' }, ...warned(o.risk)) : null,
    o.starts ? h('p', {}, 'This begins the war. There is no going back.') : null,
    btn(o.starts ? 'Begin the war' : 'Go', o.yes, { class: 'key brass', 'data-go': o.starts ? 'begin' : 'go' }), btn('Not yet', o.no, { class: 'key iron', 'data-go': 'notyet' })));
}

export function newsCard(o: { news: News; when: Turn; by: Person | null; rumour: string; choose(key: string): void }) {
  const n = o.news;
  return card('News', 'w-news',
    h('div', { class: 'w-scroll' },
      h('em', {}, `${o.when.name} ${o.when.year}${n.real ? ', from the record' : ', your war'}`),
      h('div', { class: 'w-newshead' }, o.by ? face(o.by) : null, h('div', {}, h('h1', {}, n.title), o.by ? h('p', {}, `brought by ${o.by.name}`) : null)),
      h('p', {}, told(n.text)),
      o.rumour ? h('p', { class: 'w-rumour' }, o.rumour) : null),
    h('div', { class: 'w-answers' }, ...n.choices.map((c) => btn([
      h('span', { class: 'w-opthead' }, h('b', {}, c.title), c.real ? h('small', { class: 'w-real' }, 'what was really done') : null),
      h('span', { class: 'w-does' }, ...warned(c.does))], () => o.choose(c.key), { class: 'w-opt wood', 'data-answer': c.key }))));
}

export function mirrorCard(m: Mirror, go: () => void) {
  return card(m.title, 'w-mirror',
    h('div', { class: 'w-scroll' },
      h('h1', {}, m.title),
      h('h2', {}, m.same ? 'Your war' : 'Your war. Not history.'),
      h('p', {}, told(m.yours)),
      m.follows ? h('p', {}, h('b', {}, 'What follows: '), told(m.follows)) : null,
      h('hr', {}),
      h('h2', {}, 'What happened'),
      h('p', {}, told(m.happened))),
    btn('Go on', go, { class: 'key brass' }));
}

export function endCard(e: Ending, chronicle: string[], fresh: () => void) {
  return card(e.title, `w-end ${e.won ? 'won' : 'lost'}`,
    h('div', { class: 'w-scroll' },
      h('em', {}, e.won ? 'You have won' : e.id === 'broken' ? 'You have lost' : 'The end of 1776'),
      h('h1', {}, e.title),
      h('p', {}, told(e.text)),
      h('p', {}, h('b', {}, 'Next: '), e.next),
      h('h2', {}, 'The three ways to win'),
      h('ul', { class: 'w-endroads' }, ...e.roads.map((r) => h('li', {}, told(r)))),
      h('hr', {}),
      h('h2', {}, 'Your war'),
      ...chronicle.map((line) => h('p', {}, told(line)))),
    btn('New game', fresh, { class: 'key brass' }));
}

export function titleCard(o: { saved: boolean; carry(): void; start(level: War['level']): void }) {
  const level = (label: string, id: War['level']) => btn(label, () => o.start(id), { class: 'key wood', 'data-level': id });
  const way = (road: 'arms' | 'purse' | 'union', text: string) => h('p', { class: 'w-way' }, roadMark(road), h('span', {}, text));
  return h('div', { class: 'w-title' },
    h('header', {}, h('h1', {}, 'Boston, 1765'), h('p', {}, 'Lead New England to independence')),
    h('div', { class: 'w-ways wood nails', 'aria-label': 'Three ways to win' },
      way('arms', 'By arms: drive the regulars out of Boston.'),
      way('purse', 'By the purse: break London\u2019s will to hold on.'),
      way('union', 'By union: bring all thirteen colonies together.')),
    h('div', { class: 'w-titlebox wood nails' },
      o.saved ? btn('Continue', o.carry, { class: 'key brass' }) : null,
      h('h2', {}, 'New game'),
      h('div', { class: 'w-levels' }, level('Easy', 'easy'), level('Fair', 'fair'), level('Hard', 'hard')),
      h('a', { href: './cause.html', class: 'key brass w-new', 'data-cause': true }, 'New: The Cause, 1773'),
      h('a', { href: './roads.html', class: 'w-older', 'data-roads': true }, 'The map game, Boston 1774'),
      h('small', { class: 'w-version' }, `Version ${__VERSION__}`)));
}

/* ---------- battle ---------- */
export function battleSheet(o: { battle: Battle; field: HTMLElement; order(t: Tactic): void; refused(why: string): void; go(): void }) {
  const b = o.battle;
  const bar = (value: number, max: number, cls: string) => svg('svg', { viewBox: '0 0 100 10', preserveAspectRatio: 'none', class: `w-bar ${cls}`, 'aria-hidden': 'true' },
    svg('rect', { width: 100, height: 10, fill: '#1b1006' }),
    svg('rect', { width: Math.max(0, Math.min(100, (100 * value) / (max || 1))), height: 10, fill: cls === 'spirit' ? '#f0cd7a' : cls === 'us' ? '#5b93d0' : '#d4503e' }));
  const army = (f: Battle['us'], cls: 'us' | 'them', whose: string) => h('div', { class: `w-force-card ${cls}` },
    h('span', {}, h('b', {}, whose), ` ${num(f.men)} of ${num(f.start)}`),
    bar(f.men, f.start, cls),
    h('span', {}, `spirit ${Math.round(f.spirit)}${f.dug ? ', dug in' : ''}`),
    bar(f.spirit, 100, 'spirit'));
  const grey = !b.over && b.orders.some((t) => (t.id === 'volley' || t.id === 'charge') && t.blocked);
  const powder = grey ? [...b.told].reverse().find((t) => /powder/i.test(t)) : undefined;
  const rest = b.told.filter((t) => t !== powder);
  const lines = h('div', { class: 'w-told linen' }, ...(rest.length ? rest.slice(-3) : [cap(b.ground)]).map((t) => h('p', {}, told(t))));
  const orders = b.over
    ? h('div', { class: 'w-over linen' }, h('p', {}, told(b.over.text)), btn('Go on', o.go, { class: 'key brass' }))
    : h('div', { class: 'w-tactics' }, ...b.orders.map((t) => btn([h('b', {}, t.title), h('span', { class: t.blocked ? 'w-why' : '' }, t.blocked ?? t.does)],
        () => (t.blocked ? o.refused(t.blocked) : o.order(t.id)), { class: `w-opt brass${t.blocked ? ' blocked' : ''}`, 'data-tactic': t.id, 'aria-disabled': t.blocked ? 'true' : null })));
  return h('div', { class: 'w-scrim w-battle' }, h('section', { class: 'w-field-panel wood nails', role: 'dialog', 'aria-label': b.title },
    h('header', {}, h('h2', {}, b.title), h('p', { class: 'w-gold' }, b.over ? `Over after ${b.round} ${b.round === 1 ? 'round' : 'rounds'}. Against ${b.them.leader}` : `Round ${b.round}. Against ${b.them.leader}`)),
    h('div', { class: 'w-forces' }, army(b.us, 'us', 'Yours'), army(b.them, 'them', 'Theirs')),
    o.field, lines, powder ? h('p', { class: 'w-powder linen' }, told(powder)) : null, orders));
}
