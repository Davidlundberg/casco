import { btn, cap, h } from '../../ui/dom';
import type { Battle, Choice, Ending, Mirror, News, Order, Person, PersonId, Season, Stores, Tactic, Town, TownId, War } from '../types';
import { face, leanOf, LEAN_WORDS, mark, svg } from './art';

export const num = (n: number) => n.toLocaleString('en-US');
/** the rules write plain figures; a count of a thousand or more gets its comma, a year does not */
export const told = (text: string) => text.replace(/\b\d{4,5}(?= (?:\w+ )?(?:men|regulars|townsmen)\b)/g, (n) => num(Number(n)));
export const costWords = (c: Partial<Stores>) => [c.coin ? `${num(c.coin)} coin` : '', c.powder ? `${num(c.powder)} powder` : ''].filter(Boolean).join(', ');
const GROUPS: [Choice['kind'][], string][] = [[['build'], 'Build'], [['march', 'raise', 'drill', 'dig'], 'Armies']];

const card = (label: string, cls: string, ...kids: (Node | null | false)[]) =>
  h('div', { class: `w-scrim ${cls}` }, h('section', { class: 'w-card linen', role: 'dialog', 'aria-label': label }, ...kids));
const sheet = (label: string, cls: string, ...kids: (Node | null | false)[]) =>
  h('section', { class: `w-sheet wood ${cls}`, role: 'dialog', 'aria-label': label }, ...kids);

