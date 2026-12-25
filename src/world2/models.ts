// Buildings and yard things, put together the way carpenters did: foundation, frame, weather boards,
// window reveals, rafters, sagging ridges, chimney caps.
import * as THREE from 'three';
import { Builder, tube, type Tint } from './geo';
import { rng } from './noise';

export const TILES: Record<string, number> = { shingle: 2.0, clapboard: 1.7, logs: 1.8, planks: 1.6, brick: 1.3, stone: 1.6, bark: 1.0, paint: 1, glass: 1, iron: 1, cloth: 1, folk: 1 };
const PAINT = 0xc9bb98, DARKWOOD: Tint = [0.42, 0.36, 0.32], OLDWOOD: Tint = [0.62, 0.6, 0.58], NEWWOOD: Tint = [1.25, 1.15, 0.95];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const r = rng(505);

/** triangle wall under a roof end, facing +x of the local frame */
export function gable(b: Builder, mat: string, x: number, y: number, depth: number, rise: number, face: 1 | -1, color?: Tint) {
  const rows = 6, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const tile = b.tile(mat);
  const start: number[] = [], count: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const f = j / rows, half = (depth / 2) * (1 - f), n = Math.max(1, rows - j);
    start.push(pos.length / 3); count.push(n);
    for (let i = 0; i <= n; i++) {
      const z = half ? -half + (2 * half * i) / n : 0;
      pos.push(x, y + rise * f, z); nor.push(face, 0, 0); uv.push((-face * z) / tile, (y + rise * f) / tile);
    }
  }
  for (let j = 0; j < rows; j++) {
    const a = start[j], an = count[j], c = start[j + 1], cn = j + 1 === rows ? 0 : count[j + 1];
    let i = 0, k = 0;
    while (i < an || k < cn) {
      const advLow = k >= cn || (i < an && (i + 1) / an <= (k + 1) / Math.max(1, cn));
      const tri = advLow ? [a + i, a + i + 1, c + k] : [a + i, c + k + 1, c + k];
      if (advLow) i++; else k++;
      if (face > 0) idx.push(tri[0], tri[2], tri[1]); else idx.push(tri[0], tri[1], tri[2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  b.add(mat, g, { color });
}

/** gable roof with the ridge along x: two sagging slabs, barge boards, rafter tails, ridge board */
export function roof(b: Builder, W: number, D: number, H: number, R: number, over = 0.34, endOver = 0.3, color?: Tint, mat = 'shingle') {
  const slope = R / (D / 2), th = Math.atan(slope);
  const run = D / 2 + over, L = run / Math.cos(th), T = 0.11, w = W + endOver * 2;
  const sagAmt = 0.02 * W;
  const sag = (x: number, z: number) => sagAmt * Math.max(0, 1 - ((2 * x) / w) ** 2) * (0.5 - z / L);
  for (const side of [0, Math.PI]) {
    b.at(0, 0, 0, side, () => {
      const y = H + R - slope * (run / 2) + T / 2 + 0.02;
      b.box(mat, w, T, L, { y, z: run / 2, rx: th, seg: 0.45, bevel: 0.025, color, deform: (v) => { v.y -= sag(v.x, v.z); v.y += (r() - 0.5) * 0.012; } });
      // eave edge and barge boards
      b.box('planks', w, 0.075, 0.07, { y: H + R - slope * run - 0.015, z: run + 0.005, rx: th, color: DARKWOOD, occlude: false });
      for (const ex of [-w / 2 + 0.035, w / 2 - 0.035]) b.box('planks', 0.085, 0.15, L, { x: ex, y: y - 0.035, z: run / 2, rx: th, color: DARKWOOD, occlude: false, seg: 0.4, deform: (v) => { v.y -= sag(ex, v.z); } });
      // rafter tails
      const n = Math.floor(W / 0.42);
      for (let i = 0; i <= n; i++) b.box('planks', 0.09, 0.11, over + 0.1, { x: -W / 2 + 0.06 + (i * (W - 0.12)) / n, y: H - slope * over * 0.45 - 0.03, z: D / 2 + over * 0.45, rx: th, color: OLDWOOD, occlude: false });
    });
  }
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const x0 = -w / 2 + (i * w) / segs, x1 = x0 + w / segs;
    const y0 = H + R + T + 0.03 - sag(x0, -L / 2), y1 = H + R + T + 0.03 - sag(x1, -L / 2);
    b.box('planks', Math.hypot(x1 - x0, y1 - y0) + 0.03, 0.09, 0.19, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, rz: Math.atan2(y1 - y0, x1 - x0), color: OLDWOOD, turn: true, occlude: false });
  }
}

/** a window in a wall that faces +z at z = 0 */
export function window_(b: Builder, x: number, y: number, w: number, h: number, shutters = false, trim: number = PAINT) {
  b.box('glass', w, h, 0.03, { x, y, z: 0.012, color: 0x34465a, occlude: false, bevel: 0.004 });
  const f = 0.07;
  for (const s of [-1, 1]) b.box('paint', f, h + f * 2, 0.1, { x: x + s * (w / 2 + f / 2), y, z: 0.05, color: trim });
  b.box('paint', w + f * 2 + 0.08, 0.08, 0.14, { x, y: y + h / 2 + 0.045, z: 0.06, color: trim });
  b.box('paint', w + f * 2 + 0.05, 0.065, 0.17, { x, y: y - h / 2 - 0.035, z: 0.075, color: trim });
  b.box('paint', 0.026, h, 0.035, { x, y, z: 0.04, color: trim, occlude: false, bevel: 0.004 });
  for (const t of [-h / 6, h / 6]) b.box('paint', w, 0.022, 0.035, { x, y: y + t, z: 0.04, color: trim, occlude: false, bevel: 0.004 });
  if (shutters) for (const s of [-1, 1]) {
    b.box('planks', w * 0.55, h + 0.06, 0.05, { x: x + s * (w / 2 + f + w * 0.29), y, z: 0.045, color: [0.45, 0.42, 0.36] });
    for (const t of [-h * 0.3, h * 0.3]) b.box('iron', w * 0.5, 0.025, 0.015, { x: x + s * (w / 2 + f + w * 0.29), y: y + t, z: 0.078, color: 0x22201e, occlude: false });
  }
}

export function door(b: Builder, x: number, w: number, h: number, y0: number, hood = true) {
  b.box('planks', w, h, 0.05, { x, y: y0 + h / 2, z: 0.02, color: [0.5, 0.34, 0.24] });
  for (const s of [-1, 1]) b.box('paint', 0.1, h + 0.08, 0.14, { x: x + s * (w / 2 + 0.05), y: y0 + h / 2 + 0.02, z: 0.07, color: PAINT });
  b.box('paint', w + 0.32, 0.12, 0.17, { x, y: y0 + h + 0.09, z: 0.08, color: PAINT });
  if (hood) b.box('shingle', w + 0.5, 0.05, 0.34, { x, y: y0 + h + 0.27, z: 0.14, rx: 0.5 });
  for (const t of [0.25, 0.72]) b.box('iron', w * 0.62, 0.035, 0.02, { x: x - w * 0.14, y: y0 + h * t, z: 0.055, color: 0x1d1b1a, occlude: false });
  b.box('iron', 0.045, 0.09, 0.045, { x: x + w * 0.32, y: y0 + h * 0.48, z: 0.065, color: 0x2a2724, occlude: false });
  b.box('stone', w + 0.45, 0.12, 0.42, { x, y: 0.06, z: 0.25, bevel: 0.04 });
  b.box('stone', w + 0.2, 0.12, 0.26, { x, y: 0.17, z: 0.16, bevel: 0.04 });
}

export function chimney(b: Builder, x: number, y0: number, y1: number, z: number, w = 0.62, d = 0.5, mat = 'brick') {
  b.box(mat, w, y1 - y0, d, { x, y: (y0 + y1) / 2, z, seg: 0.25 });
  b.box(mat, w + 0.1, 0.09, d + 0.1, { x, y: y1 - 0.17, z });
  b.box(mat, w + 0.17, 0.09, d + 0.17, { x, y: y1 + 0.02, z });
  b.box('stone', w + 0.06, 0.07, d + 0.06, { x, y: y1 + 0.1, z, color: 0x9a948c });
  b.box('iron', w * 0.62, 0.02, d * 0.62, { x, y: y1 + 0.14, z, color: 0x0b0908, occlude: false });
}

export function barrel(b: Builder, x: number, y: number, z: number, h = 0.5, rad = 0.18, tilt = 0) {
  b.at(x, y, z, r() * 6, () => {
    const pts = [V(0, 0, 0), V(0, h * 0.22, 0), V(0, h * 0.5, 0), V(0, h * 0.78, 0), V(0, h, 0)];
    b.add('planks', tube(pts, [rad * 0.82, rad * 0.97, rad * 1.04, rad * 0.97, rad * 0.82], 12, 0.8), { color: [0.75, 0.62, 0.5], rz: tilt });
    for (const [f, k] of [[0.12, 0.93], [0.34, 1.035], [0.66, 1.035], [0.88, 0.93]]) b.add('iron', new THREE.TorusGeometry(rad * k, 0.013, 3, 12).rotateX(Math.PI / 2), { y: h * f, color: 0x33302c });
  });
  b.occlude(rad * 1.8, h, rad * 1.8, { x, y: y + h / 2, z });
}

export function sack(b: Builder, x: number, y: number, z: number, s = 1) {
  const g = new THREE.SphereGeometry(0.17 * s, 10, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const vy = p.getY(i) / (0.17 * s);
    const sq = vy < -0.6 ? 0.6 : 1;
    p.setXYZ(i, p.getX(i) * (vy > 0.7 ? 0.45 : 1) * 1.05, p.getY(i) * sq * 1.15, p.getZ(i) * (vy > 0.7 ? 0.45 : 1) * 0.85);
  }
  g.computeVertexNormals();
  b.add('cloth', g, { x, y: y + 0.13 * s, z, ry: r() * 6, color: 0x9c845c });
}

/** split or sawn firewood stacked along x, ends facing +z */
export function woodpile(b: Builder, x: number, y: number, z: number, ry: number, len = 1.8, rows = 4) {
  b.at(x, y, z, ry, () => {
    const rad = 0.095;
    for (let j = 0; j < rows; j++) {
      const n = Math.floor(len / (rad * 2.05)) - (j % 2);
      for (let i = 0; i < n; i++) {
        const px = -len / 2 + rad + (j % 2) * rad + i * rad * 2.05, py = rad + j * rad * 1.78, rr = rad * (0.82 + r() * 0.3), dz = (r() - 0.5) * 0.09;
        b.add('bark', tube([V(px, py, -0.3 + dz), V(px, py, 0.3 + dz)], [rr, rr], 6, 1.0, false));
        const tone = 0.85 + r() * 0.4;
        for (const [ez, ryy] of [[0.3, 0]] as const) {
          b.add('planks', new THREE.CircleGeometry(rr * 0.97, 6), { x: px, y: py, z: ez + dz, ry: ryy, color: [1.35 * tone, 1.1 * tone, 0.8 * tone] });
          b.add('planks', new THREE.RingGeometry(rr * 0.42, rr * 0.52, 6), { x: px, y: py, z: ez + dz + (ryy ? -0.002 : 0.002), ry: ryy, color: [0.8, 0.6, 0.4] });
        }
      }
    }
    for (const s of [-1, 1]) b.box('planks', 0.07, rows * 0.19 + 0.12, 0.07, { x: s * (len / 2 + 0.05), y: (rows * 0.19 + 0.12) / 2, color: DARKWOOD });
    b.occlude(len, rows * 0.17, 0.55, { y: rows * 0.085 });
  });
}

export function homestead(b: Builder, x: number, y: number, z: number, ry: number, level = 2) {
  b.at(x, y, z, ry, () => {
    const big = level === 2;
    const W = big ? 4.5 : 3.6, D = big ? 3.1 : 2.8, F = 0.3, H = big ? 2.35 : 2.0, R = big ? 1.55 : 1.45;
    b.box('stone', W + 0.12, F + 0.2, D + 0.12, { y: F / 2 - 0.1, bevel: 0.05, seg: 0.3 });
    b.box('clapboard', W, H - F, D, { y: (H + F) / 2, seg: 0.28, bevel: 0.01 });
    for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box('paint', 0.15, H - F, 0.15, { x: cx * (W / 2 - 0.035), y: (H + F) / 2, z: cz * (D / 2 - 0.035), color: PAINT });
    b.box('paint', W + 0.06, 0.1, D + 0.06, { y: F + 0.03, color: 0x8d7f66, occlude: false });
    b.box('paint', W + 0.04, 0.16, D + 0.04, { y: H - 0.08, color: PAINT, occlude: false });
    gable(b, 'clapboard', W / 2, H, D, R, 1);
    gable(b, 'clapboard', -W / 2, H, D, R, -1);
    roof(b, W, D, H, R);
    if (big) chimney(b, 0.5, H + 0.6, H + R + 0.85, -0.15, 0.66, 0.54);
    else chimney(b, -W / 2 - 0.2, 0, H + R + 0.7, -0.1, 0.55, 0.85, 'stone');
    // front
    b.at(0, 0, D / 2, 0, () => {
      door(b, -0.45, 0.72, big ? 1.45 : 1.3, F);
      if (big) {
        window_(b, -1.65, 1.32, 0.56, 0.78, true);
        window_(b, 0.72, 1.32, 0.56, 0.78, false);
        window_(b, 1.66, 1.32, 0.56, 0.78, false);
      } else window_(b, 0.85, 1.12, 0.46, 0.6, true);
    });
    for (const s of [1, -1]) b.at((s * W) / 2, 0, 0, (s * Math.PI) / 2, () => {
      if (big) { window_(b, -0.55, 1.32, 0.52, 0.72); window_(b, 0.6, 1.32, 0.52, 0.72); window_(b, 0, H + 0.55, 0.42, 0.52); }
      else if (s > 0) window_(b, 0.2, 1.12, 0.44, 0.56);
    });
    // lean-to shed on the east end, plank walls under a single slope
    if (big) b.at(W / 2 + 0.72, 0, -0.45, 0, () => {
      b.box('planks', 1.4, 1.45, 2.1, { y: 0.72, color: OLDWOOD, seg: 0.3 });
      b.box('shingle', 1.78, 0.09, 2.5, { x: 0.08, y: 1.66, rz: -0.34, seg: 0.3, color: [0.86, 0.88, 0.82] });
      b.box('planks', 0.62, 1.05, 0.04, { y: 0.54, z: 1.065, color: DARKWOOD });
    });
    // things by the walls
    barrel(b, -W / 2 + 0.1, 0, D / 2 + 0.3, 0.6, 0.21);
    b.box('planks', 0.95, 0.06, 0.28, { x: 1.2, y: 0.36, z: D / 2 + 0.3, color: OLDWOOD });
    for (const s of [-0.38, 0.38]) b.box('planks', 0.06, 0.34, 0.24, { x: 1.2 + s, y: 0.17, z: D / 2 + 0.3, color: DARKWOOD });
    for (let i = 0; i < 5; i++) b.box('cloth', 0.07, 0.24 + r() * 0.08, 0.05, { x: 1.95 + i * 0.09 - 0.2, y: 1.95 - r() * 0.05, z: D / 2 + 0.1, color: i % 2 ? 0x6f7444 : 0x9a7a3c, rz: (r() - 0.5) * 0.4 });
    // ladder left against the eaves
    b.at(-W / 2 - 0.34, 0, 0.55, 0, () => {
      for (const s of [-0.19, 0.19]) b.beam('planks', V(-0.5, 0, s), V(0.14, H + 0.2, s), 0.032, 0.03, 5, NEWWOOD);
      for (let i = 1; i < 9; i++) { const f = i / 9.5; b.beam('planks', V(-0.5 + 0.64 * f, (H + 0.2) * f, -0.19), V(-0.5 + 0.64 * f, (H + 0.2) * f, 0.19), 0.019, 0.019, 4, NEWWOOD); }
    });
  });
}

export function garrison(b: Builder, x: number, y: number, z: number, ry: number, level = 2) {
  b.at(x, y, z, ry, () => {
    if (level === 2) b.at(2.05, 0, 1.75, 0, () => {
      // the swivel gun on its post behind a log breastwork
      for (let i = 0; i < 3; i++) b.add('bark', tube([V(-0.6, 0.14 + i * 0.22, 0.45), V(0.6, 0.14 + i * 0.22, 0.45)], [0.12, 0.12], 8, 1.0));
      b.box('planks', 0.16, 0.95, 0.16, { y: 0.47, color: DARKWOOD });
      b.add('iron', tube([V(0, 1.02, -0.3), V(0, 1.06, 0.35), V(0, 1.09, 0.72)], [0.13, 0.1, 0.075], 10, 1), { color: 0x3a3a40 });
      b.add('iron', new THREE.TorusGeometry(0.085, 0.022, 5, 10), { y: 1.09, z: 0.7, color: 0x2c2c31 });
      for (let i = 0; i < 5; i++) b.add('iron', new THREE.SphereGeometry(0.065, 8, 6), { x: 0.3 + (i % 3) * 0.13, y: 0.065 + (i > 2 ? 0.11 : 0), z: 0.1, color: 0x26262a });
      barrel(b, -0.45, 0, 0.05, 0.4, 0.15);
    });
    const W = 3.7, D = 3.0, H1 = 1.95, H2 = 1.5, O = 0.34, R = 1.35;
    b.box('stone', W + 0.16, 0.45, D + 0.16, { y: 0.05, bevel: 0.06, seg: 0.3 });
    b.box('logs', W, H1 - 0.26, D, { y: (H1 + 0.26) / 2, seg: 0.28 });
    const W2 = W + O * 2, D2 = D + O * 2, top = H1 + H2;
    b.box('logs', W2, H2, D2, { y: H1 + H2 / 2, seg: 0.28 });
    b.box('planks', W2 + 0.06, 0.14, D2 + 0.06, { y: H1 + 0.02, color: DARKWOOD });
    // joist ends carrying the overhang
    for (let i = 0; i < 9; i++) {
      const px = -W2 / 2 + 0.12 + (i * (W2 - 0.24)) / 8;
      for (const s of [-1, 1]) b.box('planks', 0.13, 0.15, O + 0.12, { x: px, y: H1 - 0.11, z: s * (D / 2 + O / 2), color: DARKWOOD });
    }
    for (let i = 0; i < 6; i++) {
      const pz = -D2 / 2 + 0.2 + (i * (D2 - 0.4)) / 5;
      for (const s of [-1, 1]) b.box('planks', O + 0.12, 0.15, 0.13, { x: s * (W / 2 + O / 2), y: H1 - 0.11, z: pz, color: DARKWOOD });
    }
    // dovetailed corner ends
    for (const [w, d, y0, y1] of [[W, D, 0.27, H1], [W2, D2, H1 + 0.08, top]]) {
      let k = 0;
      for (let yy = y0; yy < y1 - 0.1; yy += 0.3, k++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const alt = (k + (sx > 0 ? 1 : 0)) % 2;
        b.box('planks', alt ? 0.36 : 0.16, 0.26, alt ? 0.16 : 0.36, { x: sx * (w / 2 - (alt ? 0.14 : 0.04)), y: yy + 0.15, z: sz * (d / 2 - (alt ? 0.04 : 0.14)), color: [0.42, 0.32, 0.26], occlude: false });
      }
    }
    gable(b, 'planks', W2 / 2, top, D2, R, 1, [0.55, 0.5, 0.46]);
    gable(b, 'planks', -W2 / 2, top, D2, R, -1, [0.55, 0.5, 0.46]);
    roof(b, W2, D2, top, R, 0.3, 0.24, [0.74, 0.76, 0.76]);
    chimney(b, -0.9, top + 0.5, top + R + 0.7, 0, 0.7, 0.58, 'stone');
    b.at(0, 0, D / 2, 0, () => {
      door(b, -0.3, 0.76, 1.3, 0.26, false);
      window_(b, 1.05, 1.15, 0.36, 0.42, true, 0x8a7a62);
      for (const px of [-1.4, 0.45]) b.box('iron', 0.09, 0.22, 0.03, { x: px, y: 1.25, z: 0.012, color: 0x080605, occlude: false });
    });
    b.at(0, 0, D2 / 2, 0, () => {
      window_(b, -1.05, H1 + 0.72, 0.4, 0.48, true, 0x8a7a62);
      window_(b, 1.05, H1 + 0.72, 0.4, 0.48, true, 0x8a7a62);
      for (const px of [-1.95, -0.2, 0.25, 1.95]) b.box('iron', 0.09, 0.2, 0.03, { x: px, y: H1 + 0.7, z: 0.012, color: 0x080605, occlude: false });
    });
    for (const s of [1, -1]) b.at((s * W2) / 2, 0, 0, (s * Math.PI) / 2, () => {
      window_(b, 0, H1 + 0.72, 0.4, 0.48, false, 0x8a7a62);
      for (const px of [-1.1, 1.1]) b.box('iron', 0.09, 0.2, 0.03, { x: px, y: H1 + 0.7, z: 0.012, color: 0x080605, occlude: false });
    });
    woodpile(b, -W / 2 - 0.42, 0, 0.1, -Math.PI / 2, 1.7, level === 2 ? 5 : 3);
    barrel(b, 0.75, 0, D / 2 + 0.36, 0.55, 0.19);
    barrel(b, 1.16, 0, D / 2 + 0.3, 0.46, 0.17);
  });
}

/** post and two rails along a line */
export function fence(b: Builder, pts: [number, number][], height: (x: number, z: number) => number) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 0.85));
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n, y = height(x, z);
      b.beam('planks', V(x, y - 0.1, z), V(x + (r() - 0.5) * 0.06, y + 0.66 + r() * 0.09, z + (r() - 0.5) * 0.06), 0.062, 0.048, 6, OLDWOOD);
      if (k < n) {
        const x2 = ax + ((bx - ax) * (k + 1)) / n, z2 = az + ((bz - az) * (k + 1)) / n, y2 = height(x2, z2);
        for (const h of [0.29, 0.54]) b.beam('planks', V(x, y + h + (r() - 0.5) * 0.07, z), V(x2, y2 + h + (r() - 0.5) * 0.07, z2), 0.034, 0.03, 5, [0.82, 0.76, 0.68]);
      }
    }
  }
}

