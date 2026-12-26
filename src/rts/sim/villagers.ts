/** Villagers: gathering, building, mending, sheltering, and finding work for themselves. */
import type { Building, Game, Job, P, Res, Store } from '../types';
import { BUILDINGS, HUNT_LOAD, IDLE_AUTO, IDLE_MOVED, LEVEL_SLOTS, RATE, REBALANCE, RING_DEF, STORES, STUDY, TIMBER_RANGE, VILLAGER, WAR, WORK_RANGE } from './balance';
import { finishSite } from './build';
import { best, deed, levelOf, raiseWork } from './city';
import { goTo, halt, openTile, reachable, reshape, tileRect, type Rect } from './path';
import { bestRes, removeRes, resById } from './res';
import { isTree, RING } from './world';
import { asG, centreOf, dist, fx, mid, newId, note, threats, working, type G, type V } from './state';

export function newVillager(g: G, p: P): V {
  const id = newId(g);
  return {
    id, woman: id % 3 === 0, x: p.x, y: p.y, fx: 0, fy: 1, hp: VILLAGER.hp, maxHp: VILLAGER.hp,
    job: { do: 'idle' }, then: null, carry: 0, carryKind: null, pose: 'stand', path: [], poseTime: 0,
    idle: 0, moved: false, fled: false, key: '', wait: 0, stay: 0,
  };
}

const around = (b: Building): Rect => ({ x0: b.x - 1, y0: b.y - 1, x1: b.x + b.size, y1: b.y + b.size });
const onto = (b: Building): Rect => ({ x0: b.x, y0: b.y, x1: b.x + b.size - 1, y1: b.y + b.size - 1 });
/** fields and wharves are stood on; everything else is worked from beside */
export const workRect = (b: Building): Rect => (b.type === 'field' || b.type === 'wharf' || b.type === 'longwharf' ? onto(b) : around(b));

export function setJob(v: V, job: Job): void {
  v.job = job; v.idle = 0; v.moved = false; v.fled = false; v.stay = 0;
  halt(v);
  if (v.pose === 'inside') v.pose = 'stand';
}
export function resume(v: V): void {
  const next = v.then ?? { do: 'idle' as const };
  v.then = null;
  setJob(v, next);
}
/** leave the present work for something else and remember it */
export function divert(v: V, job: Job): void {
  if (v.job.do === 'gather' || v.job.do === 'idle') v.then = v.job;
  setJob(v, job);
}

type Hand = (typeof STORES)[number];
const jobStore = (v: V): Store | null => {
  const j = v.job.do === 'gather' ? v.job : v.then?.do === 'gather' ? v.then : null;
  return j ? j.store : null;
};

export function workers(game: Game): Record<Store | 'idle', number> {
  const out = { food: 0, timber: 0, coin: 0, powder: 0, idle: 0 };
  for (const v of asG(game).villagers) {
    const s = jobStore(v);
    if (s) out[s]++;
    else if (v.job.do === 'idle' || v.job.do === 'go') out.idle++;
  }
  return out;
}

export function slotsFor(b: Building, store: Store): number {
  if (!working(b)) return 0;
  const more = store === 'food' || store === 'coin' ? LEVEL_SLOTS[b.type]?.[store]?.[levelOf(b)] ?? 0 : 0;
  return (BUILDINGS[b.type].jobs?.find((j) => j.store === store)?.slots ?? 0) + more;
}
export function taken(g: G, at: number, store: Store, but?: V): number {
  return g.villagers.filter((v) => {
    if (v === but) return false;
    const j = v.job.do === 'gather' ? v.job : v.then?.do === 'gather' ? v.then : null;
    return j?.at === at && j.store === store;
  }).length;
}

function nearestRes(g: G, from: P, pred: (r: Res) => boolean, drop: P, range = WORK_RANGE): Res | null {
  return bestRes(g, from.x, from.y, range, (r) => {
    if (!pred(r) || !reachable(g, tileRect(r.x, r.y, 1))) return null;
    const p = { x: r.x + 0.5, y: r.y + 0.5 };
    return dist(from, p) * 0.5 + dist(drop, p);
  });
}

export function dropFor(g: G, from: P, store: Store): Building {
  let best = centreOf(g), bd = dist(from, mid(best));
  if (store === 'timber') {
    for (const b of g.buildings) {
      if (b.type !== 'mill' || !working(b)) continue;
      const d = dist(from, mid(b));
      if (d < bd) { bd = d; best = b; }
    }
  }
  return best;
}

