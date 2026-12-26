// A hand-made Game of the big world, for judging the picture: not the rules.
import { MAP, type Age, type Building, type BuildingType, type Company, type Game, type Place, type PlaceId, type Res, type Terrain, type TroopKind, type Villager, type VillagerPose } from '../../types';
import { hash, noise } from '../math';
import { SIZES } from '../sizes';

const WHERE: [PlaceId, Place['kind'], number, number, Place['holder']][] = [
  ['charlestown', 'camp', 112, 74, 'british'], ['dorchester', 'hill', 120, 106, 'town'], ['castle', 'fort', 134, 100, 'british'], ['lexington', 'town', 94, 76, 'town'],
  ['springfield', 'town', 62, 96, 'town'], ['albany', 'town', 24, 70, 'town'], ['ticonderoga', 'fort', 28, 18, 'british'], ['frenchpost', 'fort', 56, 64, 'french'], ['saratoga', 'camp', 26, 46, 'town'],
  ['massachusett', 'nation', 92, 108, 'nation'], ['nipmuc', 'nation', 78, 84, 'nation'], ['mohican', 'nation', 36, 88, 'nation'], ['mohawk', 'nation', 14, 52, 'nation'],
  ['banks', 'sea', 150, 70, 'none'], ['indies', 'sea', 150, 140, 'none'],
];
const HILLS: [number, number, number][] = [[112, 74, 6], [120, 106, 6], [52, 40, 9], [40, 120, 11], [78, 30, 8], [95, 50, 7], [20, 100, 8], [66, 132, 9]];

function shape(x: number, y: number): Terrain {
  const n = noise(x / 6, y / 6, 2) * 2.4 + noise(x / 23, y / 23, 4) * 5;
  const near = (px: number, py: number, r: number) => Math.hypot(x - px, y - py) + n * 0.7 < r;
  // the sea to the east and south east, with the harbour and its islands
  const coast = 124 - Math.max(0, y - 98) * 0.55 + Math.max(0, 70 - y) * 0.35 + n;
  const harbour = Math.hypot((x - 126) / 1.2, y - 95) + n < 12;
  const island = near(134, 100, 6) || near(142, 92, 3) || near(131, 114, 3);
  if ((x > coast || harbour) && !island) return 'water';
  if (x > coast - 2.2 || (harbour && !island) || (island && (x > coast || harbour) && !(near(134, 100, 4.6) || near(142, 92, 1.8) || near(131, 114, 1.8)))) return 'shore';
  const charles = 83.5 + Math.sin(x / 7) * 2.4 + noise(x / 13, 1, 5) * 2;
  if (x > 70 && Math.abs(y - charles) < 1.6 + Math.max(0, x - 104) * 0.12) return x === 108 || x === 109 ? 'bridge' : x === 84 || x === 85 ? 'ford' : 'stream';
  const conn = 66.5 + Math.sin(y / 9) * 2.6, hud = 27.5 + Math.sin(y / 11) * 2.2 - (y < 30 ? (30 - y) * 0.15 : 0);
  if (Math.abs(x - conn) < 1.5) return y === 95 || y === 96 ? 'ford' : 'stream';
  if (y > 12 && Math.abs(x - hud) < 1.9) return y === 69 || y === 70 ? 'ford' : 'stream';
  if (near(16, 9, 7)) return 'water';
  // the post road and the trail north
  if ((Math.abs(y - 94 - Math.sin(x / 9) * 2) < 0.8 && x > 24 && x < 108) || (Math.abs(x - 24 - Math.sin(y / 7) * 1.5) < 0.7 && y > 24 && y < 70)) return 'dirt';
  if (HILLS.some(([px, py, r]) => near(px, py, r))) return 'hill';
  if (near(116, 116, 7) || near(104, 66, 4) || near(30, 30, 5)) return 'marsh';
  const clearing = near(112, 92, 13) || WHERE.some(([, kind, px, py]) => kind !== 'sea' && near(px, py, 6.5));
  if (!clearing && noise(x / 9, y / 9, 6) + noise(x / 3, y / 3, 7) * 0.35 > -0.1) return 'forest';
  return 'grass';
}

export interface Look { age?: Age; fog?: boolean; war?: boolean; city?: number }