export function wheel(b: Builder, x: number, y: number, z: number, rad: number, thick: number, spokes: number, mat = 'planks') {
  b.add(mat, new THREE.TorusGeometry(rad, thick, 4, 18).rotateY(Math.PI / 2), { x, y, z, color: DARKWOOD });
  b.add('iron', new THREE.TorusGeometry(rad + thick * 0.8, thick * 0.35, 3, 18).rotateY(Math.PI / 2), { x, y, z, color: 0x35302b });
  b.add(mat, new THREE.CylinderGeometry(rad * 0.18, rad * 0.18, thick * 4, 10).rotateZ(Math.PI / 2), { x, y, z, color: DARKWOOD });
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    b.beam(mat, V(x, y, z), V(x, y + Math.sin(a) * rad, z + Math.cos(a) * rad), thick * 0.6, thick * 0.5, 5, OLDWOOD);
  }
}

export function cart(b: Builder, x: number, y: number, z: number, ry: number) {
  b.at(x, y, z, ry, () => {
    b.box('planks', 1.02, 0.08, 1.5, { y: 0.5, color: OLDWOOD, turn: false });
    for (const s of [-1, 1]) {
      b.box('planks', 0.06, 0.3, 1.5, { x: s * 0.51, y: 0.68, color: [0.8, 0.66, 0.5], turn: true });
      b.box('planks', 0.08, 0.07, 1.6, { x: s * 0.51, y: 0.85, color: DARKWOOD, turn: true });
      for (const pz of [-0.66, 0, 0.66]) b.box('planks', 0.09, 0.42, 0.07, { x: s * 0.55, y: 0.67, z: pz, color: DARKWOOD });
      wheel(b, s * 0.68, 0.45, -0.1, 0.42, 0.045, 10);
      b.beam('planks', V(s * 0.36, 0.48, 0.7), V(s * 0.3, 0.12, 1.85), 0.045, 0.035, 6, OLDWOOD);
    }
    b.box('planks', 1.02, 0.3, 0.06, { y: 0.68, z: -0.74, color: OLDWOOD });
    sack(b, -0.22, 0.52, -0.42, 1.25); sack(b, 0.24, 0.52, -0.3, 1.1); sack(b, 0.02, 0.72, -0.38, 1.0);
    barrel(b, 0.14, 0.54, 0.3, 0.48, 0.19);
  });
}

