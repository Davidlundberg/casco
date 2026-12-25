// The whole map: where the ground is high or wet, where nothing may grow, the palisade,
// the woods, and the far shore behind them.
import * as THREE from 'three';
import { COVER, PLOTS, POSTS, ROAD, SHORE_Z, STOCKADE, STREAM } from '../layout';
import { Builder, tube } from './geo';
import { TILES, rock, stump } from './models';
import { SURF, season } from './mat';
import { at, clamp, rng, smooth, lerp } from './noise';
import { makeField, type Blot, type Field, type Ground } from './terrain';
import type { Textures } from './textures';
import type { Plant, Species } from './trees';

export const BOUNDS = { x0: -44, x1: 44, z0: -66, z1: 42 };
export const LANES: [number, number][][] = (['wall', 'road', 'woods'] as const).map((l) => [
  ...COVER[l].map((p) => [p.x, p.z] as [number, number]),
  [POSTS[l].forward.x, POSTS[l].forward.z], [POSTS[l].rear.x, POSTS[l].rear.z],
]);

/** the bay: a gentle shore south of the village, turning north far out west so the sea runs to the sky */
export const shore = (x: number) => {
  const base = SHORE_Z + 1.2 + 1.3 * Math.sin(x * 0.13) + 0.7 * Math.sin(x * 0.37 + 1.3);
  return x > -23 ? base : Math.max(-34, base - (-23 - x) * 1.7 - Math.sin(x * 0.21) * 3);
};

export function distLine(x: number, z: number, line: [number, number][]) {
  let best = 1e9;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

export function groundPlan(): Ground {
  const paths = PLOTS.map((p) => {
    const fx = p.x + Math.sin(p.rot) * 2.6, fz = p.z + Math.cos(p.rot) * 2.6;
    let bx = ROAD[0][0], bz = ROAD[0][1], best = 1e9;
    for (let i = 0; i < ROAD.length - 1; i++) for (let t = 0; t <= 1; t += 0.1) {
      const x = lerp(ROAD[i][0], ROAD[i + 1][0], t), z = lerp(ROAD[i][1], ROAD[i + 1][1], t), d = Math.hypot(x - fx, z - fz);
      if (d < best) { best = d; bx = x; bz = z; }
    }
    return [[fx, fz], [lerp(fx, bx, 0.5) + (bz - fz) * 0.1, lerp(fz, bz, 0.5) - (bx - fx) * 0.1], [bx, bz]] as [number, number][];
  });
  return {
    bounds: BOUNDS, road: [...ROAD, [-0.3, 29]], path: [[-2.5, 24.2], [3, 24.8], [8.5, 24.4]], paths, stream: STREAM, shore,
    yards: [], soil: [], contact: [],
    solid: PLOTS.map((p) => ({ x: p.x, z: p.z - 0.6, w: 5.4, d: 4.0, rot: p.rot })),
  };
}

export function fieldOf(cfg: Ground, tex: Textures): Field {
  const base = makeField({ ...cfg, solid: [] }, tex.fields);
  const height = (x: number, z: number) => {
    let y = base.height(x, z);
    // level ground where people build and fight
    let flat = 0;
    for (const p of PLOTS) flat = Math.max(flat, 1 - smooth(4.2, 6.2, Math.hypot(x - p.x, z - p.z)));
    if (z < -8 && z > -54) for (const l of LANES) flat = Math.max(flat, (1 - smooth(2.5, 5, distLine(x, z, l))) * 0.8);
    if (y > -0.04) y *= 1 - flat;
    // the wharf yards stay dry: without this the bay laps up through them
    else for (const p of PLOTS) if (p.kind === 'shore' && shore(x) - z > 1.6) y += (0 - y) * (1 - smooth(4.2, 6.2, Math.hypot(x - p.x, z - p.z)));
    // wooded hills beyond the fields
    const out = Math.max(Math.abs(x + 1) - 27, -56 - z, 0);
    if (out > 0) {
      const land = smooth(1, 9, shore(x) - z);
      y += (smooth(0, 30, out) * 4.5 + smooth(30, 120, out) * 9) * (0.45 + at(tex.fields.n1, x / 71, z / 71) * 1.1) * land;
    }
    return y;
  };
  const masks: Field['masks'] = (x, z, y) => base.masks(x, z, y ?? height(x, z));
  return { height, masks };
}

// ---------------------------------------------------------------- palisade
const gap = (a: number, c: number, w: number) => Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))) < w;
/** how far the line's east side is drawn in at height z, to pass between the saw mill and the stream */
const millDent = (z: number) => STOCKADE.mill * Math.max(0, 1 - ((z - PLOTS.find((p) => p.kind === 'stream')!.z) / 7) ** 2);
/** 1 on the stockade line, less inside it, more outside: the one shape everything uses */
export const ringNorm = (x: number, z: number) => {
  const { cx, cz, rx, rz, n } = STOCKADE;
  const wide = x > cx ? rx - millDent(z) : rx;
  return (Math.abs((x - cx) / wide) ** n + Math.abs((z - cz) / rz) ** n) ** (1 / n);
};
/** the point of the line seen at compass angle a from its middle, or `k` times as far out */
export function ringPoint(a: number, k = 1): [number, number] {
  const { cx, cz, rx, rz, n } = STOCKADE, c = Math.cos(a), s = Math.sin(a);
  const d = k / (Math.abs(c / rx) ** n + Math.abs(s / rz) ** n) ** (1 / n);
  const z = cz + s * d, x = cx + c * d;
  return [c > 0 ? cx + (x - cx) * (1 - millDent(z) / rx) : x, z];
}
export const ringAngle = (x: number, z: number) => Math.atan2(z - STOCKADE.cz, x - STOCKADE.cx);
const NORTH = STOCKADE.gate, SOUTH = Math.PI * 0.515;

