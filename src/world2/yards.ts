// All twelve buildings at two levels, each with the yard people worked in, plus staked plots,
// half-built and burnt states. Everything is made in the plot's own frame: ground at y=0, front to +z.
import * as THREE from 'three';
import { Builder, tube, type Tint } from './geo';
import * as M from './models';
import { personGeometry, type PersonSpec } from './people';
import { rng } from './noise';
import { SURF } from './mat';
import type { BuildingType, Level, PlotKind } from '../types';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const DARK: Tint = [0.42, 0.36, 0.32], OLD: Tint = [0.62, 0.6, 0.58], NEW: Tint = [1.3, 1.12, 0.86], BOARD: Tint = [0.82, 0.68, 0.52];
const flat = () => 0;

export interface Plant { x: number; z: number; kind: 'corn' | 'low'; s: number; shade: number }
export interface Spot { x: number; y: number; z: number }
export interface Made {
  geo: THREE.BufferGeometry;
  plants: Plant[];
  smoke: Spot[];
  /** where the flag's pole head is, if this yard flies the colours */
  flag: Spot | null;
  height: number;
}
interface Ctx { plants: Plant[]; smoke: Spot[]; flag: Spot | null; r: () => number }
type Make = (b: Builder, level: Level, c: Ctx) => void;

const COATS = [0x6d4a2a, 0x6a4636, 0x34506c, 0x55603a, 0x8b7146, 0x2f4455, 0x6f6a4a];
function folk(b: Builder, x: number, z: number, ry: number, spec: Partial<PersonSpec>, y = 0) {
  const full: PersonSpec = { x: 0, y: 0, z: 0, ry: 0, coat: 0x6d4a2a, legs: 0x4a3b2c, hat: 'felt', left: [-0.06, 0.05, 0.12], right: [0.06, 0.05, 0.12], ...spec };
  b.at(x, y, z, ry, () => b.add('folk', personGeometry(full)), 1.24);
}
const woman = (b: Builder, x: number, z: number, ry: number, skirt: number, tool?: PersonSpec['tool']) =>
  folk(b, x, z, ry, { coat: 0x34506c, skirt, apron: 0xd9d0ba, hat: 'mobcap', tool, left: [-0.12, 0.08, 0.2], right: [0.12, 0.08, 0.2] });
const worker = (b: Builder, x: number, z: number, ry: number, tool: PersonSpec['tool'], i = 0, y = 0) =>
  folk(b, x, z, ry, { coat: COATS[i % 7], shirt: 0xded5bd, tool, lean: tool === 'basket' ? 0.05 : 0.3, hat: i % 3 === 0 ? 'knit' : i % 3 === 1 ? 'felt' : 'tricorn', hatColor: i % 3 === 0 ? 0x8a3428 : undefined, left: [-0.03, 0.08, 0.27], right: [0.07, 0.15, 0.17] }, y);

interface House {
  w: number; d: number; h: number; rise: number; mat?: string; tint?: Tint | number; roofTint?: Tint; front?: number[]; door?: number | null;
  shutters?: boolean; chimney?: [number, number] | null; chimneyMat?: string; over?: number;
}
/** a gabled house: fieldstone sill, walls, sagging roof, boarded gables, windows both front and ends */
function house(b: Builder, c: Ctx | null, o: House) {
  const { w: W, d: D, h: H, rise: R } = o, F = 0.26;
  const mat = o.mat ?? 'clapboard';
  const tint = (o.tint ?? (mat === 'clapboard' ? 0xd9ccb0 : mat === 'logs' ? 0xffffff : BOARD)) as Tint;
  b.box('stone', W + 0.18, F + 0.3, D + 0.18, { y: F / 2 - 0.15, bevel: 0.06 });
  b.box(mat, W, H - F, D, { y: (H + F) / 2, color: tint });
  if (mat === 'logs') for (let y = F + 0.14; y < H - 0.05; y += 0.3) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.add('bark', tube([V(sx * (W / 2 + 0.1), y, sz * (D / 2 - 0.04)), V(sx * (W / 2 - 0.25), y, sz * (D / 2 - 0.04))], [0.12, 0.12], 6, 1), { color: 0x9a8468 });
  }
  else for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('planks', 0.11, H - F, 0.11, { x: sx * W / 2, y: (H + F) / 2, z: sz * D / 2, color: OLD });
  roof(b, W, D, H, R, o.over ?? 0.3, 0.22, o.roofTint);
  M.gable(b, mat, W / 2, H, D, R, 1, tint);
  M.gable(b, mat, -W / 2, H, D, R, -1, tint);
  b.occlude(W, R * 0.5, D, { y: H + R * 0.25 });
  b.at(0, 0, D / 2, 0, () => {
    if (o.door !== null) M.door(b, o.door ?? 0, 0.62, Math.min(1.35, H - F - 0.15), F);
    for (const x of o.front ?? []) M.window_(b, x, F + (H - F) * 0.52, 0.44, 0.6, o.shutters);
  });
  for (const s of [-1, 1]) b.at((s * W) / 2, 0, 0, (s * Math.PI) / 2, () => {
    M.window_(b, 0, F + (H - F) * 0.52, 0.4, 0.55);
    if (R > 1) M.window_(b, 0, H + R * 0.3, 0.3, 0.36);
  });
  if (o.chimney) {
    const [x, z] = o.chimney;
    M.chimney(b, x, H * 0.4, H + R + 0.55, z, 0.55, 0.45, o.chimneyMat ?? 'brick');
    c?.smoke.push({ x, y: H + R + 0.75, z });
  }
}
const roof = M.roof;

/** open shed: posts, a lean roof and no walls */
function shed(b: Builder, W: number, D: number, H: number, R: number, back = false) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box('stone', 0.3, 0.14, 0.3, { x: sx * W / 2, y: 0.03, z: sz * D / 2 });
    b.box('planks', 0.14, H, 0.14, { x: sx * W / 2, y: H / 2, z: sz * D / 2, color: DARK });
    b.beam('planks', V(sx * W / 2, H - 0.5, sz * D / 2), V(sx * (W / 2 - 0.4), H - 0.03, sz * D / 2), 0.05, 0.05, 5, OLD);
  }
  for (const sz of [-1, 1]) b.box('planks', W + 0.2, 0.14, 0.14, { y: H, z: sz * D / 2, color: DARK });
  if (back) b.box('planks', W, H - 0.1, 0.07, { y: H / 2, z: -D / 2 + 0.05, color: BOARD });
  roof(b, W, D, H + 0.04, R, 0.28, 0.2, [1.05, 0.96, 0.86]);
  M.gable(b, 'planks', W / 2, H, D, R, 1, OLD);
  M.gable(b, 'planks', -W / 2, H, D, R, -1, OLD);
}

