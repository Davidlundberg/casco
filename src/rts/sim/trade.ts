/**
 * Trade routes, wagons, riders and ships. A partner is picked once; the wagon or ship then goes out and back by itself
 * until it is called off. Wagons follow the roads, ships the sea lanes. Robbers, foes and weather can stop them, and
 * the war rules may do the same (robCart, attackCart, attackShip). Saved state is g.x.trade; carts and ships are in Game.
 */
import type { Aim, Can, Cart, Goal, NationId, P, PlaceAct, PlaceId, Route, Ship, Stores, Target } from '../types';
import { NATION, STUDY, TRADE } from './balance';
import { best, deed, placedWell } from './city';
import { reveal } from './fog';
import { halt, openTile } from './path';
import { rand } from './rng';
import { afford, dist, fx, newId, note, pay, townCompanies, working, type G } from './state';

export type TradeTo = 'massachusett' | 'nipmuc' | 'springfield' | 'mohican' | 'albany' | 'mohawk' | 'oneida' | 'banks' | 'indies';
export interface Deal { out: Partial<Stores>; back: Partial<Stores>; /** chance of trouble each round trip */ risk: number }
export const PARTNERS: Record<TradeTo, { by: 'wagon' | 'ship'; says: string; deal: Deal; bold?: Deal }> = {
  massachusett: { by: 'wagon', says: 'A short road. Food comes back.', deal: { out: { timber: 8 }, back: { food: 55 }, risk: 0.03 } },
  nipmuc: { by: 'wagon', says: 'Timber comes back.', deal: { out: { food: 15 }, back: { timber: 70 }, risk: 0.05 } },
  springfield: { by: 'wagon', says: 'Food and timber come back from the Connecticut.', deal: { out: { coin: 10 }, back: { food: 60, timber: 50 }, risk: 0.1 } },
  mohican: { by: 'wagon', says: 'A long road. Food and coin come back.', deal: { out: { timber: 25 }, back: { food: 60, coin: 70 }, risk: 0.12 } },
  albany: { by: 'wagon', says: 'A very long road. Much coin comes back.', deal: { out: { food: 30, timber: 30 }, back: { coin: 160 }, risk: 0.16 } },
  mohawk: { by: 'wagon', says: 'The longest road. Coin and timber come back.', deal: { out: { food: 40 }, back: { coin: 150, timber: 60 }, risk: 0.16 } },
  oneida: { by: 'wagon', says: 'A very long road. Food and timber come back.', deal: { out: { coin: 30 }, back: { food: 110, timber: 90 }, risk: 0.14 } },
  banks: {
    by: 'ship', says: 'A fishing voyage.',
    deal: { out: { food: 10 }, back: { food: 80 }, risk: 0.03 },
    bold: { out: { timber: 30 }, back: { food: 190, coin: 50 }, risk: 0.2 },
  },
  indies: {
    by: 'ship', says: 'A carrying voyage.',
    deal: { out: { timber: 40 }, back: { coin: 100, powder: 4 }, risk: 0.07 },
    bold: { out: { timber: 60, food: 40 }, back: { coin: 320, powder: 15 }, risk: 0.28 },
  },
};
export const isPartner = (id: string): id is TradeTo => id in PARTNERS;