export function buildStockade(level: number, progress: number, y: (x: number, z: number) => number): THREE.BufferGeometry[] {
  const quads = [new Builder(TILES), new Builder(TILES), new Builder(TILES), new Builder(TILES)];
  const r = rng(61);
  const V = (x: number, yy: number, z: number) => new THREE.Vector3(x, yy, z);
  const H = [0, 1.45, 2.1];
  const under = progress < 1 ? level - 1 : level;
  const N = 300;
  const reached = (a: number) => level > 0 && Math.abs(Math.atan2(Math.sin(a - NORTH), Math.cos(a - NORTH))) / Math.PI <= progress;
  if (under <= 0) { // where no wall stands yet: heavy stakes, a doubled cord and logs laid out ready along the line
    const M = 60;
    for (let i = 0; i < M; i++) {
      const a = (i / M) * Math.PI * 2, a1 = ((i + 1) / M) * Math.PI * 2, q = quads[(a / (Math.PI / 2)) | 0];
      if (gap(a, NORTH, 0.13) || gap(a, SOUTH, 0.12) || reached(a)) continue;
      const [x, z] = ringPoint(a), [nx, nz] = ringPoint(a1), gy = y(x, z), ny = y(nx, nz);
      q.box('planks', 0.19, 1.25, 0.19, { x, y: gy + 0.56, z, color: [1.45, 1.2, 0.9], occlude: false });
      if (i % 4 === 0) q.add('cloth', new THREE.CircleGeometry(0.32, 3), { x: x + 0.27, y: gy + 1.12, z, color: 0xa82c1c });
      if (gap(a1, NORTH, 0.13) || gap(a1, SOUTH, 0.12)) continue;
      for (const f of [0.55, 1.0]) q.beam('paint', V(x, gy + f, z), V(nx, ny + f, nz), 0.028, 0.028, 3, [0.86, 0.8, 0.62]);
      // sharpened logs hauled to where they will stand
      if (i % 5 === 2) for (const k of [0.958, 0.93]) {
        const p = ringPoint(a - 0.02, k), e = ringPoint(a1 + 0.02, k);
        q.add('bark', tube([V(p[0], y(...p) + 0.13, p[1]), V(e[0], y(...e) + 0.13, e[1])], [0.14, 0.12], 6, 1.0), { color: [0.75, 0.62, 0.46] });
      }
    }
  }
  if (level <= 0) { // the two gates are marked by tall posts
    for (const [c, w] of [[NORTH, 0.135], [SOUTH, 0.125]] as const) for (const s of [-1, 1]) {
      const [x, z] = ringPoint(c + s * w), gy = y(x, z), q = quads[(((c + s * w) / (Math.PI / 2)) | 0) % 4];
      q.add('bark', tube([V(x, gy - 0.1, z), V(x, gy + 2.3, z), V(x, gy + 2.55, z)], [0.21, 0.18, 0.02], 8, 1), { color: [0.75, 0.62, 0.46] });
      q.add('cloth', new THREE.CircleGeometry(0.42, 3), { x: x + 0.36, y: gy + 2.05, z, color: 0xa82c1c });
    }
    return quads.map((q) => q.bakeOne(SURF)).filter((g): g is THREE.BufferGeometry => !!g);
  }
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    if (gap(a, NORTH, 0.13) || gap(a, SOUTH, 0.12)) continue;
    const [x, z] = ringPoint(a);
    // building from the north gate both ways
    const built = Math.abs(Math.atan2(Math.sin(a - NORTH), Math.cos(a - NORTH))) / Math.PI <= progress;
    const lv = built ? level : under;
    const h = H[Math.max(0, lv)] * (0.94 + r() * 0.12);
    if (h <= 0) continue;
    const gy = y(x, z), lean = (r() - 0.5) * 0.06;
    quads[(a / (Math.PI / 2)) | 0].add('bark', tube([V(x, gy - 0.1, z), V(x + lean, gy + h, z), V(x + lean, gy + h + 0.22, z)], [0.17, 0.145, 0.012], 6, 1.0), { color: [0.62 + r() * 0.2, 0.52 + r() * 0.14, 0.4] });
  }
  for (let q = 0; q < 4; q++) { // binding rails along the inside
    for (let i = 0; i < 16; i++) {
      const a0 = (q + i / 16) * (Math.PI / 2), a1 = (q + (i + 1) / 16) * (Math.PI / 2), am = (a0 + a1) / 2;
      if (gap(am, NORTH, 0.16) || gap(am, SOUTH, 0.15)) continue;
      const lv = Math.abs(Math.atan2(Math.sin(am - NORTH), Math.cos(am - NORTH))) / Math.PI <= progress ? level : under;
      if (lv <= 0) continue;
      const p = ringPoint(a0), n = ringPoint(a1);
      const inx = (px: number) => px + (STOCKADE.cx - px) * 0.012, inz = (pz: number) => pz + (STOCKADE.cz - pz) * 0.012;
      for (const f of lv === 2 ? [0.3, 0.75] : [0.65]) quads[q].beam('planks', V(inx(p[0]), y(...p) + H[lv] * f, inz(p[1])), V(inx(n[0]), y(...n) + H[lv] * f, inz(n[1])), 0.06, 0.06, 5, [0.5, 0.42, 0.34]);
    }
  }
  const gateLevel = Math.max(level, 1);
  for (const [c, w] of [[NORTH, 0.135], [SOUTH, 0.125]] as const) for (const s of [-1, 1]) {
    const [x, z] = ringPoint(c + s * w), gy = y(x, z), h = H[gateLevel] + 0.55;
    const q = quads[(((c + s * w) / (Math.PI / 2)) | 0) % 4];
    q.add('bark', tube([V(x, gy - 0.1, z), V(x, gy + h, z)], [0.25, 0.23], 8, 1), { color: [0.55, 0.45, 0.34] });
    // the leaf of the gate stands open inwards
    if (level > 0) q.box('planks', 0.1, H[gateLevel] * 0.85, 1.5, { x: x - s * 0.1, y: gy + H[gateLevel] * 0.5, z: z + (c === NORTH ? 0.85 : -0.85), color: [0.6, 0.5, 0.4], turn: true });
    if (level === 2 && c === NORTH) {
      const [bx, bz] = ringPoint(c - s * w);
      if (s < 0) q.beam('planks', V(x, gy + h - 0.1, z), V(bx, y(bx, bz) + h - 0.1, bz), 0.14, 0.14, 8, [0.5, 0.42, 0.32]);
      // gate flanker: boarded platform on posts with a little roof
      const fx = x + s * 0.55, fz = z + 0.7;
      for (const dx of [-0.45, 0.45]) for (const dz of [-0.45, 0.45]) q.beam('planks', V(fx + dx, gy, fz + dz), V(fx + dx, gy + 3.5, fz + dz), 0.075, 0.065, 6, [0.5, 0.42, 0.34]);
      q.box('planks', 1.25, 0.1, 1.25, { x: fx, y: gy + 2.2, z: fz });
      for (const dz of [-0.55, 0.55]) q.box('logs', 1.2, 0.55, 0.09, { x: fx, y: gy + 2.5, z: fz + dz });
      for (const dx of [-0.55, 0.55]) q.box('logs', 0.09, 0.55, 1.2, { x: fx + dx, y: gy + 2.5, z: fz });
      q.add('shingle', new THREE.ConeGeometry(1.05, 0.7, 4).rotateY(Math.PI / 4), { x: fx, y: gy + 3.8, z: fz });
    }
  }
  return quads.map((q) => q.bakeOne(SURF)).filter((g): g is THREE.BufferGeometry => !!g);
}