function cow(b: Builder, x: number, z: number, ry: number, hide: number, graze: boolean) {
  b.at(x, 0, z, ry, () => {
    b.add('folk', tube([V(0, 0.62, -0.5), V(0, 0.66, -0.3), V(0, 0.62, 0.05), V(0, 0.68, 0.38), V(0, 0.7, 0.5)], [0.14, 0.29, 0.31, 0.27, 0.13], 9, 1), { color: hide });
    for (const sx of [-0.17, 0.17]) for (const sz of [-0.34, 0.34]) b.add('folk', tube([V(sx, 0.52, sz), V(sx, 0.26, sz + 0.02), V(sx, 0.02, sz)], [0.09, 0.055, 0.045], 6, 1), { color: hide });
    const head = graze ? V(0.02, 0.24, 0.88) : V(0.02, 0.92, 0.84);
    b.add('folk', tube([V(0, 0.72, 0.42), head], [0.16, 0.11], 7, 1), { color: hide });
    b.add('folk', tube([head, head.clone().add(V(0, -0.12, 0.2))], [0.12, 0.075], 7, 1), { color: hide });
    b.add('folk', new THREE.SphereGeometry(0.075, 8, 6), { x: head.x, y: head.y - 0.13, z: head.z + 0.22, color: 0xc9a48c });
    for (const s of [-1, 1]) b.beam('paint', head.clone().add(V(s * 0.07, 0.07, 0)), head.clone().add(V(s * 0.2, 0.16, 0.02)), 0.025, 0.006, 5, [0.8, 0.75, 0.62]);
    b.beam('cloth', V(0, 0.72, -0.5), V(0.03, 0.22, -0.62), 0.03, 0.015, 5, [0.1, 0.07, 0.05]);
    b.occlude(0.5, 0.4, 0.9, { y: 0.62 });
  }, 1.05);
}

function shock(b: Builder, x: number, z: number) {
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    b.beam('paint', V(x + Math.cos(a) * 0.27, 0, z + Math.sin(a) * 0.27), V(x + Math.cos(a + 2.6) * 0.07, 0.92 + (i % 3) * 0.08, z + Math.sin(a + 2.6) * 0.07), 0.055, 0.018, 4, [0.55, 0.38, 0.12]);
  }
  b.add('paint', new THREE.TorusGeometry(0.11, 0.028, 4, 10).rotateX(Math.PI / 2), { x, y: 0.55, z, color: [0.3, 0.18, 0.06] });
}
function pumpkin(b: Builder, x: number, z: number, s = 1) {
  const g = new THREE.SphereGeometry(0.11 * s, 10, 7), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.cos(a * 8) * 0.07; p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.7, p.getZ(i) * k); }
  g.computeVertexNormals();
  b.add('paint', g, { x, y: 0.06, z, color: 0xc8721c });
}
function rows(c: Ctx, x0: number, x1: number, z0: number, z1: number, gapX: number, gapZ: number, kind: Plant['kind'], s: number) {
  for (let x = x0; x <= x1; x += gapX) for (let z = z0; z <= z1; z += gapZ)
    c.plants.push({ x: x + (c.r() - 0.5) * 0.08, z: z + (c.r() - 0.5) * 0.08, kind, s: s * (0.85 + c.r() * 0.3), shade: 0.85 + c.r() * 0.3 });
}
function hens(b: Builder, c: Ctx, x: number, z: number, n: number) {
  for (let i = 0; i < n; i++) b.at(x + (c.r() - 0.5) * 1.2, 0, z + (c.r() - 0.5) * 0.9, 0, () => M.hen(b, 0, 0, 0, c.r() * 6, [0xd8cdb4, 0x8a5a30, 0x9a6a38, 0x3a302a][i % 4], i % 2 === 0), 1.4);
}
function furFrame(b: Builder, x: number, z: number, ry: number) {
  b.at(x, 0, z, ry, () => {
    for (const s of [-0.42, 0.42]) b.beam('planks', V(s, 0, -0.1), V(s, 1.25, 0), 0.035, 0.028, 5, OLD);
    for (const y of [0.35, 1.18]) b.beam('planks', V(-0.46, y, 0), V(0.46, y, 0), 0.028, 0.028, 5, OLD);
    b.add('cloth', new THREE.CircleGeometry(0.34, 9), { y: 0.77, z: 0.015, color: 0x6b4a2c });
    b.add('cloth', new THREE.CircleGeometry(0.19, 9), { y: 0.77, z: 0.025, color: 0x8d6a44 });
  });
}
function canoe(b: Builder, x: number, y: number, z: number, ry: number) {
  b.at(x, y, z, ry, () => {
    const pts = [V(-1.15, 0.34, 0), V(-0.75, 0.13, 0), V(0, 0.09, 0), V(0.75, 0.13, 0), V(1.15, 0.34, 0)];
    b.add('paint', tube(pts, [0.02, 0.2, 0.25, 0.2, 0.02], 10, 1), { color: [0.82, 0.76, 0.6] });
    for (const s of [-1, 1]) b.beam('planks', V(-0.8, 0.31, s * 0.14), V(0.8, 0.31, s * 0.14), 0.026, 0.026, 5, DARK);
  });
}
function cask(b: Builder, x: number, z: number, y = 0, s = 1) { M.barrel(b, x, y, z, 0.5 * s, 0.19 * s); }