/** out of the west gate and along the roads of the one map (world.ts ROADS) */
const POST: P[] = [{ x: 108.5, y: 92.5 }, { x: 103.5, y: 92.5 }, { x: 96.5, y: 93.5 }, { x: 80.5, y: 95.5 }];
const WEST: P[] = [...POST, { x: 62.5, y: 96.5 }];
const ALBANY: P[] = [...WEST, { x: 50.5, y: 90.5 }, { x: 44.5, y: 86.5 }, { x: 36.5, y: 80.5 }, { x: 24.5, y: 70.5 }];
const SEA0: P[] = [{ x: 126.5, y: 93.5 }, { x: 131.5, y: 91.5 }];
export const LANES: Record<TradeTo, P[]> = {
  massachusett: [...POST.slice(0, 2), { x: 92.5, y: 108.5 }],
  nipmuc: [...POST, { x: 78.5, y: 84.5 }],
  springfield: WEST,
  mohican: [...ALBANY.slice(0, 7), { x: 36.5, y: 88.5 }],
  albany: ALBANY,
  mohawk: [...ALBANY, { x: 14.5, y: 52.5 }],
  oneida: [...ALBANY, { x: 10.5, y: 76.5 }],
  banks: [...SEA0, { x: 137.5, y: 78.5 }, { x: 146.5, y: 68.5 }, { x: 152.5, y: 62.5 }],
  indies: [...SEA0, { x: 139.5, y: 94.5 }, { x: 140.5, y: 106.5 }, { x: 140.5, y: 130.5 }, { x: 150.5, y: 152.5 }],
};

interface Run {
  route: number; to: TradeTo; bold: boolean; phase: 'load' | 'out' | 'there' | 'back' | 'stopped';
  /** the wagon or ship, 0 while there is none */
  unit: number; t: number; trips: number; /** it has set out before, so a new one must be paid for */ sailed: boolean;
  /** trouble waiting on the way home: how near home it strikes, 0 for none */
  ambush: number; cargo: Partial<Stores>; short: boolean;
}
export interface Rider { cart: number; to: PlaceId }
export interface TradeState {
  runs?: Run[];
  riders?: Rider[];
  /** places a rider has reached, and when */
  told?: Partial<Record<PlaceId, number>>;
  hinted?: boolean;
  [key: string]: unknown;
}
export const newTradeState = (): TradeState => ({});
const st = (g: G) => g.x.trade as TradeState & { runs: Run[]; riders: Rider[]; told: Partial<Record<PlaceId, number>> };
function ready(g: G) { const s = g.x.trade; s.runs ??= []; s.riders ??= []; s.told ??= {}; return st(g); }

const NO = (why: string): Can => ({ ok: false, why });
const OK: Can = { ok: true, why: '' };
const nation = (g: G, id: string) => g.nations.find((n) => n.id === (id as NationId));
const nameOf = (g: G, id: PlaceId) => g.places.find((p) => p.id === id)!.name.replace(/ town$/, '').replace(/^To the /, 'the ');
const short = (g: G, cost: Partial<Stores>) => `Not enough ${(Object.keys(cost) as (keyof Stores)[]).filter((k) => g.stores[k] < cost[k]!).join(' and ')}.`;
const list = (c: Partial<Stores>) => Object.entries(c).map(([k, n]) => `${n} ${k}`).join(' and ');

export const routeSlots = (g: G) => TRADE.base + g.buildings.filter((b) => (b.type === 'market' || b.type === 'longwharf' || b.type === 'post') && working(b)).length + (best(g, 'market') >= 2 ? 1 : 0) + (best(g, 'longwharf') >= 2 ? 1 : 0) + ((g.x.trade.extra as number) ?? 0);
/** a ropewalk halves the timber a ship takes to fit out */
const outfitOf = (g: G, by: 'wagon' | 'ship'): Partial<Stores> =>
  by === 'ship' && best(g, 'ropewalk') >= 0 ? { ...TRADE.outfit.ship, timber: TRADE.outfit.ship.timber / 2 } : { ...TRADE.outfit[by] };
export const hasRoute = (g: G, to: PlaceId) => g.routes.some((r) => r.to === to);