export function stump(b: Builder, x: number, y: number, z: number, rad = 0.2, h = 0.3) {
  b.add('bark', tube([V(x, y - 0.05, z), V(x, y + h * 0.3, z), V(x, y + h, z)], [rad * 1.35, rad * 1.02, rad], 10, 1.0, false));
  b.add('planks', new THREE.CircleGeometry(rad, 10).rotateX(-Math.PI / 2), { x, y: y + h, z, color: [1.3, 1.05, 0.75] });
}

export function logStack(b: Builder, x: number, y: number, z: number, ry: number, len: number) {
  b.at(x, y, z, ry, () => {
    let k = 0;
    for (const [n, h] of [[4, 0.17], [3, 0.46], [2, 0.75]]) for (let i = 0; i < n; i++, k++) {
      const pz = (i - (n - 1) / 2) * 0.34, rr = 0.165 + (k % 3) * 0.012, dx = (r() - 0.5) * 0.3;
      b.add('bark', tube([V(-len / 2 + dx, h, pz), V(len / 2 + dx, h, pz)], [rr, rr * 0.93], 9, 1.0, false));
      for (const s of [-1, 1]) {
        const cx = (s * len) / 2 + dx, cr = s > 0 ? rr * 0.93 : rr;
        b.add('planks', new THREE.CircleGeometry(cr, 9), { x: cx, y: h, z: pz, ry: (s * Math.PI) / 2, color: [1.35, 1.1, 0.78] });
        b.add('planks', new THREE.RingGeometry(cr * 0.45, cr * 0.55, 9), { x: cx + s * 0.003, y: h, z: pz, ry: (s * Math.PI) / 2, color: [0.85, 0.65, 0.42] });
      }
    }
    b.occlude(len, 0.7, 1.2, { y: 0.35 });
  });
}

