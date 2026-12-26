/** The one map, as data with named anchors. Terrain is the same in every game; only trees and game scatter by seed. */
import { MAP } from '../types';
import type { Age, NationId, P, Place, PlaceId, Res, Terrain } from '../types';
import { hash01 } from './rng';
import { BERRY_LEFT, DEER_LEFT, TREE_LEFT } from './balance';
import { ABOUT } from './words';

/** the middle of the town house */
export const HOME: P = { x: 112, y: 92 };
/** the tile rectangle the palisade runs round, and its gates */
export const RING = { x0: 103, x1: 119, y0: 84, y1: 101 };
export const GATES: { x: number; y: number }[] = [
  { x: 103, y: 91 }, { x: 103, y: 92 },
  { x: 111, y: 84 }, { x: 112, y: 84 },
  { x: 111, y: 101 }, { x: 112, y: 101 },
];
/** always open ground south of the town house: what townsfolk can walk to is counted from here */
export const HEART: P = { x: 112, y: 95 };

export const NAMED = {
  town: { x: 110, y: 90 },
  /** the old clapboard houses, along the way down to the shore */
  houses: [{ x: 115, y: 87 }, { x: 116, y: 91 }, { x: 116, y: 96 }, { x: 112, y: 97 }, { x: 107, y: 96 }],
  green: { x: 112.5, y: 97.5 },
  villagers: [{ x: 108.5, y: 89.5 }, { x: 108.5, y: 93.5 }, { x: 107.5, y: 91.5 }, { x: 115.5, y: 94.5 }, { x: 109.5, y: 95.5 }, { x: 114.5, y: 89.5 }, { x: 106.5, y: 89.5 }, { x: 106.5, y: 94.5 }, { x: 114.5, y: 94.5 }, { x: 110.5, y: 88.5 }],
};

/** also known from the start: the harbour with Castle Island, Charlestown and the Dorchester hills */
export const SEEN = [{ x: 134, y: 92, r: 14 }, { x: 134, y: 101, r: 7 }, { x: 112, y: 72, r: 9 }, { x: 120, y: 107, r: 9 }];

/** where trouble on land starts from; never the same one twice running */
export const APPROACHES: { name: string; at: P }[] = [
  { name: 'north bridge', at: { x: 112, y: 68 } },
  { name: 'west road', at: { x: 87, y: 94 } },
  { name: 'south woods', at: { x: 106, y: 116 } },
  { name: 'north-west', at: { x: 93, y: 72 } },
];

/** polylines as [x, y] */
type Line = [number, number][];
export const RIVERS: { name: string; r: number; line: Line }[] = [
  { name: 'charles', r: 1.2, line: [[70, 70], [80, 76], [90, 82], [102, 81], [112, 80], [126, 81]] },
  { name: 'connecticut', r: 1.3, line: [[60, 0], [64, 25], [61, 55], [59, 80], [59, 96], [63, 120], [61, 140], [64, 160]] },
  { name: 'hudson', r: 1.4, line: [[18, 0], [20, 25], [21, 45], [20, 70], [23, 90], [26, 120], [24, 160]] },
];
/** shallow places kept open beside the road crossings */
export const FORDS: P[] = [{ x: 76, y: 73 }, { x: 100, y: 81 }, { x: 62, y: 30 }, { x: 59, y: 74 }, { x: 62, y: 130 }, { x: 20, y: 30 }, { x: 20, y: 72 }, { x: 22, y: 110 }, { x: 25, y: 135 }];
export const ROADS: { name: string; bridged: boolean; line: Line }[] = [
  { name: 'post road', bridged: true, line: [[112, 92], [103, 92], [96, 93], [80, 95], [62, 96], [50, 90], [44, 86], [36, 80], [24, 70]] },
  { name: 'charlestown road', bridged: true, line: [[112, 90], [112, 74]] },
  { name: 'dorchester road', bridged: true, line: [[112, 94], [112, 103], [120, 106]] },
  { name: 'lake trail', bridged: false, line: [[24, 70], [30, 62], [30, 50], [29, 42], [31, 30], [28, 18]] },
  { name: 'north trail', bridged: false, line: [[62, 96], [66, 80], [68, 60], [67, 40]] },
  { name: 'massachusett path', bridged: false, line: [[103, 92], [92, 108]] },
  { name: 'nipmuc path', bridged: false, line: [[80, 95], [78, 84]] },
  { name: 'mohican path', bridged: false, line: [[44, 86], [36, 88]] },
  { name: 'mohawk path', bridged: false, line: [[24, 70], [14, 52]] },
  { name: 'oneida path', bridged: false, line: [[24, 70], [10, 76]] },
];
/** the bar to Castle Island, crossed at low water */
const BAR: Line = [[122, 104], [134, 100]];