/** a short run of the wall beside its gate, for the picture in the tray */
export function wallSample(level: number) {
  const b = new Builder(TILES), r = rng(77), H = level === 2 ? 2.7 : 2.3;
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const post = (x: number, z: number, h: number, w: number) => b.add('bark', tube([V(x, -0.05, z), V(x, h, z), V(x, h + 0.3, z)], [w, w * 0.88, 0.015], 8, 1), { color: [0.85 + r() * 0.2, 0.68 + r() * 0.14, 0.5] });
  const at = (i: number): [number, number] => [-2.2 + i * 0.36, 0.5 - ((i - 2) / 9) ** 2 * 0.9];
  for (let i = 0; i < 9; i++) post(...at(i), H * (0.94 + r() * 0.1), 0.19);
  for (const f of [0.35, 0.75]) b.beam('planks', V(at(0)[0], H * f, at(0)[1] + 0.2), V(at(8)[0], H * f, at(8)[1] + 0.2), 0.08, 0.08, 6, [0.95, 0.75, 0.52]);
  post(1.15, 0.1, H + 0.6, 0.28); post(2.75, 0.1, H + 0.6, 0.28);
  b.box('planks', 1.25, H * 0.85, 0.1, { x: 1.95, y: H * 0.47, z: 0.1, color: [1, 0.8, 0.56] });
  for (const y of [0.22, 0.75]) b.box('planks', 1.25, 0.16, 0.08, { x: 1.95, y: H * y, z: 0.18, color: [0.7, 0.52, 0.36] });
  if (level === 2) b.beam('planks', V(1.0, H + 0.5, 0.1), V(2.9, H + 0.5, 0.1), 0.16, 0.16, 8, [0.8, 0.62, 0.42]);
  return { geo: b.bakeOne(SURF)!, plants: [] as Plant[], smoke: [], flag: null, height: H };
}