/** what a choice says it does to this town's own lean, if it names a figure */
export const leanMove = (does: string): number => {
  const m = /this town cools \(([+-]\d+)\)/i.exec(does) ?? /(?:^|; *)warms(?: to us)?[ (]+(\+\d+)/i.exec(does);
  return m ? Number(m[1]) : 0;
};
export function leanBar(lean: number, move = 0) {
  const x = (v: number) => 4 + ((Math.max(-100, Math.min(100, v)) + 100) / 200) * 192;
  const s = svg('svg', { viewBox: '0 0 200 14', preserveAspectRatio: 'none', class: 'w-lean-bar', 'aria-hidden': 'true' });
  const band = (from: number, to: number, fill: string) => svg('rect', { x: x(from), y: 4, width: x(to) - x(from), height: 6, fill });
  s.append(band(-100, -34, '#9c2f22'), band(-34, 34, '#c9b57e'), band(34, 100, '#3d77bd'));
  if (move) {
    s.append(svg('rect', { x: Math.min(x(lean), x(lean + move)), y: 2, width: Math.abs(x(lean + move) - x(lean)), height: 10, fill: '#ffe9ae', opacity: .55 }),
      svg('rect', { x: x(lean + move) - 2, y: 0, width: 4, height: 14, fill: 'none', stroke: '#fff', 'stroke-width': 1.2, class: 'w-to' }));
  }
  s.append(svg('rect', { x: x(lean) - 2.5, y: 0, width: 5, height: 14, fill: '#fff', stroke: '#1b1006', class: 'w-at' }));
  return h('div', { class: 'w-leanline', role: 'img', 'aria-label': `lean ${lean}${move ? `, then ${Math.max(-100, Math.min(100, lean + move))}` : ''} on a scale from the Crown to yours` },
    h('small', {}, 'Crown'), s, h('small', {}, 'Yours'));
}

/** one option: title, what it does, what it costs, and why not when it cannot be done */
function optRow(c: Choice, lit: boolean, onTap: () => void) {
  const cost = costWords(c.cost);
  return btn([
    h('b', {}, c.title), h('span', {}, c.does),
    cost ? h('span', { class: 'w-cost' }, `costs ${cost}`) : null,
    c.blocked ? h('span', { class: 'w-why' }, c.blocked) : null,
  ], onTap, { class: `w-opt wood${c.blocked ? ' blocked' : ''}${lit ? ' lit' : ''}`, 'data-key': c.key, 'aria-disabled': c.blocked ? 'true' : null, 'aria-pressed': lit ? 'true' : 'false' });
}
const giveKey = (picked: Choice | undefined, label: string, give: (key: string) => void, refused: (why: string) => void) =>
  btn(label, () => (picked ? give(picked.key) : refused('Tap an order above first.')), { class: `key brass w-give${picked ? '' : ' idle'}` });

export function townSheet(o: {
  town: Town; choices: Choice[]; people: War['people']; lit: string | null; rumour: string; hinted: boolean;
  select(key: string): void; person(id: PersonId): void; refused(why: string): void; give(key: string): void; back(): void;
}) {
  const { town } = o;
  const picked = o.choices.find((c) => c.key === o.lit && !c.blocked && !c.person);
  const lean = leanOf(town.lean);
  const head = h('header', { class: 'w-place' },
    h('h2', {}, town.name),
    h('p', { class: 'w-gold' }, mark(lean), ` ${LEAN_WORDS[lean]}${town.held === 'crown' ? ', regulars hold it' : town.held === 'us' ? ', your men hold it' : ''}`),
    leanBar(town.lean, picked ? leanMove(picked.does) : 0),
    h('p', {}, town.gives),
    town.id === 'boston' && o.rumour ? h('p', { class: 'w-rumour' }, o.rumour) : null);
  // one row for each person who could go; what he would do there is on his own page
  const sends = new Map<PersonId, Choice[]>();
  for (const c of o.choices) if (c.person) sends.set(c.person, [...(sends.get(c.person) ?? []), c]);
  const personRow = ([id, terms]: [PersonId, Choice[]]) => {
    const who = o.people[id];
    const open = terms.filter((c) => !c.blocked);
    return btn([
      face(who, 'round'),
      h('div', {}, h('b', {}, `Send ${who.name}`), h('span', {}, (open.length ? open : terms).map((c) => c.title).join('; ')),
        open.length ? null : h('span', { class: 'w-why' }, terms[0].blocked!)),
    ], () => (open.length ? o.person(id) : o.refused(terms[0].blocked!)),
    { class: `w-person w-opt wood${open.length ? '' : ' blocked'}`, 'data-send': id, 'aria-disabled': open.length ? null : 'true' });
  };
  const list = h('div', { class: 'w-list' });
  const rows = [...sends].sort((a, b) => Number(a[1].every((c) => c.blocked)) - Number(b[1].every((c) => c.blocked)));
  // open ones first; what cannot be done now sits below, with why
  const rest = o.choices.filter((c) => !c.person).sort((a, b) => Number(!!a.blocked) - Number(!!b.blocked));
  const parts: { kinds: Choice['kind'][]; nodes: HTMLElement[] }[] = [];
  for (const [kinds, title] of GROUPS) {
    const of = rest.filter((c) => kinds.includes(c.kind));
    if (of.length) parts.push({ kinds, nodes: [h('h3', {}, title), ...of.map((c) => optRow(c, picked === c, () => (c.blocked ? o.refused(c.blocked) : o.select(c.key))))] });
  }
  if (rows.length) parts.push({ kinds: ['send'], nodes: [h('h3', {}, 'Send someone'), ...rows.map(personRow)] });
  // a hint's choice comes to the top
  const hinted = o.hinted ? o.choices.find((c) => c.key === o.lit)?.kind : undefined;
  parts.sort((a, b) => Number(!!hinted && b.kinds.includes(hinted)) - Number(!!hinted && a.kinds.includes(hinted)));
  list.append(...parts.flatMap((p) => p.nodes));
  if (!o.choices.length) list.append(h('p', {}, 'Nothing can be ordered here now.'));
  return sheet(town.name, 'w-town-sheet', head, list, h('div', { class: 'w-btns' }, btn('Back', o.back, { class: 'key iron' }), giveKey(picked, picked?.title ?? 'Pick an order', o.give, o.refused)));
}

/** one person, one town: what he says, and the terms he can go on */
export function personSheet(o: { town: Town; who: Person; terms: Choice[]; lit: string | null; select(key: string): void; refused(why: string): void; give(key: string): void; back(): void }) {
  const picked = o.terms.find((c) => c.key === o.lit && !c.blocked);
  const says = (picked ?? o.terms[0])?.says;
  const head = h('header', { class: 'w-who' }, face(o.who),
    h('div', {}, h('h2', {}, o.who.name), h('p', { class: 'w-gold' }, `to ${o.town.name}, one season`), says ? h('p', { class: 'w-says' }, `\u201C${says}\u201D`) : null));
  const bar = leanBar(o.town.lean, picked ? leanMove(picked.does) : 0);
  const list = h('div', { class: 'w-list' }, ...o.terms.map((c) => optRow(c, picked === c, () => (c.blocked ? o.refused(c.blocked) : o.select(c.key)))));
  return sheet(`${o.who.name} to ${o.town.name}`, 'w-town-sheet w-person-sheet', head, bar, list,
    h('div', { class: 'w-btns' }, btn('Back', o.back, { class: 'key iron' }), giveKey(picked, 'Send', o.give, o.refused)));
}

export function peopleSheet(o: { people: Person[]; towns: War['towns']; options(p: Person): Choice[]; open(town: TownId, person: PersonId): void; refused(why: string): void; back(): void; expanded: string | null; expand(id: string | null): void }) {
  const list = h('div', { class: 'w-list' });
  const row = (p: Person) => {
    const state = !p.alive ? 'dead' : !p.here ? 'not here yet' : p.side === 'crown' ? 'against you' : p.spent ? 'has acted this season' : p.at ? `at ${o.towns[p.at].name}, can act` : 'can act';
    const acts = p.side === 'us' && p.here && p.alive;
    const open = o.expanded === p.id;
    list.append(btn([face(p, 'round'), h('div', {}, h('b', {}, p.name), h('span', {}, p.role), h('span', {}, p.skill), h('span', { class: 'w-cost' }, p.side === 'us' ? `${state}, trust ${p.trust}` : state))],
      () => {
        if (!acts) o.refused(p.side === 'crown' ? `${p.name} takes no orders from you.` : `${p.name}: ${state}.`);
        else o.expand(open ? null : p.id);
      }, { class: `w-person wood${acts && !p.spent ? '' : ' blocked'}`, 'data-person': p.id, 'aria-expanded': String(open) }));
    if (!open) return;
    const towns = new Map<TownId, Choice[]>();
    for (const c of o.options(p)) towns.set(c.town, [...(towns.get(c.town) ?? []), c]);
    if (!towns.size) list.append(h('p', {}, 'Nothing to send him on now.'));
    const can = (terms: Choice[]) => terms.some((c) => !c.blocked);
    for (const [id, terms] of [...towns].sort((a, b) => Number(can(b[1])) - Number(can(a[1])))) {
      const ok = can(terms);
      list.append(btn([h('b', {}, o.towns[id].name), h('span', {}, terms.map((c) => c.title).join('; ')), ok ? null : h('span', { class: 'w-why' }, terms[0].blocked!)],
        () => (ok ? o.open(id, p.id) : o.refused(terms[0].blocked!)), { class: `w-opt wood sub${ok ? '' : ' blocked'}`, 'data-to': id, 'aria-disabled': ok ? null : 'true' }));
    }
  };
  for (const p of o.people.filter((p) => p.side === 'us')) row(p);
  list.append(h('h3', {}, 'The other side'));
  for (const p of o.people.filter((p) => p.side === 'crown')) row(p);
  return sheet('People', 'w-tall', h('h2', {}, 'People'), list, h('div', { class: 'w-btns' }, btn('Back', o.back, { class: 'key iron' })));
}

export function ordersSheet(orders: Order[], max: number, undo: (key: string) => void, back: () => void) {
  return sheet('Orders given', 'w-short',
    h('h2', {}, `Orders given, ${orders.length} of ${max}`),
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
      ...(o.chronicle.length ? o.chronicle.map((line) => h('p', {}, told(line))) : [h('p', {}, 'Nothing is written yet.')])),
    h('div', { class: 'w-btns' }, btn('To the title', o.title, { class: 'key iron' }), btn('Back', o.back, { class: 'key brass' })));
}