const MAKE: Record<BuildingType, Make> = {
  homestead(b, level, c) {
    const big = level === 2;
    M.homestead(b, -0.5, 0, -0.9, 0, level);
    c.smoke.push({ x: big ? 0 : -2.5, y: big ? 4.65 : 4.35, z: -1.05 });
    // kitchen garden behind its fence
    M.fence(b, [[1.5, 0.6], [3.9, 0.55], [3.9, 3.2], [1.5, 3.25]], flat);
    M.fence(b, [[1.5, 0.6], [1.5, 1.6]], flat);
    rows(c, 1.9, 3.5, 0.95, 2.95, 0.5, 0.36, 'low', 0.9);
    for (let i = 0; i < 5; i++) pumpkin(b, 1.9 + c.r() * 1.6, 2.6 + c.r() * 0.4);
    M.woodpile(b, -3.55, 0, 0.5, 1.2, big ? 1.8 : 1.3, big ? 4 : 3);
    M.stump(b, -2.6, 0, 1.9, 0.22, 0.34);
    hens(b, c, -1.6, 2.3, 4);
    cask(b, 1.05, 0.95);
    if (big) { M.cart(b, -3.1, 0, 2.5, -1.2); rows(c, -3.9, -3.0, -2.6, -0.9, 0.45, 0.4, 'low', 0.8); }
    folk(b, -2.75, 2.25, 2.3, { coat: 0x6d4a2a, shirt: 0xd8cfb8, tool: 'axe', lean: 0.2, left: [-0.05, 0.3, 0.27], right: [0.06, 0.18, 0.21] });
    woman(b, 0.3, 1.7, 0.4, 0x6e3f34, 'basket');
  },

  meetinghouse(b, level, c) {
    const big = level === 2;
    const W = big ? 4.6 : 3.8, D = big ? 3.2 : 2.8, H = big ? 3.0 : 2.25;
    b.at(big ? 0.35 : 0, 0, -0.6, 0, () => {
      house(b, null, { w: W, d: D, h: H, rise: big ? 1.5 : 1.35, mat: big ? 'clapboard' : 'planks', tint: (big ? 0xded3bb : [0.95, 0.82, 0.66]) as Tint, front: [-W / 2 + 0.55, W / 2 - 0.55], door: 0 });
      if (big) for (const x of [-1.65, 0, 1.65]) M.window_(b, x, 2.45, 0.42, 0.55);
    });
    if (big) b.at(-2.55, 0, -0.6, 0, () => {
      house(b, null, { w: 1.3, d: 1.3, h: 4.1, rise: 0.05, door: 0, front: [], tint: 0xded3bb as unknown as Tint });
      for (const x of [-0.45, 0.45]) for (const z of [-0.45, 0.45]) b.box('paint', 0.11, 0.8, 0.11, { x, y: 4.65, z, color: 0xd8cdb4 });
      b.box('paint', 1.15, 0.13, 1.15, { y: 5.1, color: 0xd8cdb4 });
      b.add('iron', new THREE.SphereGeometry(0.17, 10, 8), { y: 4.75, color: 0x6e5a2a });
      b.add('shingle', new THREE.ConeGeometry(0.72, 1.5, 8), { y: 5.9, color: [0.8, 0.78, 0.76] });
      b.beam('iron', V(0, 6.6, 0), V(0, 7.1, 0), 0.02, 0.012, 5, [0.3, 0.25, 0.1]);
      b.box('iron', 0.4, 0.14, 0.02, { x: 0.08, y: 6.98, color: 0x8a6c28 });
      M.window_(b, 0, 2.7, 0.36, 0.55);
    });
    else { // a small bell frame on the ridge
      for (const x of [-0.25, 0.25]) b.box('planks', 0.08, 0.6, 0.08, { x, y: H + 1.55, z: -0.6, color: DARK });
      b.add('iron', new THREE.ConeGeometry(0.15, 0.24, 10), { y: H + 1.62, z: -0.6, color: 0x6e5a2a });
      b.box('shingle', 0.8, 0.08, 0.55, { y: H + 1.92, z: -0.6 });
    }
    // the green: horse block, notice post, benches
    b.box('planks', 0.1, 1.2, 0.1, { x: 2.7, y: 0.6, z: 2.0, color: DARK });
    b.box('planks', 0.62, 0.5, 0.06, { x: 2.7, y: 1.05, z: 2.04, color: BOARD });
    b.box('paint', 0.24, 0.3, 0.01, { x: 2.6, y: 1.05, z: 2.08, color: 0xe6dcc0 });
    for (const x of [-2.4, 1.7]) { b.box('planks', 1.1, 0.09, 0.32, { x, y: 0.36, z: 2.45, color: OLD }); for (const s of [-0.42, 0.42]) b.box('planks', 0.09, 0.34, 0.26, { x: x + s, y: 0.17, z: 2.45, color: DARK }); }
    M.fence(b, [[-4.1, -2.4], [-4.1, 2.6], [-3.0, 3.0]], flat);
    folk(b, 0.55, 1.55, 3.3, { coat: 0x2a2a30, legs: 0x222222, stockings: 0xcfc8bc, hat: 'tricorn' });
    woman(b, -0.6, 2.0, 2.6, 0x3b4a5c);
    woman(b, -1.0, 1.75, 0.9, 0x6e3f34, 'basket');
    void c;
  },

  smithy(b, level, c) {
    const stone = level === 2;
    if (stone) {
      b.at(-1.1, 0, -1.0, 0, () => house(b, c, { w: 2.7, d: 2.5, h: 2.1, rise: 1.15, mat: 'stone', tint: [1, 0.98, 0.94], door: 0.35, front: [-0.75], chimney: [-0.85, -0.3], chimneyMat: 'stone' }));
      b.at(1.6, 0, -0.5, 0, () => shed(b, 2.2, 2.3, 1.95, 0.75, true));
    } else b.at(0.2, 0, -0.8, 0, () => shed(b, 3.2, 2.4, 2.0, 0.9, true));
    const fx = stone ? 1.3 : -0.5, fz = stone ? -1.0 : -1.35;
    // forge, hood and fire
    b.box('brick', 1.1, 0.75, 0.8, { x: fx, y: 0.37, z: fz });
    b.box('ember', 0.55, 0.09, 0.42, { x: fx, y: 0.79, z: fz + 0.05, color: 0xff6a18, occlude: false });
    b.add('iron', new THREE.CylinderGeometry(0.16, 0.6, 0.6, 4, 1, true).rotateY(Math.PI / 4), { x: fx, y: 1.55, z: fz, color: 0x3c3834 });
    M.chimney(b, fx, 1.8, 3.6, fz - 0.15, 0.4, 0.34);
    c.smoke.push({ x: fx, y: 3.85, z: fz - 0.15 });
    // anvil on its stump
    M.stump(b, fx + 0.35, 0, 0.3, 0.2, 0.42);
    b.box('iron', 0.46, 0.11, 0.17, { x: fx + 0.35, y: 0.56, z: 0.3, color: 0x33353a });
    b.add('iron', new THREE.ConeGeometry(0.065, 0.24, 8).rotateZ(-Math.PI / 2), { x: fx + 0.69, y: 0.56, z: 0.3, color: 0x33353a });
    worker(b, fx - 0.15, 0.55, 1.6, 'axe', 3);
    // quench tub, iron stock, wheels waiting for tyres
    cask(b, fx + 1.05, 0.55, 0, 0.9);
    for (let i = 0; i < 7; i++) b.beam('iron', V(-3.6 + i * 0.07, 0.04, 0.9), V(-3.3 + i * 0.07, 1.0, 0.2), 0.02, 0.02, 4, [0.2, 0.18, 0.17]);
    for (const [x, z] of [[-2.9, 1.5], [-2.55, 1.75]]) M.wheel(b, x, 0.43, z, 0.4, 0.045, 10);
    M.cart(b, 2.7, 0, 2.2, -0.7);
    // charcoal heap
    for (let i = 0; i < 16; i++) M.rock(b, -3.3 + c.r() * 0.9, 0.02 + (i > 9 ? 0.14 : 0), -0.9 + c.r() * 0.8, 0.14, [0.08, 0.075, 0.07]);
    if (stone) { worker(b, -1.6, 1.3, 0.3, 'sack', 4); M.woodpile(b, -1.6, 0, -2.75, 0, 1.6, 3); }
  },

  muster(b, level, c) {
    const big = level === 2;
    // the colours
    b.box('stone', 0.6, 0.25, 0.6, { x: 0, y: 0.08, z: -0.4, bevel: 0.08 });
    b.beam('planks', V(0, 0, -0.4), V(0, 5.3, -0.4), 0.085, 0.05, 8, OLD);
    b.add('iron', new THREE.SphereGeometry(0.09, 8, 6), { y: 5.36, z: -0.4, color: 0x8a6c28 });
    c.flag = { x: 0.06, y: 5.22, z: -0.4 };
    // arms rack with muskets
    b.at(-2.3, 0, -0.2, 0.25, () => {
      for (const x of [-0.8, 0.8]) b.box('planks', 0.1, 0.95, 0.1, { x, y: 0.47, color: DARK });
      b.box('planks', 1.75, 0.08, 0.12, { y: 0.85, color: OLD });
      for (let i = 0; i < 7; i++) {
        const x = -0.66 + i * 0.22;
        b.beam('planks', V(x, 0.03, 0.34), V(x, 0.55, 0.16), 0.038, 0.024, 6, [0.5, 0.3, 0.16]);
        b.beam('iron', V(x, 0.45, 0.19), V(x, 1.28, -0.08), 0.019, 0.016, 5, [0.25, 0.25, 0.27]);
      }
    });
    // drum and straw butts
    b.add('paint', new THREE.CylinderGeometry(0.21, 0.21, 0.26, 14), { x: 0.9, y: 0.16, z: 0.7, color: 0x8c2f22 });
    for (const y of [0.03, 0.29]) b.add('planks', new THREE.CylinderGeometry(0.22, 0.22, 0.035, 14), { x: 0.9, y, z: 0.7, color: [1.3, 1.1, 0.8] });
    for (const x of big ? [2.4, 3.4] : [2.6]) b.at(x, 0, -1.3, -0.2, () => {
      for (const s of [-0.3, 0.3]) b.beam('planks', V(s, 0, 0), V(s * 0.4, 1.0, 0), 0.05, 0.04, 5, DARK);
      b.add('cloth', new THREE.CylinderGeometry(0.4, 0.4, 0.22, 14).rotateX(Math.PI / 2), { y: 0.72, color: 0xc7a866 });
      b.add('paint', new THREE.CircleGeometry(0.2, 14), { y: 0.72, z: 0.115, color: 0xe8e0cc });
      b.add('paint', new THREE.CircleGeometry(0.08, 12), { y: 0.72, z: 0.12, color: 0x8c2f22 });
    });
    // the sergeant with two men at drill; the rest are about the ground on their own business
    folk(b, 1.3, 1.5, -2.2, { coat: 0x2f4455, legs: 0x3a3228, hat: 'tricorn', right: [0.2, 0.3, 0.25] });
    const squad: [number, number, number][] = big ? [[-1.3, 2.2, 0.15], [-0.6, 2.2, 0.1], [-3.3, 0.5, 2.4], [2.9, 0.1, 3.0]] : [[-1.3, 2.2, 0.15], [-0.6, 2.2, 0.1], [-3.3, 0.5, 2.4]];
    squad.forEach(([x, z, ry], i) => {
      folk(b, x, z, ry, { coat: [0x6d4a2a, 0x55603a, 0x34506c, 0x8b7146][i], hat: i % 2 ? 'felt' : 'tricorn', left: [-0.04, 0.2, 0.17], right: [0.1, -0.02, 0.1] });
      if (i < 2) b.beam('iron', V(x - 0.04, 0.55, z + 0.22), V(x - 0.16, 1.9, z + 0.1), 0.024, 0.018, 5, [0.22, 0.2, 0.2]);
    });
    if (big) {
      b.at(-2.2, 0, -2.3, 0.15, () => house(b, null, { w: 1.7, d: 1.4, h: 1.5, rise: 0.75, mat: 'brick', tint: [1, 0.95, 0.9], door: 0, front: [] }));
      // officers' tent
      b.at(1.6, 0, -2.5, -0.15, () => {
        roof(b, 1.9, 1.7, 0.05, 1.25, 0.05, 0.02, [1.5, 1.42, 1.22], 'cloth');
        M.gable(b, 'cloth', -0.95, 0.05, 1.7, 1.25, -1, [0.72, 0.68, 0.56]);
        M.gable(b, 'cloth', 0.95, 0.05, 1.7, 1.25, 1, [0.72, 0.68, 0.56]);
      });
      cask(b, -0.9, -1.6); cask(b, -0.55, -1.8, 0, 0.85);
    } else { cask(b, -1.2, -1.4); M.sack(b, -0.7, 0, -1.6, 1.2); }
    M.fence(b, [[-4.0, -3.1], [3.9, -3.2]], flat);
  },

  garrison(b, level, c) {
    M.garrison(b, -0.3, 0, -0.8, 0, level);
    c.smoke.push({ x: -1.2, y: 5.6, z: -0.8 });
    // palisade round the back of the yard
    const stake = (x: number, z: number) => b.add('bark', tube([V(x, -0.1, z), V(x, 1.3 + c.r() * 0.18, z), V(x, 1.52 + c.r() * 0.18, z)], [0.11, 0.095, 0.012], 6, 1), { color: 0x9c8a70 });
    for (let x = -3.9; x <= 3.9; x += 0.24) stake(x, -3.2);
    if (level === 2) for (let z = -3.0; z < 0.4; z += 0.24) { stake(-3.9, z); stake(3.9, z); }
    cask(b, 2.6, -1.5); M.sack(b, 2.9, 0, -0.9, 1.1); M.stump(b, -3.0, 0, 1.6, 0.2, 0.32);
    folk(b, -1.6, 1.9, 0.5, { coat: 0x55603a, hat: 'tricorn', left: [-0.04, 0.2, 0.17], right: [0.1, -0.02, 0.1] });
    b.beam('iron', V(-1.62, 0.6, 2.15), V(-1.8, 1.85, 2.0), 0.024, 0.018, 5, [0.22, 0.2, 0.2]);
    woman(b, 0.6, 1.8, 0.2, 0x3b4a5c);
    hens(b, c, -2.4, 2.4, 2);
  },

  truckhouse(b, level, c) {
    if (level === 1) b.at(-0.5, 0, -0.8, 0, () => house(b, c, { w: 3.3, d: 2.6, h: 1.95, rise: 1.2, mat: 'logs', door: -0.3, front: [0.8], chimney: [-1.4, -0.3], chimneyMat: 'stone' }));
    else b.at(-0.5, 0, -0.9, 0, () => {
      house(b, c, { w: 3.9, d: 2.8, h: 3.3, rise: 1.3, tint: 0xa9664a as unknown as Tint, door: -0.5, front: [-1.45, 0.6, 1.45], chimney: [1.3, -0.3] });
      for (const x of [-1.3, 0, 1.3]) M.window_(b, x, 2.75, 0.4, 0.55, false);
      b.box('shingle', 4.1, 0.08, 0.6, { y: 1.95, z: 1.68, rx: 0.3 });
      b.box('paint', 1.1, 0.26, 0.05, { x: -0.5, y: 2.22, z: 1.45, color: 0xd9c9a2 });
    });
    furFrame(b, 2.6, -0.2, -0.3); furFrame(b, 2.9, 1.1, -0.45);
    if (level === 2) furFrame(b, -3.3, -0.7, 0.5);
    canoe(b, -2.3, 0, 2.3, 0.35);
    cask(b, 1.6, 0.75); cask(b, 2.0, 0.95); cask(b, 1.8, 0.85, 0.5, 0.85);
    M.sack(b, 1.0, 0, 1.05, 1.2); M.sack(b, 1.3, 0, 1.35, 1.0); M.sack(b, 1.05, 0.3, 1.15, 0.9);
    for (let i = 0; i < 3; i++) b.box('planks', 0.5, 0.34, 0.4, { x: -1.9 + i * 0.08, y: 0.17 + i * 0.34, z: 1.0, ry: i * 0.2, color: BOARD });
    worker(b, 0.3, 1.9, -0.8, 'basket', 1);
    folk(b, 1.0, 2.1, -2.3, { coat: 0x8b7146, hat: 'tricorn', tool: 'sack', lean: 0.2, left: [-0.13, 0.36, 0.02], right: [0.13, 0.36, 0.02] });
    if (level === 2) M.cart(b, 3.0, 0, 2.6, -1.3);
  },

  corn(b, level, c) {
    const big = level === 2;
    rows(c, -3.3, big ? 3.3 : 2.0, -2.6, big ? 1.4 : 1.0, 0.62, 0.42, 'corn', 1);
    M.fence(b, [[-3.9, -3.1], [3.9, -3.1], [3.9, 2.9]], flat);
    M.fence(b, [[-3.9, -3.1], [-3.9, 2.9], [-1.5, 3.0]], flat);
    for (let i = 0; i < 7; i++) pumpkin(b, -2.8 + i * 0.55 + c.r() * 0.3, (big ? 2.0 : 1.6) + c.r() * 0.6, 0.8 + c.r() * 0.6);
    rows(c, -2.9, 0.8, big ? 1.95 : 1.55, big ? 2.6 : 2.2, 0.55, 0.5, 'low', 0.8);
    // scarecrow
    b.beam('planks', V(2.7, 0, 1.9), V(2.7, 1.5, 1.9), 0.045, 0.045, 6, DARK);
    b.beam('planks', V(2.2, 1.1, 1.9), V(3.2, 1.14, 1.9), 0.035, 0.035, 6, DARK);
    b.box('cloth', 0.45, 0.55, 0.16, { x: 2.7, y: 0.97, z: 1.9, color: 0x6e3f34 });
    b.add('cloth', new THREE.SphereGeometry(0.15, 9, 7), { x: 2.7, y: 1.45, z: 1.9, color: 0xc7a866 });
    b.add('cloth', new THREE.ConeGeometry(0.24, 0.2, 10), { x: 2.7, y: 1.62, z: 1.9, color: 0x4a3a2a });
    worker(b, big ? 0.2 : 2.6, big ? 2.9 : -0.6, big ? 3.3 : -1.6, 'hoe', 2);
    if (big) {
      b.at(2.9, 0, -1.9, -0.25, () => { // corn crib on posts
        for (const x of [-0.5, 0.5]) for (const z of [-0.35, 0.35]) b.box('stone', 0.18, 0.4, 0.18, { x, y: 0.15, z });
        b.box('planks', 1.25, 0.08, 0.9, { y: 0.38, color: DARK });
        for (let i = 0; i < 9; i++) for (const z of [-0.42, 0.42]) b.box('planks', 0.07, 0.95, 0.04, { x: -0.56 + i * 0.14, y: 0.9, z, color: OLD });
        for (let j = 0; j < 4; j++) b.box('paint', 1.1, 0.19, 0.7, { y: 0.52 + j * 0.2, color: [0.62, 0.4, 0.06] });
        roof(b, 1.25, 0.95, 1.38, 0.45, 0.16, 0.12);
      });
      for (const [x, z] of [[2.6, 0.2], [3.3, 0.9], [2.4, 2.6]]) shock(b, x, z);
      worker(b, 2.0, 0.9, 1.0, 'basket', 5);
    } else { shock(b, 2.8, -1.8); shock(b, 3.2, -0.8); }
  },

  cattle(b, level, c) {
    const big = level === 2;
    M.fence(b, [[-3.9, -3.0], [3.9, -3.0], [3.9, 3.0], [0.9, 3.1]], flat);
    M.fence(b, [[-0.4, 3.1], [-3.9, 3.0], [-3.9, -3.0]], flat);
    if (big) b.at(-1.7, 0, -1.8, 0, () => {
      house(b, null, { w: 3.4, d: 2.1, h: 1.9, rise: 1.15, mat: 'planks', tint: [0.85, 0.5, 0.38], door: null, front: [] });
      b.box('planks', 1.1, 1.3, 0.06, { x: -0.4, y: 0.9, z: 1.08, color: [0.22, 0.17, 0.13] });
      for (const s of [-1, 1]) b.beam('paint', V(-0.95, 0.3, 1.13), V(0.15, 1.5, 1.13), s * 0.028, 0.028, 4, [0.55, 0.5, 0.4]);
      M.window_(b, 0.95, 1.1, 0.4, 0.4);
    });
    else b.at(-2.1, 0, -2.0, 0, () => shed(b, 2.6, 1.6, 1.4, 0.6, true));
    const herd: [number, number, number, number, boolean][] = [[0.9, -0.4, -0.8, 0x6e3418, true], [-1.3, 1.1, 1.9, 0x8a5a30, false], [2.2, 1.6, 0.4, 0xd8cdb4, true], [1.9, -1.9, 2.6, 0x2a1d16, false], [-2.6, 0.2, -0.2, 0x7a4420, true]];
    for (const [x, z, a, col, g] of herd.slice(0, big ? 5 : 3)) cow(b, x, z, a, col, g);
    // trough and hay
    b.box('planks', 1.5, 0.3, 0.5, { x: 2.3, y: 0.2, z: -0.2, color: OLD, ry: 0.2 });
    for (let i = 0; i < (big ? 2 : 1); i++) {
      const x = 2.9 - i * 1.0, z = -2.4;
      b.add('paint', new THREE.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), { x, y: 0.05, z, color: [0.52, 0.34, 0.09] });
      b.beam('planks', V(x, 0.4, z), V(x, 1.05, z), 0.035, 0.03, 5, DARK);
    }
    worker(b, 0.2, 2.2, 2.8, 'hoe', 4);
    if (big) worker(b, -0.6, -1.2, 1.4, 'sack', 6);
    hens(b, c, -2.8, 2.2, 3);
  },

  sawmill(b, level, c) {
    M.sawmill(b, 0, 0, -0.4, 0, level);
    M.logStack(b, -2.6, 0, 1.6, 0.15, 2.0);
    if (level === 2) M.logStack(b, -2.7, 0, -2.2, -0.1, 1.8);
    M.plankStack(b, 0.1, 0, 2.7, 1.45);
    if (level === 2) M.plankStack(b, -1.1, 0, 2.9, 1.6);
    M.sawhorseWithLog(b, -0.3, 0, 1.75, -0.15);
    worker(b, -0.6, 2.2, 2.9, 'saw', 3);
    worker(b, -0.2, 1.2, -0.2, 'saw', 5);
    M.stump(b, 1.4, 0, 2.6, 0.2, 0.25);
    for (let i = 0; i < 40; i++) b.box('planks', 0.08, 0.02, 0.06, { x: -1.0 + c.r() * 2, y: 0.012, z: 1.4 + c.r() * 1.3, ry: c.r() * 6, color: NEW, occlude: false });
  },

  wharf(b, level, c) {
    const len = level === 2 ? 10.5 : 8.0;
    // deck on piles running out from the bank
    for (let z = 0.6; z < len; z += 0.3) b.box('paint', level === 2 ? 2.5 : 1.9, 0.09, 0.26, { x: 0.4 + (c.r() - 0.5) * 0.08, y: 0.16, z, color: c.r() < 0.5 ? [0.3, 0.22, 0.14] : [0.38, 0.29, 0.19] });
    for (let z = 0.7; z < len; z += 1.45) for (const s of [-1, 1]) {
      const x = 0.4 + s * (level === 2 ? 1.2 : 0.92);
      b.add('bark', tube([V(x, -1.3, z), V(x, 0.42, z)], [0.13, 0.11], 7, 1), { color: 0x8a7a64 });
    }
    b.at(-1.9, 0, -1.8, 0.06, () => house(b, c, { w: level === 2 ? 2.8 : 2.0, d: 2.0, h: level === 2 ? 2.5 : 1.7, rise: 0.95, mat: 'planks', tint: [0.9, 0.74, 0.58], door: 0.2, front: level === 2 ? [-0.9, 1.0] : [-0.6] }));
    for (const [x, z] of [[1.2, 1.6], [1.15, 2.1], [-0.3, 3.4]]) cask(b, x, z, 0.2);
    cask(b, 1.6, 0.2); cask(b, 1.8, -0.3);
    for (let i = 0; i < 3; i++) b.box('planks', 0.55, 0.4, 0.45, { x: -0.3, y: 0.41, z: 5.0 + i * 0.55, ry: i * 0.3, color: BOARD });
    M.skiff(b, 2.6, -0.18, level === 2 ? 6.5 : 5.0, 1.5, 0.04);
    if (level === 2) { // loading crane
      const x = 1.35, z = 7.6;
      b.beam('planks', V(x, 0.2, z), V(x, 2.9, z), 0.1, 0.08, 8, DARK);
      b.beam('planks', V(x, 2.6, z), V(x + 1.7, 3.0, z), 0.075, 0.055, 7, DARK);
      b.beam('planks', V(x, 1.4, z), V(x + 0.9, 2.78, z), 0.05, 0.045, 6, DARK);
      b.beam('iron', V(x + 1.65, 2.98, z), V(x + 1.65, 1.4, z), 0.01, 0.01, 4, [0.15, 0.12, 0.1]);
      cask(b, x + 1.65, z, 0.9);
      worker(b, 0.3, 6.6, 0.8, 'sack', 6, 0.2);
    }
    worker(b, 0.3, 2.6, 0.2, 'sack', 1, 0.2);
    worker(b, 2.0, 0.8, -1.8, 'basket', 4);
  },

  flakes(b, level, c) {
    const n = level === 2 ? 3 : 2;
    for (let i = 0; i < n; i++) M.fishFlake(b, -1.3 + (i % 2) * 2.5, 0, -1.6 + i * 1.45, -0.1 + i * 0.07);
    b.at(-2.8, 0, -2.3, 0.3, () => shed(b, 1.5, 1.3, 1.5, 0.6, true));
    // splitting table and salt casks
    b.box('planks', 1.3, 0.08, 0.6, { x: 2.4, y: 0.68, z: 1.4, color: OLD, ry: -0.2 });
    for (const x of [-0.55, 0.55]) b.box('planks', 0.09, 0.66, 0.45, { x: 2.4 + x, y: 0.33, z: 1.4 + x * 0.2, color: DARK });
    worker(b, 2.3, 2.0, 3.1, 'basket', 5);
    cask(b, 3.3, 0.5); cask(b, 3.0, -0.1); cask(b, -2.9, -0.9);
    woman(b, -0.1, -0.2, 0.3, 0x55603a, 'net');
    worker(b, -2.3, 1.7, 1.2, 'basket', 0);
    if (level === 2) M.skiff(b, -2.6, 0.02, 2.9, 0.5, 0.3);
  },

  cooperage(b, level, c) {
    b.at(-1.3, 0, -1.2, 0, () => house(b, c, { w: 2.8, d: 2.3, h: 1.9, rise: 1.1, mat: 'planks', tint: [0.96, 0.82, 0.62], door: 0.4, front: [-0.75], chimney: [-1.1, -0.3], chimneyMat: 'stone' }));
    if (level === 2) b.at(2.1, 0, -1.8, -0.2, () => house(b, null, { w: 2.2, d: 1.8, h: 1.8, rise: 0.9, mat: 'clapboard', tint: 0x8f9a8a as unknown as Tint, door: 0, front: [-0.65, 0.65] }));
    else b.at(2.0, 0, -1.4, -0.2, () => shed(b, 1.9, 1.6, 1.7, 0.65, true));
    // finished casks stacked, one half raised over its fire, stave piles
    const n = level === 2 ? 4 : 3;
    for (let j = 0; j < 2; j++) for (let i = 0; i < n - j; i++) cask(b, -3.3 + i * 0.43 + j * 0.21, 1.1, j * 0.5);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      b.beam('planks', V(0.9 + Math.cos(a) * 0.36, 0.02, 1.3 + Math.sin(a) * 0.36), V(0.9 + Math.cos(a) * 0.24, 0.66, 1.3 + Math.sin(a) * 0.24), 0.045, 0.045, 4, [0.95, 0.72, 0.5]);
    }
    b.add('iron', new THREE.TorusGeometry(0.27, 0.018, 4, 16).rotateX(Math.PI / 2), { x: 0.9, y: 0.56, z: 1.3, color: 0x33302c });
    b.box('ember', 0.2, 0.07, 0.2, { x: 0.9, y: 0.04, z: 1.3, color: 0xff6a18, occlude: false });
    c.smoke.push({ x: 0.9, y: 0.8, z: 1.3 });
    worker(b, 0.35, 1.75, 2.3, 'axe', 3);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) b.box('planks', 0.13, 0.06, 1.0, { x: 2.3 + i * 0.17 + (j % 2) * 0.05, y: 0.04 + j * 0.07, z: 1.4, color: NEW });
    for (let i = 0; i < 3; i++) b.add('iron', new THREE.TorusGeometry(0.25, 0.015, 3, 16), { x: -0.5 + i * 0.1, y: 0.25, z: 0.15, rx: -0.3, color: 0x33302c });
    worker(b, 2.9, 2.3, -2.4, 'saw', 6);
  },
};