/** open-sided saw shed on stone piers, its wheel turning in the stream on the +x side */
export function sawmill(b: Builder, x: number, y: number, z: number, ry: number, level = 2) {
  b.at(x, y, z, ry, () => {
    const W = 2.3, D = 3.0, F = 0.35, H = 2.2;
    for (const px of [-W / 2, W / 2]) for (const pz of [-D / 2, 0, D / 2]) {
      b.box('stone', 0.42, F + 0.8, 0.42, { x: px, y: F / 2 - 0.4, z: pz, bevel: 0.08 });
      b.box('planks', 0.17, H - F, 0.17, { x: px, y: (H + F) / 2, z: pz, color: [0.55, 0.45, 0.36] });
    }
    b.box('planks', W + 0.3, 0.12, D + 0.3, { y: F, color: OLDWOOD, seg: 0.3 });
    for (const px of [-W / 2, W / 2]) b.box('planks', 0.19, 0.19, D + 0.2, { x: px, y: H, color: [0.6, 0.48, 0.38] });
    for (const pz of [-D / 2, D / 2]) b.box('planks', W + 0.2, 0.17, 0.17, { y: H, z: pz, color: [0.6, 0.48, 0.38] });
    for (const px of [-W / 2, W / 2]) for (const pz of [-D / 2, D / 2]) b.beam('planks', V(px, H - 0.6, pz), V(px, H - 0.05, pz - Math.sign(pz) * 0.55), 0.06, 0.06, 5, OLDWOOD);
    // the back wall is boarded
    b.box('planks', W, H - F - 0.1, 0.07, { y: (H + F) / 2, z: -D / 2 + 0.02, color: [0.66, 0.54, 0.42] });
    b.at(0, 0, 0, Math.PI / 2, () => { roof(b, D, W, H + 0.05, 0.95, 0.35, 0.28, [1.12, 1.02, 0.9]); gable(b, 'planks', D / 2, H, W, 0.95, 1, OLDWOOD); gable(b, 'planks', -D / 2, H, W, 0.95, -1, OLDWOOD); });
    // saw frame, blade, log on its carriage
    for (const s of [-0.5, 0.5]) b.box('planks', 0.11, 1.6, 0.11, { x: s, y: F + 0.8, z: 0.2, color: DARKWOOD });
    b.box('planks', 1.1, 0.12, 0.12, { y: F + 1.4, z: 0.2, color: DARKWOOD });
    b.box('iron', 0.05, 1.15, 0.015, { y: F + 0.85, z: 0.2, color: 0x8b8f94 });
    b.add('bark', tube([V(0, F + 0.32, -0.9), V(0, F + 0.32, 1.25)], [0.22, 0.2], 10, 1.0, false));
    b.add('planks', new THREE.CircleGeometry(0.2, 10), { y: F + 0.32, z: 1.25, color: [1.4, 1.12, 0.8] });
    // wheel
    for (const off of [0, 0.42]) wheel(b, W / 2 + 0.5 + off, 0.55, 0.1, 0.82, 0.045, 8);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.box('planks', 0.5, 0.26, 0.04, { x: W / 2 + 0.71, y: 0.55 + Math.sin(a) * 0.8, z: 0.1 + Math.cos(a) * 0.8, rx: -a, color: [0.56, 0.48, 0.38] });
    }
    b.beam('planks', V(W / 2 - 0.1, 0.55, 0.1), V(W / 2 + 1.1, 0.55, 0.1), 0.085, 0.085, 8, DARKWOOD);
    if (level === 2) b.at(-W / 2 - 0.85, 0, -0.25, 0, () => {
      // a boarded loft wing for the second saw
      b.box('stone', 1.6, 0.4, 2.4, { y: 0.1 });
      b.box('planks', 1.5, 2.1, 2.3, { y: 1.35, color: [0.8, 0.66, 0.5] });
      b.at(0, 0, 0, Math.PI / 2, () => { roof(b, 2.3, 1.5, 2.4, 0.7, 0.28, 0.18); gable(b, 'planks', 1.15, 2.4, 1.5, 0.7, 1, OLDWOOD); gable(b, 'planks', -1.15, 2.4, 1.5, 0.7, -1, OLDWOOD); });
      b.at(0, 0, 1.15, 0, () => { window_(b, 0, 1.75, 0.45, 0.5); b.box('planks', 0.8, 1.0, 0.05, { y: 0.8, z: 0.02, color: DARKWOOD }); });
    });
  });
}