/** the next place to work at a store, or null if the town has none left */
export function source(g: G, v: V, store: Store, at?: number): Job | null {
  if (at !== undefined) {
    const b = g.buildings.find((q) => q.id === at);
    if (b && taken(g, at, store, v) < slotsFor(b, store)) return { do: 'gather', store, at };
    if (b?.type === 'mill' && store === 'timber') {
      const tree = nearestRes(g, mid(b), isTree, mid(b));
      if (tree) return { do: 'gather', store, res: tree.id };
    }
  }
  if (store === 'powder') return null;
  const drop = mid(dropFor(g, v, store));
  if (store === 'timber') {
    const tree = nearestRes(g, v, isTree, drop, TIMBER_RANGE);
    return tree ? { do: 'gather', store, res: tree.id } : null;
  }
  if (store === 'food') {
    const bush = nearestRes(g, v, (r) => r.kind === 'berries', drop, 24);
    if (bush) return { do: 'gather', store, res: bush.id };
  }
  for (const type of store === 'food' ? (['field', 'wharf'] as const) : (['longwharf', 'market', 'post', 'wharf', 'shipyard'] as const)) {
    const free = g.buildings
      .filter((b) => b.type === type && taken(g, b.id, store, v) < slotsFor(b, store))
      .sort((a, b) => dist(v, mid(a)) - dist(v, mid(b)));
    if (free.length) return { do: 'gather', store, at: free[0].id };
  }
  // with nothing built, go hunting
  if (store === 'food') {
    const herd = nearestRes(g, v, (r) => r.kind === 'deer', drop);
    if (herd) return { do: 'gather', store, res: herd.id };
  }
  return null;
}

const WANT: Record<Hand, string> = {
  food: 'No food left to gather. Build a field or a wharf.',
  timber: 'No timber within reach.',
  coin: 'Nowhere to trade. Build a trading post or a wharf.',
};
/** say why nobody more can trade: none built, all of them damaged or unfinished, or every place taken */
function noTrade(g: G): string {
  const places = g.buildings.filter((b) => BUILDINGS[b.type].jobs?.some((j) => j.store === 'coin'));
  if (!places.length) return WANT.coin;
  return places.some(working) ? 'Every place to trade is taken. A trading post or another wharf adds more.'
    : 'No trading until the wharf or post is mended or finished.';
}

export function scarcest(g: G, v: V): Job | null {
  const weight: Record<Hand, number> = { food: 1, timber: 1, coin: 0.6 };
  const order = [...STORES].sort((a, b) => g.stores[a] / weight[a] - g.stores[b] / weight[b]);
  for (const s of order) {
    const j = source(g, v, s);
    if (j) return j;
  }
  return null;
}

/** the player's own word on who works where holds for a while */
export function shift(game: Game, store: Store, by: 1 | -1): boolean {
  const g = asG(game);
  g.x.study.shiftedAt = g.time;
  return move(g, store, by);
}

/** nobody need tap for it: when one store heaps up and another runs low, a hand walks over */
export function rebalance(g: G): void {
  // the player's own word holds for a while, unless a store has grown into a heap
  const set = g.x.study.shiftedAt as number | undefined;
  if (set !== undefined && g.time - set < REBALANCE.after && !STORES.some((s) => g.stores[s] > REBALANCE.heap)) return;
  const w = workers(g);
  const low = [...STORES].sort((a, b) => g.stores[a] - g.stores[b])[0];
  const rich = STORES.filter((s) => s !== low && w[s] > 0 && (g.stores[s] > REBALANCE.heap || (g.stores[s] > REBALANCE.rich && g.stores[low] < REBALANCE.poor && w[s] > 1)))
    .sort((a, b) => g.stores[b] - g.stores[a])[0];
  if (!rich) return;
  // a heap calls for more than one pair of hands to be taken off it
  let n = g.stores[rich] > REBALANCE.heap ? 3 : 1;
  for (const v of g.villagers.filter((q) => q.job.do === 'gather' && q.job.store === rich).reverse()) {
    const job = source(g, v, low);
    if (!job) return;
    v.then = null;
    setJob(v, job);
    if (--n <= 0) return;
  }
}

function move(g: G, store: Store, by: 1 | -1): boolean {
  const free = g.villagers.filter((v) => !v.fled && v.job.do !== 'shelter');
  if (by === -1) {
    const v = free.filter((q) => jobStore(q) === store).pop();
    if (!v) return false;
    v.then = null;
    setJob(v, { do: 'idle' });
    v.moved = true;
    return true;
  }
  // those sent somewhere (a corner, a tea ship, a hidden gun) are left to get on with it
  let pool = free.filter((v) => v.job.do === 'idle');
  if (!pool.length) {
    const w = workers(g);
    const big = STORES.filter((s) => s !== store).sort((a, b) => w[b] - w[a])[0];
    pool = free.filter((v) => jobStore(v) === big);
  }
  if (!pool.length) return false;
  const centre = mid(centreOf(g));
  pool.sort((a, b) => dist(a, centre) - dist(b, centre));
  for (const v of pool) {
    const job = source(g, v, store);
    if (!job) return false;
    v.then = null;
    setJob(v, job);
    return true;
  }
  return false;
}