export interface State {
  type: BuildingType; level: Level; stage: number; damaged: boolean;
  /** for the tray picture: the outlying fences and heaps are left out so the building fills it */
  portrait?: boolean;
}
/** stage 0..4 is a building under construction, 5 is finished */
export function build(s: State): Made {
  const b = new Builder(M.TILES);
  const c: Ctx = { plants: [], smoke: [], flag: null, r: rng(17 + s.type.length * 31 + s.level * 7 + s.type.charCodeAt(0)) };
  MAKE[s.type](b, s.level, c);
  if (s.stage < 5) {
    const cut = 0.55 + s.stage * 0.55;
    // walls rise first; the roof goes on last and the flags, fires and crops wait
    b.clip((mat, _x, y) => mat !== 'ember' && y < cut + (mat === 'shingle' && s.stage < 4 ? -9 : 0) + (mat === 'folk' ? 9 : 0));
    scaffold(b, cut);
    c.smoke = []; c.flag = null;
    c.plants = c.plants.filter((_, i) => i % 5 <= s.stage);
  }
  if (s.damaged) {
    ruin(b, s.type, c);
    c.flag = null;
    c.plants = c.plants.filter((_, i) => i % 3 === 0).map((p) => ({ ...p, s: p.s * 0.6, shade: 0.16 }));
  }
  if (s.portrait) {
    const w = s.type === 'wharf';
    b.clip((_m, x, _y, z) => Math.abs(x - (w ? 0.4 : 0)) < (w ? 3.2 : 3.0) && z > -2.8 && z < (w ? 6.5 : 2.4));
  }
  return finish(b, c);
}
function finish(b: Builder, c: Ctx): Made {
  const geo = b.bakeOne(SURF) ?? new THREE.BufferGeometry();
  return { geo, plants: c.plants, smoke: c.smoke, flag: c.flag, height: geo.boundingBox?.max.y ?? 1 };
}