export function plankStack(b: Builder, x: number, y: number, z: number, ry: number) {
  b.at(x, y, z, ry, () => {
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 4; i++) b.box('planks', 1.6 - r() * 0.15, 0.065, 0.19, { x: (r() - 0.5) * 0.1, y: 0.12 + j * 0.105, z: (i - 1.5) * 0.21, color: [1.3, 1.12 + r() * 0.1, 0.85], turn: true, occlude: false });
      if (j < 4) for (const s of [-0.55, 0.55]) b.box('planks', 0.07, 0.035, 0.85, { x: s, y: 0.172 + j * 0.105, color: OLDWOOD, occlude: false });
    }
    for (const s of [-0.55, 0.55]) b.box('planks', 0.14, 0.1, 0.95, { x: s, y: 0.04, color: DARKWOOD });
    b.occlude(1.6, 0.55, 0.85, { y: 0.28 });
  });
}

export function sawhorseWithLog(b: Builder, x: number, y: number, z: number, ry: number) {
  b.at(x, y, z, ry, () => {
    for (const s of [-0.45, 0.45]) for (const t of [-1, 1]) b.beam('planks', V(s, 0, t * 0.22), V(s, 0.55, -t * 0.08), 0.035, 0.035, 5, OLDWOOD);
    b.add('bark', tube([V(-0.75, 0.56, 0), V(0.75, 0.56, 0)], [0.11, 0.105], 9, 1.0, false));
    for (const s of [-1, 1]) b.add('planks', new THREE.CircleGeometry(0.107, 9), { x: s * 0.75, y: 0.56, ry: (s * Math.PI) / 2, color: [1.35, 1.1, 0.8] });
  });
}