function deposit(g: G, v: V): void {
  const s = v.carryKind!;
  // a better sawyard by the woods gets more out of each load
  const yard = s === 'timber' ? g.buildings.find((b) => b.type === 'mill' && working(b) && levelOf(b) > 0 && dist(v, mid(b)) < 4) : undefined;
  g.stores[s] += v.carry * (yard ? 1 + 0.15 * levelOf(yard) : 1);
  fx(g, { t: 'gain', x: v.x, y: v.y, store: s, n: v.carry });
  v.carry = 0; v.carryKind = null;
}

function gatherRate(g: G, store: Store, at: Building | null, res: Res | null): number {
  let r: number = store === 'timber' ? RATE.timber : store === 'coin' ? RATE.coin
    : at ? (at.type === 'wharf' ? RATE.fish : RATE.corn) : res?.kind === 'deer' ? RATE.deer : RATE.berries;
  if (g.tech.includes('tools')) r *= 1.2;
  if (store === 'timber' && g.tech.includes('sawpits')) r *= STUDY.sawpits;
  if (store === 'food') {
    const by = at ? (at.type === 'wharf' ? 'nets' : 'husbandry') : res?.kind === 'deer' ? 'deerstalking' : 'orchards';
    if (g.tech.includes(by)) r *= STUDY[by];
  }
  if (at?.type === 'field' && store === 'food') r *= (levelOf(at) === 2 ? 1.25 : 1) * (deed(g, 'seed') ? 1.1 : 1);
  if (res?.kind === 'deer' && deed(g, 'hunting')) r *= 1.25;
  if (store === 'timber' && deed(g, 'millrace')) r *= 1.1;
  if (best(g, 'smithy') === 2) r *= 1.05;
  if (g.age === 4) r *= store === 'coin' ? WAR.coin : at?.type === 'wharf' ? WAR.fish : 1;
  if (store === 'coin' && g.buildings.some((b) => b.type === 'shipyard' && working(b))) r *= 1.5;
  return r;
}

function walk(g: G, v: V, r: Rect, dt: number): boolean {
  const there = goTo(g, v, r, (g.tech.includes('carts') ? VILLAGER.cartSpeed : VILLAGER.speed) * (deed(g, 'paths') ? 1.1 : 1), dt);
  if (!there) v.pose = v.carry >= 1 ? 'carry' : 'walk';
  return there;
}

function idleNow(v: V): void { v.then = null; setJob(v, { do: 'idle' }); v.pose = 'stand'; }

function gather(g: G, v: V, job: Extract<Job, { do: 'gather' }>, dt: number): void {
  const at = job.at !== undefined ? g.buildings.find((b) => b.id === job.at) ?? null : null;
  const hunting = job.res !== undefined && resById(g, job.res)?.kind === 'deer';
  const load = (g.tech.includes('carts') ? VILLAGER.cartCarry : VILLAGER.carry) * (hunting ? HUNT_LOAD : 1);
  const full = v.carry >= load - 1e-9;
  const wrong = v.carry > 0 && v.carryKind !== job.store;
  if (full || wrong) {
    // field, wharf and trading places take their own loads on the spot
    if (at && working(at) && !wrong) { deposit(g, v); return; }
    if (walk(g, v, around(dropFor(g, v, v.carryKind!)), dt)) deposit(g, v);
    return;
  }
  // sent home with part of a load: hand it in, then find work again
  if (job.res === undefined && job.at === undefined) {
    if (v.carry > 0) { if (walk(g, v, around(dropFor(g, v, job.store)), dt)) deposit(g, v); return; }
    const next = source(g, v, job.store);
    if (next) { v.job = next; halt(v); } else idleNow(v);
    return;
  }
  let res: Res | null = null;
  if (job.res !== undefined) res = resById(g, job.res);
  if ((job.res !== undefined && !res) || (job.at !== undefined && (!at || !slotsFor(at, job.store)))) {
    const next = source(g, v, job.store);
    if (next) { v.job = next; halt(v); return; }
    if (v.carry > 0) { if (walk(g, v, around(dropFor(g, v, job.store)), dt)) deposit(g, v); return; }
    if (g.time - (g.x.noSource[job.store] ?? -99) > 60) { g.x.noSource[job.store] = g.time; note(g, job.store === 'coin' ? noTrade(g) : WANT[job.store as Hand], 'bad'); }
    idleNow(v);
    return;
  }
  const rect = at ? workRect(at) : tileRect(res!.x, res!.y, 1);
  if (!walk(g, v, rect, dt)) {
    // a tree that turns out to be walled in is given up for another
    if (res && v.wait > 0 && !v.path.length) { const next = source(g, v, job.store); if (next) v.job = next; }
    return;
  }
  if (res) { const dx = res.x + 0.5 - v.x, dy = res.y + 0.5 - v.y, l = Math.hypot(dx, dy) || 1; v.fx = dx / l; v.fy = dy / l; }
  v.pose = job.store === 'timber' ? 'chop' : res?.kind === 'deer' ? 'hunt' : 'pick';
  v.poseTime += dt;
  let take = Math.min(gatherRate(g, job.store, at, res) * dt, load - v.carry);
  if (res) { take = Math.min(take, res.left); res.left -= take; }
  v.carry += take; v.carryKind = job.store;
  if (res && res.left <= 1e-9) {
    removeRes(g, res);
    // a felled tree opens quicker ground, so the walking grid must hear of it
    if (isTree(res)) { g.stats.felled++; fx(g, { t: 'treefall', x: res.x, y: res.y, kind: res.kind }); reshape(g); } else g.rev++;
  }
}