export function canTrade(g: G, to: TradeTo): Can {
  const p = PARTNERS[to];
  const n = nation(g, to);
  if (n) {
    if (to === 'mohawk' && holdsToKing(g)) return NO('The Mohawk hold to the King. The road is closed.');
    if (n.standing < TRADE.standing) return NO(`The ${n.name} have closed the road to you.`);
  }
  if (p.by === 'ship') {
    if (!g.buildings.some((b) => (b.type === 'wharf' || b.type === 'longwharf') && working(b))) return NO('Build a wharf first.');
  } else if (!g.places.find((q) => q.id === to)!.known) return NO('Find the place first.');
  if (hasRoute(g, to)) return NO('That route is already open.');
  if (g.routes.length >= routeSlots(g)) return NO('All your traders are out. A trading post or market hall adds one.');
  const cost = outfitOf(g, p.by);
  return afford(g, cost) ? OK : NO(short(g, cost));
}
/** April 1775 onward, once the war has gone north */
export const holdsToKing = (g: G) => g.age === 4 && (!!g.chapters.open.northern || g.chapters.done.northern !== undefined);

export function openRoute(g: G, to: TradeTo, bold = false): string | null {
  const s = ready(g);
  if (!canTrade(g, to).ok) return null;
  const p = PARTNERS[to];
  pay(g, outfitOf(g, p.by));
  const route: Route = { id: newId(g), to, by: p.by, safe: true, earned: 0 };
  g.routes.push(route);
  s.runs.push({ route: route.id, to, bold: bold && !!p.bold, phase: 'load', unit: 0, t: 0, trips: 0, sailed: false, ambush: 0, cargo: {}, short: false });
  return p.by === 'ship' ? 'She makes ready to sail.' : 'The wagon is being loaded.';
}

export function closeRoute(g: G, to: PlaceId): boolean {
  const s = ready(g);
  const route = g.routes.find((r) => r.to === to);
  if (!route) return false;
  const run = s.runs.find((r) => r.route === route.id);
  g.routes.splice(g.routes.indexOf(route), 1);
  if (run) {
    remove(g, run.unit);
    s.runs.splice(s.runs.indexOf(run), 1);
  }
  return true;
}

function remove(g: G, unit: number): void {
  const i = g.carts.findIndex((c) => c.id === unit);
  if (i >= 0) g.carts.splice(i, 1);
  const j = g.ships.findIndex((c) => c.id === unit);
  if (j >= 0) g.ships.splice(j, 1);
}

export function newCart(g: G, kind: Cart['kind'], at: P, path: P[], load: string, route: number | null = null): Cart {
  const c: Cart = { id: newId(g), kind, side: 'town', x: at.x, y: at.y, fx: -1, fy: 0, route, path, hp: TRADE.wagon.hp, maxHp: TRADE.wagon.hp, load };
  g.carts.push(c);
  return c;
}

/** move along the points; true when the last is reached */
export function follow(u: { x: number; y: number; fx: number; fy: number }, path: P[], d: number): boolean {
  while (path.length && d > 0) {
    const p = path[0];
    const dx = p.x - u.x, dy = p.y - u.y, l = Math.hypot(dx, dy);
    if (l > 1e-6) { u.fx = dx / l; u.fy = dy / l; }
    if (l <= d) { u.x = p.x; u.y = p.y; d -= l; path.shift(); } else { u.x += (dx / l) * d; u.y += (dy / l) * d; d = 0; }
  }
  return !path.length;
}

const deal = (run: Run) => (run.bold ? PARTNERS[run.to].bold! : PARTNERS[run.to].deal);
const unitOf = (g: G, run: Run): Cart | Ship | undefined => (PARTNERS[run.to].by === 'ship' ? g.ships.find((q) => q.id === run.unit) : g.carts.find((q) => q.id === run.unit));

function riskOf(g: G, run: Run): number {
  let r = deal(run).risk;
  if (PARTNERS[run.to].by === 'ship') {
    if (g.tech.includes('convoys')) r /= 2;
    if (best(g, 'lighthouse') >= 2) r /= 2;
    if (deed(g, 'pilots')) r *= 0.75;
    if (deed(g, 'beacon')) r *= 0.75;
    // the King's ships watch the harbour
    if (g.age === 4) r += 0.1;
  } else {
    if ((nation(g, run.to)?.standing ?? 0) >= NATION.friend || g.nations.some((n) => n.allied)) r /= 2;
  }
  return r;
}