export function mock(o: Look = {}): Game {
  const age = o.age ?? 3;
  let next = 1;
  const terrain: Terrain[] = [];
  for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) terrain.push(shape(x, y));

  const buildings: Building[] = [];
  const b = (type: BuildingType, x: number, y: number, more: Partial<Building> = {}) => {
    buildings.push({ id: next++, type, x, y, size: SIZES[type], hp: 100, maxHp: 100, built: 1, waiting: false, fire: 0, ruin: false, queue: [], inside: 0, reload: 0, ...more });
  };
  const full = o.city ?? 2;
  b('centre', 108, 90);
  b('house', 104, 87); b('house', 113, 87); b('house', 104, 93); b('field', 100, 94); b('mill', 101, 89); b('wharf', 118, 93);
  if (full >= 2) {
    b('house', 108, 86); b('house', 113, 91); b('house', 116, 87); b('house', 104, 97); b('house', 108, 97); b('house', 112, 97); b('house', 100, 85); b('house', 116, 97);
    b('house', 96, 89); b('house', 110, 83); b('house', 114, 83);
    b('market', 100, 98); b('smithy', 105, 84); b('post', 101, 98); b('garrison', 96, 94); b('powdermill', 100, 80); b('liberty', 110, 95); b('tower', 118, 84);
    b('longwharf', 119, 98); b('shipyard', 116, 101); b('lighthouse', 137, 103); b('battery', 118, 89); b('field', 96, 99); b('breastwork', 118, 80);
    b('house', 108, 101, { built: 0.5 });
  }

  const res: Res[] = [];
  const taken = (x: number, y: number) => buildings.some((bb) => x >= bb.x - 1 && y >= bb.y - 1 && x <= bb.x + bb.size && y <= bb.y + bb.size);
  for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
    if (terrain[y * MAP + x] !== 'forest' || hash(x, y, 71) > 0.62 || taken(x, y)) continue;
    const h = hash(x, y, 72);
    res.push({ id: next++, kind: h < 0.05 ? 'maple' : h < 0.45 ? 'spruce' : 'pine', x, y, left: 60, full: 60 });
  }
  for (const [x, y] of [[99, 104], [86, 92], [44, 78], [70, 60]]) res.push({ id: next++, kind: 'deer', x: x!, y: y!, left: 100, full: 100 });
  for (const [x, y] of [[102, 92], [102, 93], [103, 104]]) res.push({ id: next++, kind: 'berries', x: x!, y: y!, left: 100, full: 100 });
  for (const [x, y] of [[125, 90], [122, 106], [127, 84]]) res.push({ id: next++, kind: 'fish', x: x!, y: y!, left: 200, full: 200 });

  const places: Place[] = WHERE.map(([id, kind, x, y, holder]) => ({
    id, name: id, kind, x, y, about: '', known: true, holder: o.war && id === 'castle' ? 'british' : holder,
    hp: id === 'castle' && o.war ? 40 : 100, maxHp: 100, men: kind === 'sea' || kind === 'hill' ? 0 : 24, maxMen: 30, reload: 0, prize: '', taken: false,
  }));

  const villagers: Villager[] = [];
  const v = (x: number, y: number, pose: VillagerPose, fx: number, fy: number, more: Partial<Villager> = {}) =>
    villagers.push({ id: next++, woman: villagers.length % 3 === 1, x, y, fx, fy, hp: 25, maxHp: 25, job: { do: 'idle' }, then: null, carry: 0, carryKind: null, pose, path: [], poseTime: 0, ...more });
  v(99.5, 91, 'chop', -1, 0); v(100.6, 96, 'pick', 1, 1); v(107, 95.6, 'walk', -0.3, 1); v(112.5, 89.8, 'carry', 1, 0, { carry: 10, carryKind: 'timber' });
  v(111, 99.6, 'hammer', 0, -1); v(98.6, 103.4, 'hunt', 0.4, 1); v(116.6, 92.5, 'carry', 1, -1, { carry: 8, carryKind: 'food', woman: true });

  const companies: Company[] = [];
  const c = (side: 'town' | 'foe', kind: TroopKind, x: number, y: number, fx: number, fy: number, more: Partial<Company> = {}) =>
    companies.push({ id: next++, side, kind, name: kind, x, y, fx, fy, men: 12, maxMen: 14, resolve: 80, loaded: 1, volley: 0, doing: 'hold', goal: null, target: null, prey: null, path: [], sinceShot: 99, ...more });
  c('town', age === 4 ? 'continentals' : 'militia', 107, 99.5, 0.2, 1);
  c('foe', 'regulars', 115, 95.5, -1, 0.2, { doing: 'march' });
  if (o.war) {
    c('town', 'minutemen', 116, 76, -1, -0.3, { doing: 'fight', sinceShot: 0.3 });
    c('foe', 'grenadiers', 110, 77, 1, 0, { doing: 'fight', sinceShot: 2, loaded: 0.4 });
    c('town', 'allies', 104, 104, 0, 1); c('town', 'rangers', 97, 86, -1, 0); c('town', 'gun', 119, 108, 0.5, -1, { men: 4, maxMen: 4 });
  }

  const ship = (kind: Game['ships'][number]['kind'], side: 'town' | 'foe', x: number, y: number, fx: number, fy: number) =>
    ({ id: next++, kind, side, x, y, fx, fy, hp: 100, maxHp: 100, sinceShot: 99, men: 0, to: null });
  const ships = [ship('brig', 'town', 126, 90, 0.4, -1), ship('fisher', 'town', 122, 103, 1, -0.4), ship('boat', 'town', 121.5, 88, -1, 1), ship('sloopofwar', 'foe', 133, 87, -1, 0.5), ship('frigate', 'foe', 138, 110, -0.6, -1)];
  const cart = (kind: 'wagon' | 'sledge' | 'rider', x: number, y: number, fx: number, fy: number) =>
    ({ id: next++, kind, side: 'town' as const, x, y, fx, fy, route: null, path: [], hp: 50, maxHp: 50, load: '' });

  const seen = new Uint8Array(MAP * MAP).fill(2);
  if (o.fog) for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
    const d = Math.hypot(x - 110, y - 93) + noise(x / 5, y / 5, 8) * 3;
    const road = Math.abs(y - 94) < 7 && x > 58 && x < 108;
    seen[y * MAP + x] = d < 17 ? 2 : d < 30 || road ? 1 : 0;
  }

  return {
    v: 1, seed: 5, rng: 1, time: 0, phase: 'play', age, advancing: null, stores: { food: 100, timber: 100, coin: 50, powder: 10 },
    terrain, seen, res, buildings, ring: null, villagers, companies, ships,
    carts: [cart('wagon', 98, 94.4, -1, 0), cart('sledge', 90, 94, 1, 0), cart('rider', 106, 101, 0, -1)],
    nations: [], places, routes: [], spy: { state: 'none', at: null, task: null, left: 0, total: 0, report: null }, home: { x: 110, y: 92 },
    next, bell: false, rally: 'auto', tech: [], study: null, event: null, eventsDone: {}, attack: null, met: 0, startAge: age, chapters: { open: {}, done: {} }, marks: [],
    notes: [], fx: [], rev: 0, stats: { felled: 0, burned: 0, raids: 0, fallen: 0, foes: 0 },
  };
}