function scaffold(b: Builder, h: number) {
  const w = 2.9, d = 2.0, top = h + 0.55;
  for (const x of [-w, 0, w]) for (const z of [-d - 0.7, d - 0.4]) b.beam('planks', V(x, -0.05, z), V(x + 0.03, top, z), 0.065, 0.05, 6, NEW);
  for (const y of [top * 0.45, top * 0.9]) {
    for (const z of [-d - 0.7, d - 0.4]) b.beam('planks', V(-w - 0.2, y, z), V(w + 0.2, y, z), 0.045, 0.045, 5, BOARD);
    for (const x of [-w, w]) b.beam('planks', V(x, y, -d - 0.7), V(x, y, d - 0.4), 0.045, 0.045, 5, BOARD);
  }
  b.box('planks', w * 2, 0.08, 0.45, { y: top * 0.47, z: d - 0.4, color: NEW });
  b.beam('planks', V(-w, 0, d - 0.4), V(0, top * 0.45, d - 0.4), 0.035, 0.035, 4, BOARD);
  b.beam('planks', V(w, 0, d - 0.4), V(0, top * 0.45, d - 0.4), 0.035, 0.035, 4, BOARD);
  for (const s of [-0.2, 0.2]) b.beam('planks', V(1.4 + s, 0, d + 0.6), V(1.4 + s, top * 0.55, d - 0.3), 0.035, 0.035, 4, OLD);
  for (let i = 1; i < 6; i++) b.beam('planks', V(1.2, (top * 0.55 * i) / 6, d + 0.6 - (0.9 * i) / 6), V(1.6, (top * 0.55 * i) / 6, d + 0.6 - (0.9 * i) / 6), 0.025, 0.025, 4, OLD);
  M.plankStack(b, -2.0, 0, 2.5, 1.5);
  M.sawhorseWithLog(b, 0.2, 0, 2.8, 0.1);
  worker(b, 0.0, 2.3, 3.0, 'saw', 2);
  worker(b, -0.9, d - 0.4, 0.2, 'axe', 0, top * 0.47 + 0.04);
}