/** a humped plank footbridge on two log stringers, with stone footings */
export function bridge(b: Builder, x: number, y: number, z: number, ry: number, len: number) {
  b.at(x, y, z, ry, () => {
    const arch = (px: number) => 0.04 + 0.34 * Math.max(0, 1 - ((2 * px) / len) ** 2);
    const slope = (px: number) => Math.atan((-8 * 0.34 * px) / (len * len));
    for (let px = -len / 2 + 0.1; px < len / 2; px += 0.2) b.box('planks', 0.19, 0.075, 1.3 + r() * 0.1, { x: px, y: arch(px) + 0.06, rz: slope(px), color: [0.72 + r() * 0.2, 0.62 + r() * 0.15, 0.5], occlude: false });
    for (const s of [-0.56, 0.56]) {
      const pts = [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].map((f) => V(f * len, arch(f * len) - 0.07, s));
      b.add('bark', tube(pts, pts.map(() => 0.1), 7, 1.0));
    }
    for (const s of [-0.66, 0.66]) {
      const xs = [-0.46, -0.16, 0.16, 0.46].map((f) => f * len);
      for (const px of xs) b.box('planks', 0.09, 0.55, 0.09, { x: px, y: arch(px) + 0.32, z: s, color: DARKWOOD });
      for (let i = 0; i < xs.length - 1; i++) b.beam('planks', V(xs[i], arch(xs[i]) + 0.56, s), V(xs[i + 1], arch(xs[i + 1]) + 0.56, s), 0.042, 0.042, 6, OLDWOOD);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) rock(b, (s * len) / 2 + (r() - 0.5) * 0.25, -0.1, -0.65 + i * 0.33, 0.17 + r() * 0.08, [0.82, 0.8, 0.74]);
  });
}

