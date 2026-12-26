/** Placing, paying for, starting and finishing buildings; sending people to work on them. */
import type { Building, BuildingType, Can, Game, Job, P, Store, Stores } from '../types';
import { BUILDINGS, RING_DEF } from './balance';
import { reachable, reshape, seals } from './path';
import { removeRes, resIn } from './res';
import { siting } from './city';
import { ringPieces } from './ring';
import { HOME, isTree, onRing } from './world';
import { afford, asG, count, dist, fx, idx, inMap, mid, newId, note, pay, working, type G, type V } from './state';
import { divert, resume, setJob, slotsFor, source, taken } from './villagers';

const NO = (why: string): Can => ({ ok: false, why });
const OK: Can = { ok: true, why: '' };

const WHEN = ['', 'Comes with the settlement, 1630.', 'Comes with the town, 1690.', 'Comes with the city, 1765.', 'Comes with the war, 1775.'];

export function canBuild(game: Game, type: BuildingType): Can {
  const g = asG(game);
  const def = BUILDINGS[type];
  if (type === 'centre') return NO('The town has its town house.');
  if (type === 'breastwork') return NO('A company digs it.');
  if (def.age > g.age) return NO(WHEN[def.age]);
  const have = type === 'stockade' ? (g.ring ? 1 : 0) : count(g, type);
  if (def.max !== undefined && have >= def.max) return NO(def.max === 1 ? 'Already built.' : `No more than ${def.max}.`);
  return OK;
}

function taking(g: G, x: number, y: number): boolean {
  return g.buildings.some((b) => x >= b.x && x < b.x + b.size && y >= b.y && y < b.y + b.size);
}

export function fits(game: Game, type: BuildingType, x: number, y: number): Can {
  const g = asG(game);
  const can = ground(g, type, x, y);
  if (!can.ok || type === 'stockade') return can;
  return closes(g, type, x, y) ? NO('That would close the way.') : can;
}
const open = (type: BuildingType) => type === 'field' || type === 'wharf' || type === 'longwharf';
const closes = (g: G, type: BuildingType, x: number, y: number) => !open(type) && seals(g, x, y, BUILDINGS[type].size);

function ground(g: G, type: BuildingType, x: number, y: number, grown?: Set<number>): Can {
  if (type === 'stockade') return OK;
  const def = BUILDINGS[type];
  if (!Number.isInteger(x) || !Number.isInteger(y)) return NO('Not there.');
  let water = false;
  for (let ty = y; ty < y + def.size; ty++) {
    for (let tx = x; tx < x + def.size; tx++) {
      if (!inMap(tx, ty)) return NO('Beyond the edge of the land.');
      const t = g.terrain[idx(tx, ty)];
      if (t === 'water' || t === 'stream' || t === 'bridge' || t === 'ford') return NO('Not on water.');
      if (t === 'marsh') return NO('The ground is too soft.');
      // the trodden square by the town house is dirt too, but no road
      if (t === 'dirt' && Math.hypot(tx + 0.5 - HOME.x, ty + 0.5 - HOME.y) >= 4.2) return NO('Keep the road clear.');
      if (onRing(tx, ty)) return NO('Keep the line of the stockade clear.');
      if (taking(g, tx, ty)) return NO('Something stands there.');
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (inMap(tx + dx, ty + dy) && g.terrain[idx(tx + dx, ty + dy)] === 'water') water = true;
      }
    }
  }
  let blocked = false;
  if (!grown) blocked = resIn(g, x, y, x + def.size - 1, y + def.size - 1).some((r) => r.x >= x && r.x < x + def.size && r.y >= y && r.y < y + def.size);
  else for (let ty = y; ty < y + def.size; ty++) for (let tx = x; tx < x + def.size; tx++) if (grown.has(idx(tx, ty))) blocked = true;
  if (blocked) return NO('Trees or bushes are in the way.');
  if (def.shore && !water) return NO('It must stand on the shore.');
  return OK;
}

const ANCHOR: Partial<Record<BuildingType, P>> = {
  house: { x: 116, y: 88 }, field: { x: 108, y: 107 }, mill: { x: 101, y: 100 }, wharf: { x: 123, y: 93 }, shipyard: { x: 122, y: 100 },
  battery: { x: 123, y: 87 }, garrison: { x: 107, y: 88 }, tower: { x: 108, y: 86 }, smithy: { x: 116, y: 96 }, post: { x: 106, y: 95 },
  liberty: { x: 108, y: 99 }, well: { x: 113, y: 89 }, meetinghouse: { x: 115, y: 89 }, tavern: { x: 120, y: 92 }, warehouse: { x: 120, y: 89 },
  ropewalk: { x: 118, y: 101 }, printshop: { x: 111, y: 97 }, market: { x: 116, y: 93 }, longwharf: { x: 124, y: 96 }, lighthouse: { x: 127, y: 107 }, powdermill: { x: 101, y: 87 },
};
/** how far from its anchor a place is looked for */
const REACH = 24;
const OFFSETS: P[] = [];
for (let y = -REACH; y <= REACH; y++) for (let x = -REACH; x <= REACH; x++) if (x * x + y * y <= REACH * REACH) OFFSETS.push({ x, y });
OFFSETS.sort((a, b) => a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y));

