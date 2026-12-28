/** The foot of the screen: the plates, the dock of the piece in hand, and the row that picks from a fan. */
import { btn, h } from '../../ui/dom';
import { loadPaint, put, shade, sheet, sprite } from '../../war/ui/paint';
import type { Act, Game, Sim } from '../types';
import { pips, portrait } from './cards';
import { actLine, endRisk, idleLine, isHeld, isPerson, offered, pieceLine, roster, siteName, surname, tipOf } from './words';

export interface Hand { g: Game; sim: Sim; piece: string; chosen: string | null; /** the secret acts are open */ secret: boolean }
export interface FootOn {
  tap(piece: string): void; end(): void; table(): void; tip(): void; putDown(): void; takeBack(piece: string): void;
  act(a: Act): void; secret(open: boolean): void; order(key: string): void; crown(id: string): void;
}

/** keys a person has for open work; the rest is behind "Secret work" */
const OPEN_KEYS = 4;

/** the acts of a piece that get a key: open ones (with the person's own gift even while it cannot be used) and secret ones */
export function actsInHand(g: Game, sim: Sim, piece: string): { open: Act[]; secret: Act[] } {
  const all = sim.acts(g, piece), person = isPerson(g, piece);
  // Franklin never goes back to London, so a greyed "Calm London" would sit there for good
  const open = all.filter((a, i) => !a.secret && (!a.blocked || (i === 0 && person && a.act !== 'calm'))).slice(0, person ? OPEN_KEYS : undefined);
  return { open, secret: all.filter((a) => a.secret && !a.blocked) };
}

export function currentAct({ g, sim, piece, chosen, secret }: Hand): Act | null {
  const acts = actsInHand(g, sim, piece);
  const list = secret ? acts.secret : acts.open;
  const ordered = g.orders.find((o) => o.piece === piece)?.act;
  // calming a London that is already calm does nothing, so it is never offered first
  const idle = (a: Act) => a.act === 'calm' && g.patience === 4;
  return list.find((a) => a.act === chosen) ?? list.find((a) => a.act === ordered && !a.blocked)
    ?? list.find((a) => !a.blocked && !idle(a)) ?? list.find((a) => !a.blocked) ?? list[0] ?? null;
}

/** a man with a musket, for a company's plate */
function soldier() {
  const { c, g: ctx } = sheet(40, 40);
  c.className = 'a-soldier';
  c.setAttribute('aria-hidden', 'true');
  let tries = 0;
  const draw = () => {
    const s = sprite('minuteman_1_0');
    // no more tries for a picture that has left the page, or one that never comes
    if (!s) { if (++tries < 40 && (tries < 2 || c.isConnected)) window.setTimeout(draw, 250); return; }
    shade(ctx, 20, 37, 9, 3);
    put(ctx, s, 20, 37, .7, false);
  };
  void loadPaint().then(draw);
  return c;
}
const face = (g: Game, piece: string) => (isPerson(g, piece) ? portrait(piece) : soldier());

function plate(g: Game, piece: string, tap: () => void) {
  const person = isPerson(g, piece) ? g.people[piece] : null;
  const force = person ? null : g.forces.find((f) => f.id === piece)!;
  const theirs = force?.side === 'crown';
  // two companies on one spot are told apart by their names
  const twin = !!force && !theirs && g.forces.some((f) => f !== force && f.side === 'us' && f.at === force.at);
  const gone = person && isHeld(g, person.id);
  const at = gone ? 'Held' : siteName(g, person ? person.at : force!.at);
  const name = person ? surname(person.name) : theirs ? 'Regulars' : `${force!.men.toLocaleString('en-US')} men`;
  const under = theirs ? `${force!.men.toLocaleString('en-US')} men` : twin ? force!.short : at;
  const o = g.orders.find((x) => x.piece === piece);
  return btn([
    theirs ? h('i', { class: 'a-redcoat', 'aria-hidden': 'true' }) : face(g, piece), h('span', {}, h('b', {}, name), h('small', {}, under)),
    o ? h('i', { class: 'a-tick', 'aria-hidden': 'true' }, o.again ? '↻' : '✓') : null,
  ], tap, {
    class: `a-plate wood${Math.max(name.length, under.length) > 9 ? ' long' : ''}${gone ? ' gone' : ''}${force ? (theirs ? ' theirs' : ' company') : ''}`, 'data-plate': piece,
    'aria-label': `${person ? person.name : force!.name}, ${at}${o ? `, ${o.title}` : ''}`,
  });
}