function depart(g: G, run: Run, route: Route): void {
  const p = PARTNERS[run.to];
  const out = deal(run).out;
  const outfit = !run.unit && run.sailed ? outfitOf(g, p.by) : {};
  const cost: Partial<Stores> = { ...out };
  for (const k of Object.keys(outfit) as (keyof Stores)[]) cost[k] = (cost[k] ?? 0) + (outfit as Partial<Stores>)[k]!;
  if (!afford(g, cost)) {
    if (!run.short) { run.short = true; note(g, `The ${nameOf(g, run.to)} trade waits: it needs ${list(cost)}.`, 'plain'); }
    return;
  }
  run.short = false;
  pay(g, cost);
  const home = LANES[run.to][0];
  const path = LANES[run.to].slice(1).map((q) => ({ ...q }));
  let unit = unitOf(g, run);
  if (!unit) {
    if (p.by === 'ship') {
      const ship: Ship = { id: newId(g), kind: run.to === 'banks' ? 'fisher' : 'brig', side: 'town', x: home.x, y: home.y, fx: 1, fy: 0, hp: TRADE.ship.hp, maxHp: TRADE.ship.hp, sinceShot: 99, men: 0, to: null };
      g.ships.push(ship);
      unit = ship;
    } else unit = newCart(g, 'wagon', home, [], '', route.id);
    run.unit = unit.id;
  }
  run.sailed = true;
  // heaped-up stores go out as extra goods and come home as coin
  run.cargo = { ...deal(run).back };
  let extra = 0;
  for (const k of ['food', 'timber'] as const) {
    const n = Math.min(TRADE.extra, Math.max(0, g.stores[k] - TRADE.surplus));
    g.stores[k] -= n; extra += n;
  }
  if (g.stores.coin > TRADE.glut) { extra = 0; if (run.cargo.coin) run.cargo.coin = Math.round(run.cargo.coin / 4); }
  if (extra > 0) run.cargo.coin = (run.cargo.coin ?? 0) + Math.round(extra * TRADE.rate);
  if (p.by === 'ship' && g.tech.includes('shipwrights')) for (const k of Object.keys(run.cargo) as (keyof Stores)[]) run.cargo[k] = Math.round(run.cargo[k]! * STUDY.shipwrights);
  // the first two trips always get through
  const reach = dist(home, LANES[run.to][LANES[run.to].length - 1]);
  run.ambush = run.trips > 1 && rand(g) < riskOf(g, run) ? reach * (0.45 + rand(g) * 0.35) : 0;
  if (p.by === 'ship') {
    const rope = best(g, 'ropewalk'), mast = (best(g, 'shipyard') === 2 ? 0.15 : 0) + 0.1 * Math.max(0, best(g, 'longwharf') - 2);
    const more = 1 + (rope > 0 ? 0.15 * rope * placedWell(g, 'ropewalk') : 0) + mast;
    for (const k of Object.keys(run.cargo) as (keyof Stores)[]) run.cargo[k] = Math.round(run.cargo[k]! * more);
  }
  run.phase = 'out';
  if ('load' in unit) { unit.path = path; unit.load = `Bound for ${nameOf(g, run.to)} with ${list(out)}.`; unit.hp = unit.maxHp; } else unit.to = path[0] ?? null;
}

/** the path of a ship is what is left of its lane */
function lane(run: Run, ship: Ship): P[] {
  const all = LANES[run.to];
  const pts = run.phase === 'back' ? [...all].reverse() : all;
  const i = pts.findIndex((q) => ship.to && q.x === ship.to.x && q.y === ship.to.y);
  return i < 0 ? [] : pts.slice(i).map((q) => ({ ...q }));
}