/** the goal line asks on every frame, so answers are kept until the ground changes */
const kept = new WeakMap<G, Map<string, P | null>>();

export function suggest(game: Game, type: BuildingType): P | null {
  const g = asG(game);
  if (type === 'stockade') return { ...HOME };
  const key = `${type}:${g.x.grid}:${g.res.length}:${g.buildings.length}`;
  let memo = kept.get(g);
  if (!memo) kept.set(g, (memo = new Map()));
  if (!memo.has(key)) {
    if (memo.size > 64) memo.clear();
    memo.set(key, search(g, type));
  }
  const at = memo.get(key)!;
  return at ? { ...at } : null;
}

function search(g: G, type: BuildingType): P | null {
  const size = BUILDINGS[type].size;
  // a second garrison post watches the south
  const want = type === 'garrison' && count(g, 'garrison') ? { x: 116, y: 98 } : ANCHOR[type] ?? HOME;
  const grown = new Set(resIn(g, want.x - REACH - 4, want.y - REACH - 4, want.x + REACH + 4, want.y + REACH + 4).map((r) => idx(r.x, r.y)));
  let best: P | null = null, bs = 1e9;
  // offsets come nearest first, so once the distance alone passes the best score nothing farther can beat it
  for (const o of OFFSETS) {
    if (Math.hypot(o.x, o.y) - 1 >= bs) break;
    const x = Math.round(want.x - size / 2) + o.x, y = Math.round(want.y - size / 2) + o.y;
    let score = dist({ x: x + size / 2, y: y + size / 2 }, want);
    if (score >= bs || !ground(g, type, x, y, grown).ok) continue;
    // a clear tile all round keeps lanes open, and someone must be able to walk up to it
    let crowd = false;
    for (let ty = y - 1; ty <= y + size && !crowd; ty++) for (let tx = x - 1; tx <= x + size; tx++) if (taking(g, tx, ty)) { crowd = true; break; }
    if (crowd) score += 6;
    if (type === 'mill') {
      const c = { x: x + size / 2, y: y + size / 2 };
      const trees = resIn(g, c.x - 4, c.y - 4, c.x + 4, c.y + 4).filter((r) => isTree(r) && dist(c, { x: r.x + 0.5, y: r.y + 0.5 }) < 4).length;
      score += trees >= 4 ? 0 : 20 - trees;
    }
    // where it suits, if there is such a spot not much farther off
    if (score < bs && siting(g, type, x, y)?.good === false) score += 5;
    if (score < bs && reachable(g, { x0: x - 1, y0: y - 1, x1: x + size, y1: y + size }) && !closes(g, type, x, y)) { bs = score; best = { x, y }; }
  }
  return best;
}

const busyBuilding = (v: V) => v.job.do === 'build' || v.job.do === 'ring' || v.job.do === 'mend' || v.job.do === 'shelter' || v.job.do === 'go' || v.fled;

/** the n best hands: idle ones first, then the nearest */
export function sendHands(g: G, at: P, n: number, job: V['job']): number {
  const pool = g.villagers.filter((v) => !busyBuilding(v));
  pool.sort((a, b) => (a.job.do === 'idle' ? 0 : 100) + dist(a, at) - ((b.job.do === 'idle' ? 0 : 100) + dist(b, at)));
  const chosen = pool.slice(0, n);
  for (const v of chosen) divert(v, { ...job });
  return chosen.length;
}

function begin(g: G, id: number | 'ring'): void {
  if (id === 'ring') {
    const r = g.ring!;
    r.waiting = false;
    // whatever grows on the line comes down at once
    for (const q of g.res.filter((r) => onRing(r.x, r.y))) removeRes(g, q);
    reshape(g);
    sendHands(g, HOME, RING_DEF.builders, { do: 'ring' });
    g.rev++;
    return;
  }
  const b = g.buildings.find((q) => q.id === id)!;
  b.waiting = false;
  sendHands(g, mid(b), 2, { do: 'build', at: b.id });
  g.rev++;
}