export function newsCard(o: { news: News; season: Season; by: Person | null; rumour: string; choose(key: string): void }) {
  const n = o.news;
  return card('News', 'w-news',
    h('div', { class: 'w-scroll' },
      h('em', {}, `${o.season.name} ${o.season.year}${n.real ? ', from the record' : ', your war'}`),
      h('div', { class: 'w-newshead' }, face(o.by), h('div', {}, h('h1', {}, n.title), o.by ? h('p', {}, `brought by ${o.by.name}`) : null)),
      h('p', {}, told(n.text)),
      o.rumour ? h('p', { class: 'w-rumour' }, o.rumour) : null),
    h('div', { class: 'w-answers' }, ...n.choices.map((c) => btn([h('b', {}, c.title), h('span', {}, c.does)], () => o.choose(c.key), { class: 'w-opt wood', 'data-answer': c.key }))));
}

export function mirrorCard(m: Mirror, go: () => void) {
  return card(m.title, 'w-mirror',
    h('div', { class: 'w-scroll' },
      h('h1', {}, m.title),
      h('h2', {}, 'Your war', m.same ? null : h('small', {}, ' (invented)')),
      h('p', {}, told(m.yours)),
      m.follows ? h('p', {}, h('b', {}, 'What follows: '), told(m.follows)) : null,
      h('hr', {}),
      h('h2', {}, 'What happened'),
      h('p', {}, told(m.happened))),
    btn('Go on', go, { class: 'key brass' }));
}