function advance(g: G, run: Run, unit: Cart | Ship, dt: number): boolean {
  if ('load' in unit) return follow(unit, unit.path, TRADE.wagon.speed * (g.tech.includes('drovers') ? STUDY.drovers : 1) * (deed(g, 'carrying') ? 1.2 : 1) * dt);
  const path = lane(run, unit);
  const done = follow(unit, path, TRADE.ship.speed * (best(g, 'ropewalk') >= 0 ? 1.35 : 1) * dt);
  unit.to = path[0] ?? null;
  return done;
}

function arrive(g: G, run: Run, route: Route): void {
  let sum = 0;
  for (const k of Object.keys(run.cargo) as (keyof Stores)[]) { g.stores[k] += run.cargo[k]!; sum += run.cargo[k]!; }
  route.earned += sum;
  const unit = unitOf(g, run);
  if (unit && sum) {
    for (const k of Object.keys(run.cargo) as (keyof Stores)[]) if (run.cargo[k]) fx(g, { t: 'gain', x: unit.x, y: unit.y, store: k, n: run.cargo[k]! });
  }
  if (sum) {
    route.safe = true;
    run.trips++;
    if (run.trips === 1) note(g, `First goods home from ${nameOf(g, run.to)}: ${list(run.cargo)}.`, 'good', LANES[run.to][0]);
    const n = nation(g, run.to);
    if (n && n.standing < NATION.tradeCap) n.standing = Math.min(NATION.tradeCap, n.standing + NATION.trade);
  }
  run.cargo = {};
  run.phase = 'load';
  run.t = TRADE.wait;
}

/** robbers hold a wagon; a town company close by in time drives them off */
export function robCart(g: G, id: number, seconds = TRADE.rescue): boolean {
  const c = g.carts.find((q) => q.id === id);
  if (!c || c.side !== 'town') return false;
  const run = ready(g).runs.find((r) => r.unit === id);
  if (!run || run.phase === 'stopped') return false;
  run.phase = 'stopped'; run.t = seconds; run.ambush = 0;
  c.load = 'Stopped by robbers. Send a company.';
  const route = g.routes.find((r) => r.id === run.route)!;
  route.safe = false;
  note(g, `Robbers have stopped the ${nameOf(g, run.to)} wagon. A company has ${seconds} seconds to reach it.`, 'bad', c);
  return true;
}

function lose(g: G, run: Run, unit: Cart | Ship): void {
  const route = g.routes.find((r) => r.id === run.route)!;
  route.safe = false;
  run.cargo = {}; run.unit = 0; run.phase = 'load'; run.t = 30; run.ambush = 0; run.short = false;
  
  if ('load' in unit) note(g, `The ${nameOf(g, run.to)} wagon is lost. Another will set out when the town can pay for it.`, 'bad', unit);
  else { fx(g, { t: 'splash', x: unit.x, y: unit.y }); note(g, `The ${run.to === 'banks' ? 'fishing boat' : 'brig'} is lost at sea. Another will sail when the town can pay for her.`, 'bad', unit); }
  remove(g, unit.id);
}

/** harm to a wagon from the war rules; true if it is destroyed */
export function attackCart(g: G, id: number, damage: number): boolean {
  const c = g.carts.find((q) => q.id === id);
  if (!c) return false;
  c.hp -= damage;
  if (c.hp > 0) return false;
  const run = ready(g).runs.find((r) => r.unit === id);
  if (run) lose(g, run, c); else remove(g, id);
  return true;
}
export function attackShip(g: G, id: number, damage: number): boolean {
  const s = g.ships.find((q) => q.id === id);
  const run = s && ready(g).runs.find((r) => r.unit === id);
  if (!s || !run) return false;
  s.hp -= damage;
  if (s.hp > 0) return false;
  lose(g, run, s);
  return true;
}
export const cartsNear = (g: G, p: P, r: number) => g.carts.filter((c) => c.side === 'town' && dist(c, p) <= r);