/** inside each side of the palisade: where its builders stand */
const SPOTS: P[] = [
  { x: (RING.x0 + RING.x1) >> 1, y: RING.y0 + 1 }, { x: RING.x1 - 1, y: (RING.y0 + RING.y1) >> 1 },
  { x: (RING.x0 + RING.x1) >> 1, y: RING.y1 - 1 }, { x: RING.x0 + 1, y: (RING.y0 + RING.y1) >> 1 },
];

/** the stretch of ring this builder raises or mends, from inside */
function ringSpot(g: G, v: V): P {
  const hurt = g.ring!.built >= 1 ? g.ring!.pieces.find((p) => p.hp < p.maxHp) : undefined;
  if (hurt) {
    const x = Math.floor(hurt.x), y = Math.floor(hurt.y);
    return { x: x === RING.x0 ? x + 1 : x === RING.x1 ? x - 1 : x, y: y === RING.y0 ? y + 1 : y === RING.y1 ? y - 1 : y };
  }
  const n = g.villagers.filter((q) => q.job.do === 'ring' && q.id < v.id).length;
  return SPOTS[n % 4];
}

function build(g: G, v: V, at: number, dt: number): void {
  const b = g.buildings.find((q) => q.id === at);
  if (!b || (b.built >= 1 && !b.ruin && b.upgrading === undefined)) { resume(v); return; }
  if (b.waiting) { resume(v); return; }
  // a house that later neighbours have boxed in is still worked on, from as near as can be got
  if (!walk(g, v, around(b), dt) && !(working(b) && v.wait > 0 && !v.path.length && dist(v, mid(b)) < 10)) return;
  v.pose = 'hammer'; v.poseTime += dt;
  if (working(b)) { raiseWork(g, b, dt); return; }
  b.built = Math.min(1, b.built + dt / (BUILDINGS[b.type].work * (b.ruin ? 0.5 : 1)));
  b.hp = Math.max(b.hp, b.maxHp * b.built);
  if (b.built >= 1) finishSite(g, b);
}

function ringWork(g: G, v: V, dt: number): void {
  const r = g.ring;
  if (!r || r.waiting || (r.built >= 1 && r.hp >= r.maxHp)) { resume(v); return; }
  const s = ringSpot(g, v);
  if (!walk(g, v, tileRect(s.x, s.y, 1), dt)) return;
  v.pose = 'hammer'; v.poseTime += dt;
  if (r.built < 1) {
    r.built = Math.min(1, r.built + dt / RING_DEF.work);
    for (const p of r.pieces) p.hp = p.maxHp * r.built;
  } else {
    let left: number = RING_DEF.mend * dt;
    for (const p of r.pieces) {
      const add = Math.min(left, p.maxHp - p.hp);
      if (add <= 0) continue;
      if (p.hp <= 0) reshape(g);
      p.hp += add; left -= add;
    }
  }
  r.hp = r.pieces.reduce((a, p) => a + p.hp, 0);
  if (r.built >= 1 && r.hp >= r.maxHp - 1e-6) {
    r.hp = r.maxHp;
    for (const p of r.pieces) p.hp = p.maxHp;
    reshape(g);
    const gate = { x: (RING.x0 + RING.x1) / 2, y: RING.y0 };
    note(g, 'The stockade is closed.', 'good', gate);
    fx(g, { t: 'done', ...gate, type: 'stockade' });
    for (const q of g.villagers) if (q.job.do === 'ring') resume(q);
  }
}