// ---------------------------------------------------------------- woods
/** species 0 maple, 1 elm, 2 birch, 3 pine, 4 spruce, 5 and 6 bushes, 7 fern */
export function plantWoods(species: Species[], h: (x: number, z: number) => number, contact: Blot[]): Plant[] {
  const r = rng(909);
  const out: Plant[] = [];
  const sun = new THREE.Vector2(-0.8, 0.3).normalize();
  const nearPlot = (x: number, z: number, d: number) => PLOTS.some((p) => Math.hypot(x - p.x, z - p.z) < d);
  const clearOfRoofs = (x: number, z: number) => PLOTS.every((p) => {
    // nothing tall stands up-sun of a house, where its shadow would lie on the roof
    const dx = x - p.x, dz = z - p.z, along = dx * sun.x + dz * sun.y, across = Math.abs(dx * sun.y - dz * sun.x);
    return !(along > 0 && along < 12 && across < 4);
  });
  const open = (x: number, z: number) => {
    if (distLine(x, z, ROAD) < 3 || distLine(x, z, STREAM) < 2.2 || z > shore(x) - 3.5 || nearPlot(x, z, 6)) return false;
    if (z < -6 && z > -54 && LANES.some((l) => distLine(x, z, l) < 4.2)) return false;
    return Math.abs(ringNorm(x, z) - 1) > 0.14;
  };
  const add = (x: number, z: number, kind: number, s: number) => {
    out.push({ x, y: h(x, z) - 0.05, z, s, r: r() * 6.28, kind, shade: 0.85 + r() * 0.3 });
    const rad = species[kind].radius * s;
    if (kind < 5 && Math.abs(x) < 30 && z > -55) contact.push({ x, z, w: rad * 1.4, d: rad * 1.4, k: 0.5 });
    else if (kind >= 5 && Math.abs(x) < 24 && z > -20) contact.push({ x, z, w: rad * 1.6, d: rad * 1.6, k: 0.5 });
  };
  const pick = (x: number, z: number) => {
    const n = Math.sin(x * 0.13 + 1) + Math.sin(z * 0.11 - x * 0.05);
    const p = r();
    if (n > 0.3) return p < 0.55 ? 3 : p < 0.85 ? 4 : 2;
    return p < 0.45 ? 0 : p < 0.72 ? 1 : p < 0.88 ? 2 : 3;
  };
  // nothing tall between the posts and the woods where the bands come from
  const sightline = (x: number, z: number) => Math.abs(x) < 15.5 && z > -56 && z < -4;
  // the village as it is first seen: nothing tall may stand over a plot or the road
  const inHomeView = (x: number, z: number) => Math.abs(x) < 11.8 && z > -18 && z < 32;
  const step = 3.3;
  for (let z = -76; z < 40; z += step) for (let x = -50; x < 50; x += step) {
    const px = x + (r() - 0.5) * step * 0.9, pz = z + (r() - 0.5) * step * 0.9;
    const roll = r(), size = 0.78 + r() * 0.45;
    if (!open(px, pz)) continue;
    const inVillage = ringNorm(px, pz) < 1.05;
    const wild = smooth(17, 27, Math.abs(px + 1)) + smooth(-46, -58, -pz) * 0 + (pz < -52 ? 1.4 : 0);
    let density = 0.09 + clamp(wild) * 0.72;
    if (Math.abs(px) > 34 || pz < -68) density *= 0.62;
    if (inVillage) density = 0.02;
    if (pz > -52 && pz < -6 && Math.abs(px) < 18) density = 0.13;
    if (roll > density) continue;
    const k = pick(px, pz);
    if (species[k].height * size > 3 && !clearOfRoofs(px, pz)) continue;
    if (species[k].height * size > 1.5 && (sightline(px, pz) || inHomeView(px, pz))) continue;
    add(px, pz, k, size * (inVillage ? 0.75 : 1));
  }
  // shade trees left standing down both sides of the village, outside the home view
  let planted = 0;
  for (let i = 0; i < 900 && planted < 26; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (12.2 + r() * 8), z = -12 + r() * 40;
    if (distLine(x, z, STREAM) < 2.2 || z > shore(x) - 3 || !clearOfRoofs(x, z)) continue;
    if (out.some((p) => Math.hypot(p.x - x, p.z - z) < 3.2)) continue;
    add(x, z, r() < 0.45 ? 0 : r() < 0.6 ? 2 : r() < 0.7 ? 1 : 4, 0.65 + r() * 0.3);
    planted++;
  }
  // brush along fences, banks and wood edges
  for (let i = 0; i < 620; i++) {
    const x = -34 + r() * 68, z = -58 + r() * 88;
    if (distLine(x, z, ROAD) < 2.4 || distLine(x, z, STREAM) < 1.4 || z > shore(x) - 3 || nearPlot(x, z, 4.8)) continue;
    if (z < -6 && LANES.some((l) => distLine(x, z, l) < 2.8)) continue;
    const bank = distLine(x, z, STREAM) < 3.2, edge = Math.abs(x) > 17 || Math.abs(ringNorm(x, z) - 1) < 0.2;
    if (!bank && !edge && r() < 0.75) continue;
    add(x, z, 5 + (r() < 0.4 ? 1 : 0), 0.35 + r() * 0.55);
  }
  // clumps of undergrowth on the stream banks, round the palisade and down both sides of the field
  const clump = (cx: number, cz: number) => {
    for (let i = 0, n = 3 + ((r() * 4) | 0); i < n; i++) {
      const x = cx + (r() - 0.5) * 2.4, z = cz + (r() - 0.5) * 2.4;
      if (distLine(x, z, ROAD) < 2.2 || distLine(x, z, STREAM) < 1.3 || z > shore(x) - 2.6 || nearPlot(x, z, 4.6)) continue;
      if (z < -5 && LANES.some((l) => distLine(x, z, l) < 2.6)) continue;
      add(x, z, i === 0 && r() < 0.5 ? 5 : 7, i === 0 ? 0.4 + r() * 0.4 : 0.55 + r() * 0.55);
    }
  };
  for (let i = 0; i < STREAM.length - 1; i++) for (let t = 0; t < 1; t += 0.2) {
    const [ax, az] = STREAM[i], [bx, bz] = STREAM[i + 1], x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    if (z > -54) clump(x + (r() < 0.5 ? -1 : 1) * (1.9 + r()), z + r() * 2);
  }
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + r() * 0.1, k = 1.1 + r() * 0.2;
    clump(...ringPoint(a, k));
  }
  for (let i = 0; i < 46; i++) clump((r() < 0.5 ? -1 : 1) * (12.5 + r() * 6), -52 + r() * 46);
  for (let i = 0; i < 20; i++) clump((r() < 0.5 ? -4.6 : 4.6) + (r() - 0.5) * 2, -50 + r() * 34);
  return out;
}