/** a rider on a fast horse; the war rules ask `riderArrived` */
export function sendRider(g: G, to: PlaceId): boolean {
  const s = ready(g);
  const p = g.places.find((q) => q.id === to);
  if (!p || s.riders.some((r) => r.to === to) || s.told[to] !== undefined) return false;
  const start = { x: 112.5, y: 95.5 };
  const way: P[] = to === 'charlestown' ? [{ x: 112.5, y: 74.5 }]
    : to === 'dorchester' ? [{ x: 112.5, y: 103.5 }, { x: 120.5, y: 106.5 }]
      : to === 'lexington' ? [...POST.slice(0, 3), { x: p.x, y: p.y }]
        : isPartner(to) ? LANES[to].map((q) => ({ ...q })) : [{ x: p.x, y: p.y }];
  const c = newCart(g, 'rider', start, way, `A rider for ${p.name}.`);
  s.riders.push({ cart: c.id, to });
  return true;
}
export const riderArrived = (g: G, to: PlaceId) => (g.x.trade as TradeState).told?.[to] !== undefined;

/** every fixed step of dt seconds */
export function stepTrade(g: G, dt: number): void {
  const s = ready(g);
  for (let i = s.riders.length - 1; i >= 0; i--) {
    const r = s.riders[i], c = g.carts.find((q) => q.id === r.cart);
    if (c && !follow(c, c.path, 3.6 * dt)) { if (g.x.tick % 20 === 0) reveal(g, c, g.tech.includes('scouts') ? 12 : 5); continue; }
    if (c) { s.told[r.to] = g.time; note(g, `Your rider has reached ${nameOf(g, r.to)}.`, 'good', c); remove(g, c.id); }
    s.riders.splice(i, 1);
  }
  for (const run of s.runs) {
    const route = g.routes.find((r) => r.id === run.route)!;
    // the road closes when a nation closes it
    if ((run.to === 'mohawk' && holdsToKing(g)) || (nation(g, run.to)?.standing ?? 0) < TRADE.standing) {
      note(g, `The ${nation(g, run.to)!.name} have closed the road. The wagon is home.`, 'bad');
      closeRoute(g, run.to);
      break;
    }
    if (run.phase === 'load') {
      if ((run.t -= dt) <= 0) depart(g, run, route);
      continue;
    }
    const unit = unitOf(g, run);
    if (!unit) { run.unit = 0; run.phase = 'load'; run.t = 30; continue; }
    if ('load' in unit) {
      // foes on the road do a wagon harm
      const foe = g.companies.find((c) => c.side === 'foe' && c.men > 0 && dist(c, unit) <= TRADE.nearby);
      if (foe && attackCart(g, unit.id, 7 * dt)) continue;
      if (g.tech.includes('scouts') && g.x.tick % 30 === 0) reveal(g, unit, 9);
    }
    if (run.phase === 'stopped') {
      const help = townCompanies(g).some((c) => c.reform <= 0 && c.men >= 1 && dist(c, unit) <= TRADE.nearby);
      run.t -= dt;
      if (help) {
        run.phase = 'back';
        route.safe = true;
        g.stores.coin += 30;
        note(g, 'The robbers run. The load is saved, and 30 coin they left behind.', 'good', unit);
        if ('load' in unit) unit.load = `Coming home from ${nameOf(g, run.to)} with ${list(run.cargo)}.`;
      } else if (run.t <= 0) {
        run.phase = 'back';
        run.cargo = {};
        if ('load' in unit) { unit.load = 'Coming home empty.'; unit.hp = Math.max(1, unit.hp - 40); }
        note(g, 'The robbers have taken the load.', 'bad', unit);
      }
      continue;
    }
    if (run.phase === 'there') {
      if ((run.t -= dt) > 0) continue;
      run.phase = 'back';
      const path = [...LANES[run.to]].reverse().slice(1).map((q) => ({ ...q }));
      if ('load' in unit) { unit.path = path; unit.load = `Coming home from ${nameOf(g, run.to)} with ${list(run.cargo)}.`; } else unit.to = path[0];
      continue;
    }
    const done = advance(g, run, unit, dt);
    if (run.phase === 'back' && run.ambush && dist(unit, LANES[run.to][0]) <= run.ambush) {
      run.ambush = 0;
      if ('load' in unit) { robCart(g, unit.id); continue; }
      lose(g, run, unit);
      continue;
    }
    if (!done) continue;
    if (run.phase === 'out') { run.phase = 'there'; run.t = TRADE.wait; } else arrive(g, run, route);
  }
}