function mend(g: G, v: V, at: number, dt: number): void {
  const b = g.buildings.find((q) => q.id === at);
  if (!b || b.ruin || b.built < 1 || (b.hp >= b.maxHp && b.fire <= 0)) { resume(v); return; }
  if (!walk(g, v, around(b), dt)) return;
  v.pose = 'hammer'; v.poseTime += dt;
  b.fire = Math.max(0, b.fire - dt * 0.2);
  b.hp = Math.min(b.maxHp, b.hp + 7 * dt);
}

export function shelterFor(g: G, v: V): Building {
  const roofs = g.buildings.filter((b) => (b.type === 'centre' || b.type === 'garrison' || b.type === 'meetinghouse') && working(b));
  return roofs.sort((a, b) => dist(v, mid(a)) - dist(v, mid(b)))[0] ?? centreOf(g);
}

/** step out of the door to the nearest open ground */
export function comeOut(g: G, v: V): void {
  const at = openTile(g, Math.floor(v.x), Math.floor(v.y));
  v.x = at.x; v.y = at.y;
  resume(v);
}

export function stepVillagers(g: G, dt: number): void {
  const danger = threats(g);
  for (const b of g.buildings) b.inside = 0;
  // a town never empties for good: with hardly anyone left, families come in from the country
  if (g.villagers.length < 3 && g.x.tick % 200 === 0 && !centreOf(g).queue.length) {
    const c = centreOf(g);
    g.villagers.push(newVillager(g, openTile(g, c.x + 1, c.y + c.size)));
    note(g, 'A family comes in from the country to help.', 'good', mid(c));
  }
  for (let n = 0; n < g.villagers.length; n++) {
    const v = g.villagers[n];
    let close = 99;
    for (const c of danger) close = Math.min(close, dist(v, c));
    if (close < 3.5 && v.pose !== 'inside' && v.job.do !== 'shelter') {
      divert(v, { do: 'shelter', at: shelterFor(g, v).id });
      v.fled = true;
    }
    if (close < 1.8 && v.pose !== 'inside') {
      v.hp -= 2 * dt;
      if (v.hp <= 0) { g.villagers.splice(n--, 1); g.stats.fallen++; note(g, 'A villager is lost to the raiders.', 'bad', v); continue; }
    } else if (v.hp < v.maxHp) v.hp = Math.min(v.maxHp, v.hp + dt * 0.3);
    const job = v.job;
    switch (job.do) {
      case 'idle': {
        v.pose = 'stand';
        v.idle += dt;
        if (v.idle >= (v.moved ? IDLE_MOVED : IDLE_AUTO)) {
          const next = scarcest(g, v);
          if (next) setJob(v, next); else v.idle = 0;
        }
        break;
      }
      case 'go': {
        // called to a scene on the shore: stand with the others, then back to work
        if (v.stay > 0) {
          if (walk(g, v, tileRect(Math.floor(job.to.x), Math.floor(job.to.y)), dt) || (v.wait > 0 && !v.path.length)) {
            v.pose = 'stand'; v.fx = 0; v.fy = 1;
            v.stay -= dt;
            if (v.stay <= 0) resume(v);
          }
        } else if (walk(g, v, tileRect(Math.floor(job.to.x), Math.floor(job.to.y)), dt) || (v.wait > 0 && !v.path.length)) {
          setJob(v, { do: 'idle' });
          v.moved = true; v.pose = 'stand';
        }
        break;
      }
      case 'gather': gather(g, v, job, dt); break;
      case 'build': build(g, v, job.at, dt); break;
      case 'ring': ringWork(g, v, dt); break;
      case 'mend': mend(g, v, job.at, dt); break;
      case 'shelter': {
        let b = g.buildings.find((q) => q.id === job.at);
        if (!b || !working(b)) { b = shelterFor(g, v); job.at = b.id; }
        if (v.fled && !g.bell && close > 8) { if (v.pose === 'inside') comeOut(g, v); else resume(v); break; }
        if (v.pose === 'inside') b.inside++;
        else if (walk(g, v, around(b), dt)) {
          v.pose = 'inside';
          const m = mid(b); v.x = m.x; v.y = m.y;
          b.inside++;
        }
        break;
      }
    }
  }
}