export function rock(b: Builder, x: number, y: number, z: number, rad: number, color: Tint = [0.95, 0.93, 0.88]) {
  const g = new THREE.IcosahedronGeometry(rad, rad > 0.2 ? 2 : 1);
  // weld so the stone shades smoothly
  const pos = g.attributes.position, map = new Map<string, number>(), verts: number[] = [], idx: number[] = [];
  const k1 = r() * 9, k2 = r() * 9;
  for (let i = 0; i < pos.count; i++) {
    const v = V(pos.getX(i), pos.getY(i), pos.getZ(i));
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let j = map.get(key);
    if (j === undefined) {
      const n = 1 + Math.sin((v.x / rad) * 2.6 + k1) * 0.18 + Math.sin((v.z / rad) * 3.3 + k2) * 0.16 + Math.sin((v.y / rad) * 4.1 + k1) * 0.1;
      j = verts.length / 3;
      verts.push(v.x * n * 1.15, v.y * n * 0.62, v.z * n);
      map.set(key, j);
    }
    idx.push(j);
  }
  const w = new THREE.BufferGeometry();
  w.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  w.setIndex(idx);
  w.computeVertexNormals();
  const uv: number[] = [];
  for (let i = 0; i < verts.length / 3; i++) uv.push((verts[i * 3] + verts[i * 3 + 1] * 0.5) / 1.3, (verts[i * 3 + 2] + verts[i * 3 + 1] * 0.5) / 1.3);
  w.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  b.add('stone', w, { x, y: y + rad * 0.18, z, ry: r() * 6, color });
}

/** cod drying on a rack of poles */
export function fishFlake(b: Builder, x: number, y: number, z: number, ry: number) {
  b.at(x, y, z, ry, () => {
    for (const px of [-1, 0, 1]) for (const pz of [-0.45, 0.45]) b.beam('planks', V(px, -0.1, pz), V(px, 0.62, pz), 0.05, 0.042, 5, OLDWOOD);
    for (const pz of [-0.45, -0.15, 0.15, 0.45]) b.beam('planks', V(-1.12, 0.62, pz), V(1.12, 0.62, pz), 0.028, 0.028, 5, OLDWOOD);
    for (let i = 0; i < 17; i++) {
      const s = new THREE.Shape();
      s.moveTo(0, -0.17); s.quadraticCurveTo(0.1, -0.03, 0.035, 0.08); s.lineTo(0.08, 0.16); s.lineTo(-0.08, 0.16); s.lineTo(-0.035, 0.08); s.quadraticCurveTo(-0.1, -0.03, 0, -0.17);
      const g = new THREE.ShapeGeometry(s, 2).rotateX(-Math.PI / 2);
      b.add('cloth', g, { x: -0.92 + (i % 6) * 0.37 + r() * 0.06, y: 0.66 + r() * 0.008, z: -0.3 + Math.floor(i / 6) * 0.3, ry: (r() - 0.5) * 0.9, color: r() < 0.5 ? 0xd2bd8e : 0xb09868 });
    }
  });
}