/** burned out: roof gone, jagged charred walls, bare rafters, the chimney left standing, embers */
function ruin(b: Builder, type: BuildingType, c: Ctx) {
  const open = type === 'corn' || type === 'cattle' || type === 'muster' || type === 'flakes';
  const jag = (x: number, z: number) => 0.85 + 0.75 * Math.abs(Math.sin(x * 1.7 + z * 2.3));
  b.clip((mat, x, y, z) => mat !== 'shingle' && mat !== 'ember' && mat !== 'folk' && mat !== 'cloth' && y < jag(x, z));
  b.darken((x, y, z) => { const n = Math.abs(Math.sin(x * 5.1 + y * 3.7) * Math.sin(z * 4.3 - y * 2)); const k = 0.1 + n * 0.3; return [k * 1.05, k * 0.92, k * 0.85]; });
  const beam: Tint = [0.09, 0.07, 0.055];
  if (!open) {
    for (const x of [-1.9, -0.7, 0.5, 1.7]) {
      for (const z of [-2.0, 0.3]) b.beam('planks', V(x, 0, z), V(x, 1.5 + c.r() * 0.9, z), 0.09, 0.07, 6, beam);
      if (c.r() < 0.75) b.beam('planks', V(x, 1.9, 0.3), V(x, 3.0 - c.r() * 0.7, -0.85), 0.07, 0.06, 5, beam);
      b.beam('planks', V(x, 1.9, -2.0), V(x, 2.9 - c.r(), -0.95), 0.07, 0.06, 5, beam);
    }
    b.beam('planks', V(-1.9, 2.75, -0.9), V(0.9, 2.6, -0.9), 0.08, 0.07, 6, beam);
    b.beam('planks', V(2.0, 0.1, 0.9), V(-0.2, 1.3, -0.8), 0.1, 0.08, 6, beam);
    M.chimney(b, 1.1, 0, 3.7, -1.3, 0.62, 0.5);
  }
  for (let i = 0; i < 18; i++) M.rock(b, (c.r() - 0.5) * 4.4, 0, (c.r() - 0.55) * 3.4, 0.09 + c.r() * 0.16, i % 3 ? [0.14, 0.12, 0.1] : [0.5, 0.47, 0.42]);
  for (let i = 0; i < 16; i++) b.box('ember', 0.1 + c.r() * 0.14, 0.06, 0.09, { x: (c.r() - 0.5) * 3.4, y: 0.06 + c.r() * 0.1, z: (c.r() - 0.4) * 2.8, ry: c.r() * 6, color: i % 3 ? 0xff5a0c : 0xffa31e, occlude: false });
  for (let i = 0; i < 3; i++) b.beam('planks', V(-1.8 + i * 1.3, 0.1, 1.2), V(-0.9 + i * 1.3, 0.25, 0.7), 0.07, 0.05, 5, beam);
  c.smoke = [{ x: -0.6, y: 0.8, z: -0.4 }, { x: 1.0, y: 1.0, z: -0.9 }, { x: -1.6, y: 0.5, z: 0.3 }];
}