export function build(game: Game, type: BuildingType, x?: number, y?: number): 'started' | 'waiting' | false {
  const g = asG(game);
  if (g.phase !== 'play' || !canBuild(g, type).ok) return false;
  const def = BUILDINGS[type];
  let id: number | 'ring' = 'ring';
  if (type === 'stockade') {
    const pieces = ringPieces();
    g.ring = { pieces, built: 0, waiting: true, hp: 0, maxHp: pieces.reduce((a, p) => a + p.maxHp, 0) };
  } else {
    const at = x !== undefined && y !== undefined ? { x, y } : suggest(g, type);
    if (!at || !fits(g, type, at.x, at.y).ok) return false;
    const b: Building = { id: newId(g), type, x: at.x, y: at.y, size: def.size, hp: def.hp * 0.1, maxHp: def.hp, built: 0, waiting: true, fire: 0, ruin: false, queue: [], inside: 0, reload: 0 };
    g.buildings.push(b);
    id = b.id;
    reshape(g);
  }
  // earlier sites keep first claim on the stores
  g.x.queue.push(id);
  startWaiting(g);
  return g.x.queue.includes(id) ? 'waiting' : 'started';
}

/** in the order staked; one that cannot pay holds back what it needs from those behind */
export function startWaiting(g: G): void {
  const held: Stores = { food: 0, timber: 0, coin: 0, powder: 0 };
  for (let i = 0; i < g.x.queue.length; i++) {
    const id = g.x.queue[i];
    const type = id === 'ring' ? 'stockade' : g.buildings.find((b) => b.id === id)?.type;
    if (!type) { g.x.queue.splice(i--, 1); continue; }
    const cost = BUILDINGS[type].cost;
    const can = (Object.keys(cost) as (keyof Stores)[]).every((s) => g.stores[s] - held[s] >= cost[s]!);
    if (can && afford(g, cost)) {
      pay(g, cost);
      g.x.queue.splice(i--, 1);
      begin(g, id);
    } else {
      for (const s of Object.keys(cost) as (keyof Stores)[]) held[s] += cost[s]!;
    }
  }
}

export function cancel(game: Game, id: number | 'ring'): void {
  const g = asG(game);
  const queued = g.x.queue.indexOf(id);
  if (id === 'ring') {
    if (!g.ring || g.ring.built >= 1) return;
    if (queued < 0) pay(g, BUILDINGS.stockade.cost, -1);
    g.ring = null;
    for (const v of g.villagers) if (v.job.do === 'ring') resume(v);
  } else {
    const b = g.buildings.find((q) => q.id === id);
    if (!b || b.built >= 1 || b.ruin || b.type === 'centre') return;
    if (queued < 0) pay(g, BUILDINGS[b.type].cost, -1);
    g.buildings.splice(g.buildings.indexOf(b), 1);
    for (const v of g.villagers) if (v.job.do === 'build' && v.job.at === id) resume(v);
  }
  if (queued >= 0) g.x.queue.splice(queued, 1);
  reshape(g);
}

export function finishSite(g: G, b: Building): void {
  const rebuilt = b.ruin;
  b.built = 1; b.ruin = false; b.fire = 0; b.hp = b.maxHp;
  // a new house is sound; only the ones the town began with are shabby
  if (b.type === 'house' && !b.old) b.level ??= 1;
  g.rev++;
  const m = mid(b);
  fx(g, { t: 'done', x: m.x, y: m.y, type: b.type });
  note(g, `${BUILDINGS[b.type].name} ${rebuilt ? 'rebuilt' : 'finished'}.`, 'good', m);
  // those who raised a place of work stay and work it
  const stays: Store | null = b.type === 'field' || b.type === 'wharf' ? 'food' : b.type === 'mill' ? 'timber' : BUILDINGS[b.type].jobs?.some((j) => j.store === 'coin') ? 'coin' : null;
  for (const v of g.villagers) {
    if (v.job.do !== 'build' || v.job.at !== b.id) continue;
    let next: Job | null = null;
    if (stays === 'timber') next = source(g, v, 'timber', b.id);
    else if (stays && taken(g, b.id, stays, v) < slotsFor(b, stays)) next = { do: 'gather', store: stays, at: b.id };
    if (next) { v.then = null; setJob(v, next); } else resume(v);
  }
}

/** once a second: every site, ruin and damaged roof gets hands */
export function upkeep(g: G, calm: boolean): void {
  if (g.ring && !g.ring.waiting && g.ring.hp < g.ring.maxHp - 1e-6 && (g.ring.built < 1 || calm)) {
    const want = g.ring.built < 1 ? RING_DEF.builders : 2;
    const have = g.villagers.filter((v) => v.job.do === 'ring').length;
    if (have < want) sendHands(g, HOME, want - have, { do: 'ring' });
  }
  for (const b of g.buildings) {
    if (b.waiting) continue;
    const site = !working(b) || b.upgrading !== undefined;
    if (site && (!b.ruin || calm) && !g.villagers.some((v) => v.job.do === 'build' && v.job.at === b.id)) {
      sendHands(g, mid(b), b.ruin ? 1 : 2, { do: 'build', at: b.id });
    } else if (!site && calm && b.hp < b.maxHp - 1 && !g.villagers.some((v) => v.job.do === 'mend' && v.job.at === b.id)) {
      sendHands(g, mid(b), 1, { do: 'mend', at: b.id });
    }
  }
}