/** a small open boat: planked hull lofted from a few sections */
export function skiff(b: Builder, x: number, y: number, z: number, ry: number, heel = 0) {
  b.at(x, y, z, ry, () => {
    const L = 2.3, W = 0.5, NS = 14, NR = 8;
    const hull = (inset: number) => {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let i = 0; i <= NS; i++) {
        const t = i / NS, zz = (t - 0.5) * L;
        const beam = W * Math.pow(Math.sin(Math.PI * Math.min(0.93, t * 0.9 + 0.06)), 0.65) * (1 - inset);
        const sheer = 0.34 + Math.pow(Math.abs(t - 0.5) * 2, 2) * 0.16 - inset * 0.05;
        for (let j = 0; j <= NR; j++) {
          const a = (j / NR - 0.5) * Math.PI;
          pos.push(Math.sin(a) * beam, sheer - Math.pow(Math.cos(a), 0.8) * (0.32 - inset * 0.35), zz * (1 - inset * 0.3));
          uv.push((j / NR) * 0.9, t * 1.5);
        }
      }
      for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) {
        const p = i * (NR + 1) + j, q = p + NR + 1;
        if (inset) idx.push(p, q, p + 1, p + 1, q, q + 1); else idx.push(p, p + 1, q, p + 1, q + 1, q);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return { g, pos };
    };
    const outer = hull(0), inner = hull(0.1);
    b.add('planks', outer.g, { color: [0.5, 0.4, 0.3], rz: heel });
    b.add('planks', inner.g, { color: [0.95, 0.78, 0.58], rz: heel });
    for (const side of [0, NR]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= NS; i++) { const k = (i * (NR + 1) + side) * 3; pts.push(V(outer.pos[k], outer.pos[k + 1], outer.pos[k + 2]).applyAxisAngle(V(0, 0, 1), heel)); }
      b.add('planks', tube(pts, pts.map(() => 0.035), 6, 1.6), { color: DARKWOOD });
    }
    for (const zz of [-0.55, 0.05, 0.62]) b.box('planks', W * 1.65, 0.035, 0.17, { y: 0.24, z: zz, color: OLDWOOD, rz: heel, occlude: false });
    b.beam('planks', V(-0.15, 0.29, -0.9), V(0.22, 0.3, 0.95), 0.022, 0.022, 5, NEWWOOD);
  });
}

export function jetty(b: Builder, x: number, z: number, len: number) {
  for (let i = 0; i < len / 0.22; i++) b.box('planks', 1.15 + r() * 0.1, 0.07, 0.2, { x: x + (r() - 0.5) * 0.04, y: 0.03 + (r() - 0.5) * 0.015, z: z + i * 0.22, color: [0.8 + r() * 0.2, 0.74 + r() * 0.15, 0.66], turn: true, occlude: false });
  for (let k = 0; k < len; k += 0.9) for (const s of [-0.56, 0.56]) b.add('bark', tube([V(x + s, -1.0, z + k + 0.2), V(x + s, 0.18 + r() * 0.1, z + k + 0.2)], [0.085, 0.075], 8, 1.0));
}

export function toolProps(b: Builder, x: number, y: number, z: number) {
  // hay fork and rake leaning together
  b.beam('planks', V(x, y, z), V(x + 0.12, y + 1.05, z - 0.3), 0.022, 0.02, 5, NEWWOOD);
  for (const s of [-0.06, 0, 0.06]) b.beam('iron', V(x + 0.12, y + 1.05, z - 0.3), V(x + 0.14 + s, y + 1.27, z - 0.36), 0.01, 0.005, 4, 0x55504a);
  b.beam('planks', V(x + 0.3, y, z), V(x + 0.2, y + 1.0, z - 0.3), 0.022, 0.02, 5, NEWWOOD);
  b.box('planks', 0.3, 0.04, 0.05, { x: x + 0.2, y: y + 1.0, z: z - 0.3, color: OLDWOOD, occlude: false });
}

/** a hen, pecking or standing */
export function hen(b: Builder, x: number, y: number, z: number, ry: number, color: number, peck = false) {
  b.at(x, y, z, ry, () => {
    const ball = (sx: number, sy: number, sz: number, px: number, py: number, pz: number, c: number, rx = 0) =>
      b.add('cloth', new THREE.SphereGeometry(1, 8, 6).scale(sx, sy, sz).rotateX(rx), { x: px, y: py, z: pz, color: c });
    ball(0.075, 0.072, 0.11, 0, 0.13, 0, color);
    ball(0.035, 0.085, 0.05, 0, 0.18, -0.1, color, -0.8);
    const hy = peck ? 0.08 : 0.24, hz = peck ? 0.17 : 0.1;
    ball(0.033, 0.05, 0.035, 0, (hy + 0.15) / 2, hz - 0.03, color, peck ? 0.9 : 0.4);
    ball(0.033, 0.033, 0.038, 0, hy, hz, color);
    ball(0.008, 0.02, 0.022, 0, hy + 0.033, hz, 0xb02a1e);
    ball(0.01, 0.008, 0.025, 0, hy - 0.004, hz + 0.045, 0xd59a2a);
    for (const s of [-0.028, 0.028]) b.beam('paint', V(s, 0, 0.01), V(s, 0.08, 0), 0.006, 0.008, 4, 0xc08a30);
  });
}