/** the east and south shore: [y, x] points */
const COAST: [number, number][] = [[0, 142], [40, 136], [60, 128], [70, 121], [78, 119], [86, 124], [92, 126], [100, 122], [106, 129], [112, 122], [130, 108], [145, 92], [160, 76]];
const ISLANDS = [{ x: 134, y: 100, r: 3.6 }, { x: 140, y: 86, r: 2.4 }, { x: 144, y: 114, r: 3 }, { x: 134, y: 120, r: 2.4 }];
const LAKE = { x: 37, y: 13, rx: 4, ry: 10 };
const HILLS = [
  { x: 112, y: 73, r: 5 }, { x: 120, y: 106, r: 4.6 }, { x: 46, y: 52, r: 7 }, { x: 74, y: 40, r: 6 }, { x: 42, y: 118, r: 8 },
  { x: 9, y: 32, r: 6 }, { x: 82, y: 138, r: 6 }, { x: 96, y: 60, r: 5 }, { x: 30, y: 38, r: 3.5 },
];
const MARSH = [{ x: 118, y: 116, r: 4 }, { x: 106, y: 129, r: 5 }, { x: 118, y: 66, r: 4 }, { x: 96, y: 86, r: 3 }, { x: 40, y: 27, r: 4 }];

interface PlaceDef { id: PlaceId; name: string; kind: Place['kind']; x: number; y: number; clear: number; hp: number; men: number; prize: string }
export const PLACE_DEFS: PlaceDef[] = [
  { id: 'charlestown', name: 'Charlestown', kind: 'hill', x: 112, y: 73, clear: 7, hp: 400, men: 30, prize: 'The hill over the river' },
  { id: 'dorchester', name: 'Dorchester Heights', kind: 'hill', x: 120, y: 106, clear: 6, hp: 0, men: 0, prize: 'It commands the harbour' },
  { id: 'castle', name: 'Castle Island', kind: 'fort', x: 134, y: 100, clear: 4, hp: 800, men: 40, prize: 'Guns and powder' },
  { id: 'lexington', name: 'Lexington', kind: 'town', x: 94, y: 93, clear: 6, hp: 0, men: 0, prize: 'The road west' },
  { id: 'springfield', name: 'Springfield', kind: 'town', x: 64, y: 98, clear: 7, hp: 0, men: 0, prize: 'Trade' },
  { id: 'albany', name: 'Albany', kind: 'town', x: 26, y: 70, clear: 7, hp: 0, men: 0, prize: 'The fur trade' },
  { id: 'ticonderoga', name: 'Ticonderoga', kind: 'fort', x: 28, y: 18, clear: 6, hp: 900, men: 30, prize: 'Cannon' },
  { id: 'frenchpost', name: 'Old post', kind: 'fort', x: 67, y: 40, clear: 6, hp: 500, men: 20, prize: 'A safe road north' },
  { id: 'saratoga', name: 'Saratoga', kind: 'camp', x: 28, y: 42, clear: 6, hp: 0, men: 0, prize: 'The way down the Hudson' },
  { id: 'massachusett', name: 'Massachusett town', kind: 'nation', x: 92, y: 108, clear: 7, hp: 0, men: 0, prize: 'Trade and friendship' },
  { id: 'nipmuc', name: 'Nipmuc town', kind: 'nation', x: 78, y: 84, clear: 7, hp: 0, men: 0, prize: 'Trade and friendship' },
  { id: 'mohican', name: 'Mohican town', kind: 'nation', x: 36, y: 88, clear: 7, hp: 0, men: 0, prize: 'Trade and friendship' },
  { id: 'mohawk', name: 'Mohawk town', kind: 'nation', x: 14, y: 52, clear: 7, hp: 0, men: 0, prize: 'Trade and friendship' },
  { id: 'oneida', name: 'Oneida town', kind: 'nation', x: 10, y: 76, clear: 7, hp: 0, men: 0, prize: 'Friendship, and allies in the war' },
  { id: 'banks', name: 'The fishing banks', kind: 'sea', x: 152, y: 62, clear: 0, hp: 0, men: 0, prize: 'Cod' },
  { id: 'indies', name: 'To the West Indies', kind: 'sea', x: 150, y: 152, clear: 0, hp: 0, men: 0, prize: 'Carrying voyages' },
];
export const NATIONS: { id: NationId; name: string }[] = [
  { id: 'massachusett', name: 'Massachusett' }, { id: 'nipmuc', name: 'Nipmuc' }, { id: 'mohican', name: 'Mohican' }, { id: 'mohawk', name: 'Mohawk' },
  { id: 'oneida', name: 'Oneida' },
];