/** stumps and field stones where the ground has been cleared, in three runs so they cull */
export function buildStumps(h: (x: number, z: number) => number): THREE.BufferGeometry[] {
  const parts = [new Builder(TILES), new Builder(TILES), new Builder(TILES)];
  const r = rng(515);
  for (let i = 0, n = 0; i < 700 && n < 80; i++) {
    const field = r() < 0.65;
    const x = field ? (r() - 0.5) * 34 : STOCKADE.cx + (r() - 0.5) * 32, z = field ? -54 + r() * 46 : -8 + r() * 32;
    if (distLine(x, z, ROAD) < 2.2 || distLine(x, z, STREAM) < 1.8 || z > shore(x) - 3 || PLOTS.some((p) => Math.hypot(x - p.x, z - p.z) < 4.8)) continue;
    if (z < -6 && LANES.some((l) => distLine(x, z, l) < 2.2)) continue;
    if (!field && Math.abs(ringNorm(x, z) - 1.22) > 0.16) continue;
    const q = parts[z < -30 ? 0 : z < -6 ? 1 : 2];
    stump(q, x, h(x, z) - 0.02, z, 0.16 + r() * 0.16, 0.16 + r() * 0.24);
    if (r() < 0.4) rock(q, x + 0.5 + r() * 0.4, h(x, z) - 0.04, z + (r() - 0.5), 0.09 + r() * 0.14);
    n++;
  }
  return parts.map((q) => q.bakeOne(SURF)).filter((g): g is THREE.BufferGeometry => !!g);
}

