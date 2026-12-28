/** Coin: where it comes from, and the buildings it buys. */
import type { BuildKind, BuildOption, Force, Game, PlaceId } from '../types';
import { BUILDINGS, BUILDS, COMPANY, CONGRESS, ENLIST, HIDDEN_BUILDS, NATIONS, PRICE, ROUTE_COIN } from './data';
import { buildName, built, companiesAt, crownAt, force, heldIds, hid, nameOf, plural, working } from './lib';
import { tidy } from './options';

/** war cuts the trade by sea in half, unless the customs ships were burned */
const rough = (g: Game): boolean => g.war && g.turn > hid(g).seaSafe;

/** one line for each source; what went up this season is counted, since it works from the season's end */
export function ledger(g: Game): { text: string; coin: number }[] {
  const h = hid(g), held = heldIds(g);
  const out: { text: string; coin: number }[] = [];
  const add = (text: string, coin: number): void => { if (coin > 0) out.push({ text, coin }); };
  add(`${plural(held.length, 'town')} you hold`, held.length);
  const bySea = (coin: number): number => (rough(g) ? Math.floor(coin / 2) : coin);
  // while Boston's port is shut regulars hold the town, so it is not among these
  for (const id of held) {
    const place = g.places[id];
    for (const b of place.built) {
      const coin = BUILDINGS[b.kind].coin?.[b.level - 1];
      if (!coin) continue;
      add(`${buildName(b.kind)} at ${place.name}`, b.kind === 'wharf' && b.level < 3 ? bySea(coin) : coin);
    }
    if (place.route) add(`Trade route from ${place.name}`, bySea(ROUTE_COIN) + built(g, id, 'shipyard'));
  }
  for (const n of Object.values(g.nations)) if (n.trade) add(`Trade with the ${NATIONS[n.id].short}`, g.war ? Math.floor(ROUTE_COIN / 2) : ROUTE_COIN);
  for (const x of h.gifts) add(x.text, x.coin);
  if (!g.war) for (const o of g.orders) if (o.act === 'congress') add(`${g.people[o.piece as 'adams'].name} at the Congress`, CONGRESS.coin * (o.piece === 'franklin' ? 2 : 1));
  return out;
}

export const income = (g: Game): number => ledger(g).reduce((n, l) => n + l.coin, 0);

export const priceOf = (g: Game, level: number): number => (hid(g).half === g.turn ? PRICE[level - 1] / 2 : PRICE[level - 1]);

function refusal(g: Game, place: PlaceId, kind: BuildKind): string | null {
  const p = g.places[place], have = built(g, place, kind);
  if (!p.can.includes(kind)) return `${buildName(kind)} cannot be built in ${p.name}.`;
  const hidden = place === 'boston' && crownAt(g, place) && p.support >= 2 && HIDDEN_BUILDS.includes(kind);
  if (!p.held && !hidden) {
    if (crownAt(g, place)) return place === 'boston' && HIDDEN_BUILDS.includes(kind)
      ? 'To build in secret under the regulars, Boston must be two steps yours.' : `Regulars hold ${p.name}.`;
    return `Hold ${nameOf(place)} first: two steps yours, or a company of yours there.`;
  }
  if (have >= 3) return 'It is as big as it gets.';
  if (!have && p.built.length >= p.plots) return `There is no plot left in ${p.name}.`;
  if (hid(g).bought.length >= BUILDS) return 'Two buildings a season. Take one back or end the season.';
  const price = priceOf(g, have + 1);
  if (g.coin < price) return `Not enough coin: it costs ${price} and you have ${g.coin}.`;
  return null;
}

/** the towns where a building can go up a level for nothing */
export const giftAt = (g: Game, kind: BuildKind): PlaceId[] => heldIds(g).filter((id) => {
  const p = g.places[id], have = built(g, id, kind);
  return p.can.includes(kind) && have < 3 && (have > 0 || p.built.length < p.plots);
});