/** who holds a place when a game begins in, or passes into, an age */
export function holderIn(id: PlaceId, kind: Place['kind'], age: Age): Place['holder'] {
  if (kind === 'nation') return 'nation';
  if (id === 'frenchpost') return age === 2 ? 'french' : 'none';
  if (id === 'ticonderoga') return age === 2 ? 'french' : age >= 3 ? 'british' : 'none';
  if (id === 'castle') return age >= 3 ? 'british' : age === 2 ? 'town' : 'none';
  if (id === 'charlestown') return age === 4 ? 'british' : 'town';
  return 'none';
}

export function makePlaces(age: Age): Place[] {
  return PLACE_DEFS.map((d) => ({
    id: d.id, name: d.name, kind: d.kind, x: d.x, y: d.y, about: ABOUT[d.id], known: false, holder: holderIn(d.id, d.kind, age),
    hp: d.hp, maxHp: d.hp, men: d.men, maxMen: d.men, reload: 0, prize: d.prize, taken: false,
  }));
}

function lineDist(line: Line, x: number, y: number): number {
  let best = 1e9;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
}

function coastX(y: number): number {
  let i = 1;
  while (i < COAST.length - 1 && COAST[i][0] < y) i++;
  const [y0, x0] = COAST[i - 1], [y1, x1] = COAST[i];
  return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0) + Math.sin(y * 0.9) * 0.6 + Math.sin(y * 0.31) * 0.8;
}

/** smooth noise in 0..1 on a lattice of the given spacing */
function noise(x: number, y: number, size: number, salt: number): number {
  const gx = Math.floor(x / size), gy = Math.floor(y / size);
  const at = (i: number, j: number) => hash01(salt, i * 977 + j);
  const s = (t: number) => t * t * (3 - 2 * t);
  const fx = s(x / size - gx), fy = s(y / size - gy);
  const top = at(gx, gy) * (1 - fx) + at(gx + 1, gy) * fx;
  const low = at(gx, gy + 1) * (1 - fx) + at(gx + 1, gy + 1) * fx;
  return top * (1 - fy) + low * fy;
}

const inCircle = (list: { x: number; y: number; r: number }[], x: number, y: number) =>
  list.some((c) => Math.hypot(x - c.x, y - c.y) < c.r * (0.85 + 0.3 * noise(x, y, 4, 91)));

/** woods kept near home for the first timber */
const WOODLOTS = [{ x: 98, y: 101, r: 4.5 }, { x: 96, y: 88, r: 3 }, { x: 104, y: 109, r: 4 }, { x: 101, y: 74, r: 4 }];

function terrainAt(tx: number, ty: number): Terrain {
  const x = tx + 0.5, y = ty + 0.5;
  const sea = x - coastX(y);
  let island = 99;
  for (const i of ISLANDS) island = Math.min(island, Math.hypot(x - i.x, y - i.y) - i.r);
  const road = ROADS.find((r) => lineDist(r.line, x, y) < 0.9);
  const lake = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2 < 1;
  const river = RIVERS.find((r) => lineDist(r.line, x, y) < r.r);
  if (island > 0 && (sea > 0 || river || lake)) {
    if (lineDist(BAR, x, y) < 1.3) return 'ford';
    if (river && sea <= 0) {
      if (road) return road.bridged ? 'bridge' : 'ford';
      if (FORDS.some((f) => Math.hypot(x - f.x, y - f.y) < 2)) return 'ford';
      return 'stream';
    }
    return 'water';
  }
  if (road) return 'dirt';
  if (Math.hypot(x - HOME.x, y - HOME.y) < 4.2) return 'dirt';
  if (sea > -1.8 || (island > -1.2 && island <= 0)) return 'shore';
  if (inCircle(MARSH, x, y)) return 'marsh';
  if (inCircle(HILLS, x, y)) return 'hill';
  if (inCircle(WOODLOTS, x, y)) return 'forest';
  // home meadows, clearings at every place and a verge along the roads stay open
  if (Math.hypot(x - HOME.x, y - HOME.y) < 18) return 'grass';
  if (PLACE_DEFS.some((p) => p.clear && Math.hypot(x - p.x, y - p.y) < p.clear)) return 'grass';
  if (ROADS.some((r) => lineDist(r.line, x, y) < 2.2)) return 'grass';
  const wood = noise(x, y, 11, 7) * 0.7 + noise(x, y, 5, 8) * 0.3;
  return wood > 0.47 ? 'forest' : 'grass';
}