/** Enough life to see animation: shots, gains, walking to and fro. */
export function live(g: Game, dt: number): void {
  g.time += dt;
  g.fx = [];
  const every = (s: number, phase = 0) => Math.floor((g.time + phase) / s) !== Math.floor((g.time - dt + phase) / s);
  const sway = (o: { x: number; y: number; fx: number; fy: number; id: number }, speed: number, span: number) => {
    const k = Math.sin(g.time * span + o.id) > 0 ? 1 : -1;
    o.x += o.fx * k * dt * speed; o.y += o.fy * k * dt * speed;
  };
  for (const c of g.companies) if (c.doing === 'fight') {
    c.sinceShot += dt; c.loaded = Math.min(1, c.sinceShot / 4);
    if (c.sinceShot > 5) { c.sinceShot = 0; g.fx.push({ t: 'shot', from: { x: c.x, y: c.y }, to: { x: c.x + c.fx * 4, y: c.y + c.fy * 4 }, side: c.side }); }
  }
  for (const c of g.companies) if (c.doing === 'march') sway(c, 0.4, 0.5);
  for (const v of g.villagers) if (v.pose === 'walk' || v.pose === 'carry') sway(v, 0.7, 0.7);
  for (const c of g.carts) sway(c, 0.8, 0.2);
  if (every(3)) g.fx.push({ t: 'gain', x: 110, y: 92, store: 'timber', n: 10 });
}