// ---------------------------------------------------------------- far country
/** coarse hills outside the painted ground, out to the sky */
export function farLand(h: (x: number, z: number) => number): { mesh: THREE.Mesh; color: THREE.Color; trees: Plant[] } {
  const step = 7, X0 = -238, Z0 = -241;
  const nx = 68, nz = 44;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const r = rng(321);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = X0 + i * step, z = Z0 + j * step;
    const inner = x > BOUNDS.x0 && x < BOUNDS.x1 && z > BOUNDS.z0 && z < BOUNDS.z1;
    pos.push(x, h(x, z) - (inner ? 1.2 : 0.12), z);
    const k = 0.75 + r() * 0.5;
    col.push(k, k, k);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = X0 + i * step, z = Z0 + j * step;
    if (x >= BOUNDS.x0 && x + step <= BOUNDS.x1 && z >= BOUNDS.z0 && z + step <= BOUNDS.z1) continue;
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const color = new THREE.Color(0.1, 0.13, 0.04);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.color = color;
  const trees: Plant[] = [];
  for (let i = 0; i < 9000 && trees.length < 750; i++) {
    const x = -190 + r() * 300, z = -180 + r() * 210;
    if ((x > BOUNDS.x0 + 3 && x < BOUNDS.x1 - 3 && z > BOUNDS.z0 + 3) || z > shore(x) - 4) continue;
    if (Math.hypot(x, z + 10) > 150 && r() < 0.6) continue;
    trees.push({ x, y: h(x, z) - 0.6, z, s: 0.9 + r() * 0.9, r: r() * 6.28, kind: r() < 0.6 ? 3 : r() < 0.5 ? 4 : 0, shade: 0.6 + r() * 0.3 });
  }
  // the forest goes on north of the battlefield, close enough set that no ground shows through
  for (let z = -63; z > -170; z -= 3.2) for (let x = -84; x < 84; x += 3.2) {
    const px = x + (r() - 0.5) * 3, pz = z + (r() - 0.5) * 3;
    if (distLine(px, pz, ROAD) < 2.4 || distLine(px, pz, STREAM) < 2.6) continue;
    trees.push({ x: px, y: h(px, pz) - 0.6, z: pz, s: 1.0 + r() * 0.7, r: r() * 6.28, kind: r() < 0.62 ? 3 : r() < 0.82 ? 4 : 0, shade: 0.65 + r() * 0.35 });
  }
  return { mesh: new THREE.Mesh(g, material), color, trees };
}

export { season };