/** staked out and waiting, with the first work begun */
export function buildEmpty(kind: PlotKind, seed: number): Made {
  const b = new Builder(M.TILES);
  const c: Ctx = { plants: [], smoke: [], flag: null, r: rng(900 + seed) };
  const w = 2.6, d = 2.0;
  const pts: [number, number][] = [[-w, -d], [w, -d], [w, d], [-w, d]];
  for (let i = 0; i < 4; i++) {
    const [x, z] = pts[i], [nx, nz] = pts[(i + 1) % 4];
    b.box('planks', 0.11, 0.85, 0.11, { x, y: 0.38, z, color: NEW, ry: 0.4 });
    const mid = V((x + nx) / 2, 0.52, (z + nz) / 2);
    b.beam('paint', V(x, 0.7, z), mid, 0.014, 0.014, 3, [0.8, 0.76, 0.6]);
    b.beam('paint', mid, V(nx, 0.7, nz), 0.014, 0.014, 3, [0.8, 0.76, 0.6]);
  }
  b.add('cloth', new THREE.CircleGeometry(0.25, 3), { x: w + 0.2, y: 0.74, z: d, color: 0x9c2a1c });
  if (kind === 'green') {
    M.stump(b, -1.3, 0, 0.3, 0.3, 0.34); M.stump(b, 1.6, 0, -0.9, 0.22, 0.26); M.stump(b, 0.2, 0, 1.2, 0.18, 0.2);
    M.logStack(b, 0.5, 0, -0.5, 0.2, 1.7);
    for (const [x, z] of [[-0.9, -1.2], [1.6, 0.9], [-1.9, 1.3]]) M.rock(b, x, 0, z, 0.2);
    worker(b, -1.0, 0.7, -2.4, 'axe', 2);
  } else if (kind === 'field') {
    for (const [x, z] of [[-1.6, -1.1], [0.9, -0.8], [1.8, 1.0], [-0.4, 1.3]]) M.stump(b, x, 0, z, 0.17 + c.r() * 0.1, 0.22);
    for (let i = 0; i < 14; i++) M.rock(b, -2.0 + c.r() * 0.9, i > 9 ? 0.14 : 0, -0.2 + c.r() * 0.8, 0.12 + c.r() * 0.1);
    worker(b, 0.2, 0.1, 1.2, 'hoe', 4);
    M.fence(b, [[-2.9, -2.4], [0.4, -2.5]], flat);
  } else if (kind === 'stream') {
    for (let i = 0; i < 18; i++) M.rock(b, -1.4 + c.r() * 1.3, i > 12 ? 0.2 : 0, -0.6 + c.r(), 0.17 + c.r() * 0.1);
    M.plankStack(b, 1.0, 0, 0.2, 1.5); M.sawhorseWithLog(b, 0.2, 0, 1.3, -0.2);
    worker(b, 0.3, 1.8, 3.0, 'saw', 3);
  } else {
    M.skiff(b, -0.7, 0.02, 0.3, 0.6, 0.35);
    cask(b, 1.4, 0.8); cask(b, 1.7, 0.4);
    b.beam('bark', V(-1.6, 0.13, 1.4), V(1.2, 0.2, 1.7), 0.13, 0.1, 8, [1.3, 1.25, 1.15]);
    worker(b, 0.7, -0.4, -0.8, 'net', 5);
  }
  return finish(b, c);
}