/** what a trade building brings, as it stands now and once it is a level larger */
function trade(g: Game, place: PlaceId, kind: BuildKind, have: number, level: number): string {
  const coin = BUILDINGS[kind].coin!, at = (lv: number, war = g.war): number => (kind === 'wharf' && lv < 3 && war && rough(g) ? Math.floor(coin[lv - 1] / 2) : coin[lv - 1]);
  const grows = have && have < level;
  const now = grows ? `From ${at(have)} to ${at(level)} coin a season` : `${at(level)} coin a season`;
  const says = kind === 'wharf' && g.war && rough(g) && level < 3 ? `${now} in war, ${coin[level - 1]} in peace.` : kind === 'wharf' && level < 3 && !g.war ? `${now}, half in war.` : kind === 'wharf' && level === 3 ? `${now}, also in war.` : `${now}.`;
  switch (kind) {
    case 'market': return `${says} A company here enlists men for ${ENLIST.market * level} coin less.`;
    case 'shipyard': return `${says}${g.places[place].route || !grows ? ` And ${level} more on a trade route from here.` : ''}`;
    case 'fishery': return level === 3 ? `${says} The governor’s friends cannot move this town.` : says;
    default: return says;
  }
}

export function buildOptions(g: Game, place: PlaceId): BuildOption[] {
  return g.places[place].can.map((kind) => {
    const have = built(g, place, kind), level = Math.min(3, have + 1) as 1 | 2 | 3, spec = BUILDINGS[kind];
    return {
      kind, group: spec.group, level, title: level > 1 ? `${spec.name}, level ${level}` : spec.name,
      does: spec.does?.[level - 1] ?? trade(g, place, kind, have, level), price: have >= 3 ? 0 : priceOf(g, level), blocked: refusal(g, place, kind),
    };
  });
}

/** men who would enlist with a company at once: never more than it has room for */
export const enlisted = (c: Force): number => Math.min(ENLIST.men, COMPANY.cap - c.men);
export const enlistPrice = (g: Game, c: Force): number => ENLIST.coin - ENLIST.market * working(g, c.at, 'market');
/** orders that cost coin are paid when they are given, and paid back when they are gone */
export function settleOrders(g: Game): void {
  const h = hid(g), due: Record<string, number> = {};
  for (const o of g.orders) { const c = o.act === 'enlist' ? force(g, o.piece) : undefined; if (c) due[o.piece] = h.paid[o.piece] ?? enlistPrice(g, c); }
  const sum = (x: Record<string, number>): number => Object.values(x).reduce((n, v) => n + v, 0);
  g.coin += sum(h.paid) - sum(due);
  h.paid = due;
}

const spent = (place: string, kind: BuildKind, price: number): string => `${buildName(kind)} at ${place}: ${price} coin is spent.`;

export function build(g: Game, place: PlaceId, kind: BuildKind): string | null {
  if (g.phase !== 'orders') return 'Building waits until your orders.';
  const no = refusal(g, place, kind);
  if (no) return no;
  const p = g.places[place];
  let b = p.built.find((x) => x.kind === kind);
  const price = priceOf(g, (b?.level ?? 0) + 1);
  if (b) { b.level = (b.level + 1) as 1 | 2 | 3; b.fresh = true; }
  else { b = { kind, level: 1, fresh: true }; p.built.push(b); }
  g.coin -= price;
  g.beats.push({ kind: 'coin', text: spent(p.name, kind, price) });
  hid(g).bought.push({ place, kind, price });
  tidy(g);
  return null;
}

export function unbuild(g: Game, place: PlaceId, kind: BuildKind): void {
  if (g.phase !== 'orders') return;
  const h = hid(g);
  const i = h.bought.map((b) => b.place === place && b.kind === kind).lastIndexOf(true);
  if (i < 0) return;
  g.coin += h.bought[i].price;
  const beat = g.beats.findLastIndex((x) => x.kind === 'coin' && x.text === spent(nameOf(place), kind, h.bought[i].price));
  if (beat >= 0) g.beats.splice(beat, 1);
  h.bought.splice(i, 1);
  const p = g.places[place], b = p.built.find((x) => x.kind === kind)!;
  if (b.level === 1) p.built = p.built.filter((x) => x !== b);
  else { b.level = (b.level - 1) as 1 | 2 | 3; b.fresh = h.bought.some((x) => x.place === place && x.kind === kind); }
  tidy(g);
}

/** a company standing by an armory is armed, while the armory has arms left */
export function arm(g: Game): void {
  const h = hid(g);
  for (const p of Object.values(g.places)) {
    for (const c of companiesAt(g, p.id)) {
      if (c.armed || (h.arms[p.id] ?? 0) >= working(g, p.id, 'armory')) continue;
      c.armed = true;
      h.arms[p.id] = (h.arms[p.id] ?? 0) + 1;
      g.beats.push({ kind: 'word', place: p.id, good: true, text: `${c.name} are armed at the armory in ${p.name}.` });
    }
  }
}