const odds = (r: number) => (r < 0.02 ? 'Almost never lost.' : `About 1 trip in ${Math.max(2, Math.round(1 / r))} ${r > 0.15 ? 'is lost' : 'meets trouble'}.`);

function offer(g: G, to: TradeTo, id: 'trade' | 'trade-bold', bold: boolean): PlaceAct {
  const p = PARTNERS[to], d = bold ? p.bold! : p.deal;
  const label = p.by === 'wagon' ? 'Open a trade route' : bold ? 'Far grounds, more risk' : 'The safer run';
  return {
    id, label: to === 'indies' && bold ? 'The long run, more risk' : label,
    says: `${bold || p.by === 'wagon' ? '' : ''}${p.says} Sends ${list(d.out)}, brings ${list(d.back)}. ${odds(d.risk)}`,
    cost: outfitOf(g, p.by), can: canTrade(g, to),
  };
}

export function tradeActs(g: G, id: PlaceId): PlaceAct[] {
  const out: PlaceAct[] = [];
  if (isPartner(id)) {
    if (hasRoute(g, id)) out.push({ id: 'stoptrade', label: 'Stop the route', says: 'It comes home and goes no more.', cost: {}, can: OK });
    else {
      out.push(offer(g, id, 'trade', false));
      if (PARTNERS[id].bold) out.push(offer(g, id, 'trade-bold', true));
    }
  }
  // riders are for April 1775, to the places near at hand
  if (g.chapters.open.lexington && (id === 'lexington' || id === 'charlestown' || id === 'dorchester')) {
    const sent = ready(g).riders.some((r) => r.to === id) || riderArrived(g, id);
    out.push({ id: 'rider', label: 'Send a rider', says: 'He carries the alarm faster than men can march.', cost: {}, can: sent ? NO('A rider has gone.') : OK });
  }
  return out;
}

/** null = not an act of this module */
export function tradeDo(g: G, id: PlaceId, act: PlaceAct['id'], _who?: number): string | null {
  if (act === 'stoptrade') return closeRoute(g, id) ? 'The route is closed.' : null;
  if (act === 'rider') return sendRider(g, id) ? 'The rider is away.' : null;
  if (act !== 'trade' && act !== 'trade-bold') return null;
  if (!isPartner(id) || (act === 'trade-bold' && !PARTNERS[id].bold)) return null;
  return openRoute(g, id, act === 'trade-bold');
}

/** tap a wagon with a company chosen: go and stand by it */
export function tradeOrder(g: G, who: { kind: string; id: number }, to: Target): string | null {
  if (who.kind !== 'company' || to.kind !== 'cart') return null;
  const c = g.companies.find((q) => q.id === who.id && q.side === 'town');
  const cart = g.carts.find((q) => q.id === to.id);
  if (!c || !cart || c.reform > 0) return null;
  c.post = openTile(g, Math.floor(cart.x), Math.floor(cart.y));
  c.goal = { ...c.post }; c.target = null; c.doing = 'march';
  halt(c);
  return 'To the wagon';
}

export function tradeGoal(g: G): Goal | null {
  const run = (g.x.trade as TradeState).runs?.find((r) => r.phase === 'stopped');
  const c = run && g.carts.find((q) => q.id === run.unit);
  return c ? { id: 'robbers', text: 'Robbers: send a company to the wagon', lead: { open: 'look', at: { x: c.x, y: c.y } } } : null;
}

export function tradeAims(g: G): Aim[] {
  if (g.age < 3 || g.routes.length) return [];
  return [{ id: 'trade-first', text: 'Open a trade route', place: 'massachusett', done: false }];
}