/** field wall and cover for the three lanes of the battlefield */
export function buildStretch(points: { x: number; z: number; kind: 'wall' | 'brush' | 'wind' | 'rocks' }[], y: (x: number, z: number) => number, seed: number): THREE.BufferGeometry | null {
  const b = new Builder(M.TILES);
  const r = rng(seed);
  for (const p of points) {
    const gy = y(p.x, p.z);
    if (p.kind === 'wall') { // piled stone with rails laid along the top
      for (let i = 0; i < 60; i++) { const t = i % 30, layer = i < 30 ? 0 : 1; M.rock(b, p.x - 4.4 + t * 0.3 + (r() - 0.5) * 0.12 + layer * 0.14, y(p.x - 4.4 + t * 0.3, p.z) + layer * 0.22 - 0.02, p.z + (r() - 0.5) * 0.2, 0.21 + r() * 0.11); }
      for (let x = -4.4; x < 4.6; x += 1.5) {
        for (const s of [-0.18, 0.18]) b.beam('planks', V(p.x + x + s, gy, p.z - 0.12), V(p.x + x - s, gy + 0.95, p.z + 0.02), 0.045, 0.035, 5, OLD);
        for (const h of [0.72, 0.98]) b.beam('planks', V(p.x + x, gy + h + r() * 0.06, p.z), V(p.x + x + 1.5, gy + h + r() * 0.06, p.z), 0.06, 0.055, 6, OLD);
      }
    } else if (p.kind === 'wind') {
      for (let i = 0; i < 3; i++) b.add('bark', tube([V(p.x - 1.5 + r(), gy + 0.18 + i * 0.16, p.z - 0.3 + i * 0.3), V(p.x + 1.4 + r() * 0.4, gy + 0.2 + i * 0.1, p.z + 0.4 - i * 0.35)], [0.22, 0.13], 8, 1), { color: 0x8a7660 });
      M.stump(b, p.x - 1.9, gy, p.z - 0.2, 0.34, 0.5);
      for (let i = 0; i < 9; i++) b.beam('planks', V(p.x + 1.3, gy + 0.3, p.z), V(p.x + 1.3 + (r() - 0.3) * 1.2, gy + 0.3 + r() * 0.8, p.z + (r() - 0.5) * 1.2), 0.04, 0.008, 4, DARK);
    } else if (p.kind === 'rocks') {
      for (let i = 0; i < 6; i++) M.rock(b, p.x + (r() - 0.5) * 2.4, gy - 0.06, p.z + (r() - 0.5) * 1.2, 0.2 + r() * r() * 0.6);
    } else {
      M.stump(b, p.x - 0.8, gy, p.z + 0.4, 0.3, 0.4); M.stump(b, p.x + 1.0, gy, p.z - 0.3, 0.22, 0.3);
      M.logStack(b, p.x, gy, p.z - 0.2, 0.3, 1.5);
      for (let i = 0; i < 24; i++) { const x = p.x + (r() - 0.5) * 2.2, z = p.z + (r() - 0.5) * 1.3; b.beam('planks', V(x, gy, z), V(x + (r() - 0.5) * 0.8, gy + 0.25 + r() * 0.4, z + (r() - 0.5) * 0.8), 0.025, 0.006, 4, DARK); }
    }
  }
  return b.bakeOne(SURF);
}