/** `sure`: the key was tapped once and waits for the second tap */
export function plates(g: Game, sim: Sim, on: FootOn, sure: boolean): HTMLElement[] {
  const all = roster(g);
  const box = h('div', { class: all.length > 6 ? 'a-plates many' : 'a-plates' }, ...all.map((id) => plate(g, id, () => on.tap(id))));
  const waiting = offered(g).length, idle = sim.idle(g), tip = tipOf(g), risk = endRisk(g, idle);
  const does = tip && (tip.places.length || tip.piece || /table/i.test(tip.text));
  return [
    ...(tip ? [btn([h('i', { class: 'a-arrow brass', 'aria-hidden': 'true' }), h('span', {}, tip.text)], on.tip,
      { class: `a-tip linen${does ? '' : ' plain'}`, 'data-tip': true })] : []),
    box,
    h('div', { class: 'a-last' },
      btn([h('b', {}, sure ? 'Tap again to end' : 'End the season'), h('small', {}, sure ? risk : idleLine(idle))], on.end,
        { class: `a-end ${sure ? 'sure' : risk ? 'wood' : 'brass'}`, 'data-end': true }),
      waiting ? btn([h('b', {}, 'Table'), h('small', {}, `${waiting} waiting`)], on.table, { class: 'a-table wood', 'data-table': true }) : null),
  ];
}

/** a band at the foot with one brass key: the first minute, and a card folded away */
export function banner(text: string, key: string, onTap: () => void, attr: string): HTMLElement {
  return h('div', { class: 'a-banner wood' }, h('p', {}, text), btn(key, onTap, { class: 'brass', [attr]: true }));
}

/** towns are being chosen on the map: what for, how many are left, and those taken */
export function pickBanner(g: Game): HTMLElement {
  return h('div', { class: 'a-banner wood' }, h('p', {}, g.pick!.text), h('b', {}, `${g.pick!.left} left`),
    h('span', { class: 'a-chosen' }, ...g.pick!.chosen.map((id) => h('span', {}, g.places[id].name, pips(g.places[id].support)))));
}

/** a fan on the map was tapped: who of them is meant */
export function picker(g: Game, ids: string[], on: FootOn): HTMLElement {
  const first = ids[0]!;
  const at = isPerson(g, first) ? g.people[first].at : g.forces.find((f) => f.id === first)!.at;
  const mine = roster(g);
  return h('section', { class: 'a-pick wood' },
    h('header', {}, h('h2', {}, `At ${siteName(g, at)}: who?`), btn('✕', on.putDown, { class: 'a-close iron', 'aria-label': 'Put down', 'data-close': true })),
    h('div', { class: 'a-row-of' }, ...ids.map((id) => plate(g, id, () => (mine.includes(id) ? on.tap(id) : on.crown(id))))));
}

export function dock(hand: Hand, on: FootOn): HTMLElement {
  const { g, sim, piece, secret } = hand;
  const name = isPerson(g, piece) ? g.people[piece].name : g.forces.find((f) => f.id === piece)!.name;
  const acts = actsInHand(g, sim, piece), act = currentAct(hand);
  const options = sim.options(g, piece);
  const ordered = g.orders.find((o) => o.piece === piece);
  const only = act && !act.blocked && act.places.length === 1 ? options.find((o) => o.act === act.act && o.place === act.places[0])! : null;
  const key = (a: Act) => {
    const lit = a.act === act?.act;
    return btn(a.title, () => on.act(a), {
      class: `a-act ${a.secret ? 'iron hush' : 'wood edge'}${lit ? ' on' : ''}${a.blocked ? ' blocked' : ''}`,
      'data-act': a.act, 'aria-pressed': String(lit),
    });
  };
  const mine = act ? options.filter((o) => o.act === act.act && !o.blocked) : [];
  const line = act ? actLine(g, act, options) : 'Nothing to do this season.';
  // said once: some lines name their price themselves
  const price = /\d+ coin/.test(line) ? 0 : mine[0]?.price ?? 0;
  const warned = mine.filter((o) => o.warning);
  const warning = warned.length ? `${warned.length < mine.length ? `${warned.map((o) => siteName(g, o.place)).join(', ')}: ` : ''}${warned[0]!.warning}` : null;
  const caught = !!only?.risk && /caught/.test(only.risk);
  return h('section', { class: 'a-dock wood' },
    h('header', {}, face(g, piece), h('h2', {}, name, h('small', {}, pieceLine(g, piece))),
      btn('✕', on.putDown, { class: 'a-close iron', 'aria-label': 'Put down', 'data-close': true })),
    ordered ? h('div', { class: 'a-ordered' }, h('p', {}, `${ordered.again ? 'Again: ' : 'Ordered: '}${ordered.title}`),
      btn('Take back', () => on.takeBack(piece), { class: 'brass', 'data-undo': true })) : null,
    secret
      ? h('div', { class: 'a-acts hushed' }, btn('‹ Back', () => on.secret(false), { class: 'a-back iron', 'data-back': true }), ...acts.secret.map(key))
      : h('div', { class: 'a-acts' }, ...acts.open.map(key)),
    !secret && acts.secret.length ? btn('Secret work ›', () => on.secret(true), { class: 'a-secret iron', 'data-secret': true }) : null,
    h('p', { class: 'a-does' }, line, price ? h('b', {}, ` Costs ${price} coin.`) : null),
    warning ? h('p', { class: 'a-warned' }, warning) : null,
    only && ordered?.key !== only.key ? btn([h('b', {}, only.title), only.risk && only.risk !== 'safe' ? h('small', {}, caught ? `${only.risk}, held three seasons if caught` : only.risk) : null],
      () => on.order(only.key), { class: 'a-do brass', 'data-key': only.key }) : null);
}