let ground: Terrain[] | null = null;
export function makeTerrain(): Terrain[] {
  if (!ground) {
    ground = [];
    for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) ground.push(terrainAt(x, y));
  }
  return ground.slice();
}

const BERRIES: P[] = [
  { x: 106, y: 87 }, { x: 106, y: 89 }, { x: 105, y: 87 }, { x: 107, y: 99 }, { x: 105, y: 98 }, { x: 101, y: 95 }, { x: 101, y: 97 },
  { x: 94, y: 104 }, { x: 95, y: 106 }, { x: 80, y: 87 }, { x: 66, y: 101 }, { x: 29, y: 73 }, { x: 40, y: 90 }, { x: 112, y: 65 },
];
/** fishing grounds; each is moved to the nearest water */
const FISH: P[] = [
  { x: 128, y: 90 }, { x: 128, y: 95 }, { x: 123, y: 83 }, { x: 131, y: 108 }, { x: 123, y: 114 }, { x: 122, y: 72 },
  { x: 126, y: 58 }, { x: 115, y: 126 }, { x: 36, y: 12 }, { x: 38, y: 18 },
];

/** every static thing has the id 1 + its tile, so a save names only what has changed */
export function makeRes(terrain: Terrain[], seed: number): Res[] {
  const out: Res[] = [];
  const used = new Set<number>();
  const put = (kind: Res['kind'], x: number, y: number, left: number) => {
    const i = y * MAP + x;
    if (used.has(i)) return;
    used.add(i);
    out.push({ id: 1 + i, kind, x, y, left, full: left });
  };
  for (const p of BERRIES) if (terrain[p.y * MAP + p.x] !== 'water') put('berries', p.x, p.y, BERRY_LEFT);
  for (const p of FISH) {
    let best: P | null = null, bd = 1e9;
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        const t = terrain[(p.y + dy) * MAP + p.x + dx], d = dx * dx + dy * dy;
        if (t === 'water' && d < bd) { bd = d; best = { x: p.x + dx, y: p.y + dy }; }
      }
    }
    if (best) put('fish', best.x, best.y, 999);
  }
  // one herd at most in each square of 9, where there is wood
  for (let by = 0; by < MAP - 9; by += 9) {
    for (let bx = 0; bx < MAP - 9; bx += 9) {
      for (let k = 0; k < 6; k++) {
        const x = bx + Math.floor(hash01(seed, by * MAP + bx + k * 31) * 9), y = by + Math.floor(hash01(seed, by * MAP + bx + k * 57 + 3) * 9);
        if (terrain[y * MAP + x] === 'forest') { put('deer', x, y, DEER_LEFT); break; }
      }
    }
  }
  for (const p of [{ x: 97, y: 100 }, { x: 103, y: 110 }, { x: 101, y: 73 }]) put('deer', p.x, p.y, DEER_LEFT);
  for (let y = 0; y < MAP; y++) {
    for (let x = 0; x < MAP; x++) {
      if (terrain[y * MAP + x] !== 'forest' || hash01(seed, y * MAP + x) > 0.55) continue;
      const k = hash01(seed, y * MAP + x + 70001);
      put(k < 0.55 ? 'pine' : k < 0.82 ? 'spruce' : 'maple', x, y, TREE_LEFT);
    }
  }
  return out;
}

export const isTree = (r: Res) => r.kind === 'pine' || r.kind === 'spruce' || r.kind === 'maple';
export const onRing = (x: number, y: number) =>
  x >= RING.x0 && x <= RING.x1 && y >= RING.y0 && y <= RING.y1 && (x === RING.x0 || x === RING.x1 || y === RING.y0 || y === RING.y1);
export const isGate = (x: number, y: number) => GATES.some((g) => g.x === x && g.y === y);
export const insideRing = (p: P) => p.x > RING.x0 && p.x < RING.x1 + 1 && p.y > RING.y0 && p.y < RING.y1 + 1;