export function endCard(e: Ending, chronicle: string[], fresh: () => void) {
  return card(e.title, 'w-end',
    h('div', { class: 'w-scroll' },
      h('em', {}, 'The end of this part'),
      h('h1', {}, e.title),
      h('p', {}, told(e.text)),
      h('p', {}, h('b', {}, 'Next: '), e.next),
      h('hr', {}),
      h('h2', {}, 'Your war'),
      ...chronicle.map((line) => h('p', {}, told(line)))),
    btn('New game', fresh, { class: 'key brass' }));
}

export function titleCard(o: { saved: boolean; carry(): void; start(level: War['level']): void }) {
  const level = (label: string, id: War['level']) => btn(label, () => o.start(id), { class: 'key wood', 'data-level': id });
  return h('div', { class: 'w-title' },
    h('header', {}, h('h1', {}, 'Boston'), h('p', {}, 'Run the Revolution, 1774 to 1776')),
    h('div', { class: 'w-titlebox wood nails' },
      o.saved ? btn('Carry on', o.carry, { class: 'key brass' }) : null,
      h('h2', {}, 'New game'),
      h('div', { class: 'w-levels' }, level('Easy', 'easy'), level('Fair', 'fair'), level('Hard', 'hard')),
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
  const lines = h('div', { class: 'w-told linen' }, ...(b.told.length ? b.told.slice(-3) : [cap(b.ground)]).map((t) => h('p', {}, told(t))));
  const orders = b.over
    ? h('div', { class: 'w-over linen' }, h('p', {}, told(b.over.text)), btn('Go on', o.go, { class: 'key brass' }))
    : h('div', { class: 'w-tactics' }, ...b.orders.map((t) => btn([h('b', {}, t.title), h('span', { class: t.blocked ? 'w-why' : '' }, t.blocked ?? t.does)],
        () => (t.blocked ? o.refused(t.blocked) : o.order(t.id)), { class: `w-opt brass${t.blocked ? ' blocked' : ''}`, 'data-tactic': t.id, 'aria-disabled': t.blocked ? 'true' : null })));
  return h('div', { class: 'w-scrim w-battle' }, h('section', { class: 'w-field-panel wood nails', role: 'dialog', 'aria-label': b.title },
    h('header', {}, h('h2', {}, b.title), h('p', { class: 'w-gold' }, `Round ${b.round}. Against ${b.them.leader}`)),
    h('div', { class: 'w-forces' }, army(b.us, 'us', 'Yours'), army(b.them, 'them', 'Theirs')),
    o.field, lines, orders));
}
