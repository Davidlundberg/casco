// Working folk of the 1750s: seven heads tall, smooth, in coats, waistcoats, aprons and hats.
// Legs and skirts go into the static scene; everything above the hips is one mesh that sways with the work.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './noise';
import { tube, type Builder } from './geo';

type P3 = [number, number, number];
export interface PersonSpec {
  x: number; y: number; z: number; ry: number;
  coat: number; legs: number; stockings?: number;
  /** long sleeves of shirt show below a waistcoat */
  shirt?: number;
  skirt?: number; apron?: number;
  hat: 'tricorn' | 'felt' | 'mobcap' | 'knit';
  hatColor?: number; hair?: number;
  /** forward bend at the hips, radians */
  lean?: number;
  /** hand positions relative to the hips, +z is ahead */
  left: P3; right: P3;
  feet?: [P3, P3];
  tool?: 'axe' | 'hoe' | 'saw' | 'basket' | 'net' | 'sack';
  motion?: { speed: number; rock: number; twist: number };
}
const HIP = 0.66;
const V = (p: P3) => new THREE.Vector3(...p);
const r = rng(606);

function paint(g: THREE.BufferGeometry, hex: number, jitter = 0.07) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = 1 + (r() - 0.5) * jitter * 2;
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

/** smooth body of elliptical rings, bottom to top: [y, half width, half depth, z offset] */
function loft(rings: [number, number, number, number][], sides = 12, fold = 0) {
  const pos: number[] = [], idx: number[] = [];
  rings.forEach(([y, rx, rz, z], j) => {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const f = 1 + (j === 0 ? Math.sin(a * 6) * fold : j === 1 ? Math.sin(a * 6) * fold * 0.6 : 0);
      pos.push(Math.cos(a) * rx * f, y, z + Math.sin(a) * rz * f);
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + ((i + 1) % sides), c = a + sides, d = b + sides;
    idx.push(a, c, b, b, c, d);
  }
  for (const [j, up] of [[0, -1], [rings.length - 1, 1]]) {
    const c = pos.length / 3;
    pos.push(0, rings[j][0], rings[j][3]);
    for (let i = 0; i < sides; i++) {
      const a = j * sides + i, b = j * sides + ((i + 1) % sides);
      if (up > 0) idx.push(c, b, a); else idx.push(c, a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function limb(points: P3[], radii: number[], hex: number) {
  return paint(tube(points.map(V), radii, 6, 1, true), hex);
}
const ball = (p: P3, sx: number, sy: number, sz: number, hex: number, w = 10, h = 8) => paint(new THREE.SphereGeometry(1, Math.max(5, Math.round(w * 0.7)), Math.max(4, Math.round(h * 0.65))).scale(sx, sy, sz).translate(...p), hex);

function hatParts(spec: PersonSpec, y: number): THREE.BufferGeometry[] {
  const col = spec.hatColor ?? 0x2b221b;
  if (spec.hat === 'mobcap') return [
    ball([0, y + 0.038, -0.012], 0.096, 0.07, 0.098, 0xe4dccb),
    paint(new THREE.TorusGeometry(0.084, 0.018, 4, 10).rotateX(Math.PI / 2 - 0.25).translate(0, y + 0.025, -0.002), 0xd8cfbc),
  ];
  if (spec.hat === 'knit') return [ball([0, y + 0.042, -0.008], 0.087, 0.075, 0.09, col), ball([-0.02, y + 0.11, -0.04], 0.038, 0.035, 0.038, col)];
  const brim = new THREE.CylinderGeometry(0.15, 0.15, 0.014, 24, 1).translate(0, 0, 0);
  const p = brim.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z);
    if (spec.hat === 'tricorn') {
      // cock the brim up on three sides
      const a = Math.atan2(x, z), up = Math.pow(Math.cos((a * 3) / 2 + Math.PI / 2) ** 2, 0.8);
      const k = d / 0.15;
      p.setXYZ(i, x * (1 - up * 0.28 * k), p.getY(i) + up * 0.06 * k * k, z * (1 - up * 0.28 * k));
    } else p.setY(i, p.getY(i) - (d / 0.15) ** 2 * 0.012);
  }
  brim.computeVertexNormals();
  brim.translate(0, y + 0.055, -0.005);
  return [
    paint(brim, col),
    paint(new THREE.CylinderGeometry(0.066, 0.082, 0.082, 14).translate(0, y + 0.092, -0.008), col),
    ball([0, y + 0.13, -0.008], 0.066, 0.025, 0.066, col),
    paint(new THREE.CylinderGeometry(0.084, 0.084, 0.018, 14, 1, true).translate(0, y + 0.068, -0.008), 0x171310),
  ];
}

/** the whole figure as one geometry, feet at the origin facing +z */
export function personGeometry(spec: PersonSpec): THREE.BufferGeometry {
  const { lower, upper } = parts(spec);
  upper.rotateX(spec.lean ?? 0).translate(0, HIP, 0);
  const g = mergeGeometries([lower.index ? lower.toNonIndexed() : lower, upper.index ? upper.toNonIndexed() : upper].map((x) => { for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'color'].includes(k)) x.deleteAttribute(k); return x; }), false)!;
  return g;
}

export function person(b: Builder, spec: PersonSpec, material: THREE.Material): THREE.Group {
  const { lower: lg, upper: merged } = parts(spec);
  return assemble(b, spec, material, lg, merged);
}

function parts(spec: PersonSpec): { lower: THREE.BufferGeometry; upper: THREE.BufferGeometry } {
  const skin = 0xdda580, feet: [P3, P3] = spec.feet ?? [[-0.085, 0, 0.03], [0.085, 0, -0.03]];
  // ---- legs and skirt, static ----
  const lower: THREE.BufferGeometry[] = [];
  feet.forEach((f, i) => {
    const s = i ? 1 : -1;
    const knee: P3 = [s * 0.072 + (f[0] - s * 0.085) * 0.5, 0.35, f[2] * 0.55 + 0.025];
    if (spec.skirt === undefined) {
      lower.push(limb([[s * 0.068, HIP, 0], [knee[0], knee[1] + 0.02, knee[2]]], [0.078, 0.052], spec.legs));
      lower.push(limb([knee, [f[0], 0.19, f[2] * 0.95 - 0.012], [f[0], 0.07, f[2]]], [0.05, 0.047, 0.029], spec.stockings ?? 0x9b9384));
      lower.push(ball(knee, 0.054, 0.054, 0.054, spec.legs, 8, 6));
    }
    lower.push(ball([f[0], 0.042, f[2] + 0.035], 0.048, 0.042, 0.096, 0x2a1d14));
  });
  if (spec.skirt !== undefined) {
    lower.push(paint(loft([[0.07, 0.21, 0.19, 0], [0.22, 0.175, 0.16, 0], [0.45, 0.13, 0.11, 0], [HIP + 0.075, 0.09, 0.07, 0]], 18, 0.09), spec.skirt));
    if (spec.apron !== undefined) {
      const a = new THREE.CylinderGeometry(0.1, 0.19, 0.52, 10, 4, true, -0.85, 1.7).translate(0, HIP - 0.25, 0.012);
      lower.push(paint(a, spec.apron), paint(a.clone().scale(0.99, 1, 0.99), spec.apron));
    }
  }
  const lg = mergeGeometries(lower, false)!.scale(1.1, 1, 1.1);

  // ---- upper body, origin at the hips ----
  const up: THREE.BufferGeometry[] = [];
  // coat or bodice with its flaring skirts
  up.push(paint(loft([
    ...(spec.skirt === undefined ? [[-0.2, 0.145, 0.115, -0.012], [-0.07, 0.122, 0.096, -0.004]] as [number, number, number, number][] : [[-0.01, 0.084, 0.066, 0] as [number, number, number, number]]),
    [0.07, 0.098, 0.074, 0], [0.2, 0.118, 0.088, 0.004], [0.3, 0.138, 0.092, 0], [0.365, 0.128, 0.08, -0.006], [0.4, 0.06, 0.052, -0.006],
  ], 14, spec.skirt === undefined ? 0.05 : 0), spec.coat));
  if (spec.shirt !== undefined) up.push(paint(loft([[0.05, 0.06, 0.02, 0.066], [0.2, 0.074, 0.022, 0.082], [0.32, 0.056, 0.02, 0.085], [0.38, 0.03, 0.012, 0.062]], 8), spec.shirt));
  up.push(paint(new THREE.CylinderGeometry(0.104, 0.104, 0.028, 14, 1, true).scale(1, 1, 0.78).translate(0, 0.07, 0), 0x2b1f15));
  if (spec.apron !== undefined && spec.skirt === undefined) up.push(paint(new THREE.CylinderGeometry(0.118, 0.158, 0.36, 10, 2, true, -0.75, 1.5).scale(1, 1, 0.86).translate(0, -0.08, 0.004), spec.apron));
  if (spec.skirt !== undefined) up.push(paint(new THREE.ConeGeometry(0.13, 0.15, 14, 1, true).scale(1, 1, 0.72).translate(0, 0.33, 0), 0xddd3bd)); // kerchief
  // neck and head
  const HY = 0.5;
  up.push(limb([[0, 0.37, -0.004], [0, 0.45, 0.008]], [0.038, 0.035], skin));
  up.push(ball([0, HY, 0.01], 0.076, 0.095, 0.083, skin, 12, 10));
  up.push(ball([0, HY - 0.008, 0.092], 0.014, 0.022, 0.018, skin, 6, 5));
  up.push(ball([0, HY - 0.052, 0.038], 0.046, 0.034, 0.05, skin, 8, 6)); // jaw and chin
  up.push(ball([0, HY - 0.038, 0.086], 0.022, 0.005, 0.006, 0x8a4f42, 6, 4));
  for (const s of [-1, 1]) { up.push(ball([s * 0.028, HY + 0.027, 0.082], 0.018, 0.005, 0.008, spec.hair ?? 0x4a3222, 6, 4)); up.push(ball([s * 0.077, HY, 0.004], 0.01, 0.022, 0.016, skin, 5, 4)); }
  for (const s of [-1, 1]) up.push(ball([s * 0.026, HY + 0.012, 0.081], 0.009, 0.006, 0.006, 0x2c1d16, 5, 4));
  const hair = spec.hair ?? 0x4a3222;
  up.push(ball([0, HY + 0.012, -0.016], 0.08, 0.09, 0.08, hair));
  if (spec.hat !== 'mobcap') up.push(limb([[0, HY - 0.02, -0.078], [0, HY - 0.15, -0.092]], [0.032, 0.014], hair));
  if (spec.hat === 'felt' && r() < 0.7) up.push(ball([0, HY - 0.048, 0.05], 0.05, 0.038, 0.036, hair));
  up.push(...hatParts(spec, HY));
  // arms
  const sleeve = spec.shirt ?? spec.coat;
  [spec.left, spec.right].forEach((hand, i) => {
    const s = i ? 1 : -1;
    const sh: P3 = [s * 0.132, 0.34, -0.005];
    const mid = V(sh).lerp(V(hand), 0.5);
    const len = V(sh).distanceTo(V(hand));
    const bow = Math.sqrt(Math.max(0, 0.27 * 0.27 - (len / 2) * (len / 2))) + 0.02;
    const el: P3 = [mid.x + s * bow * 0.7, mid.y - bow * 0.45, mid.z - bow * 0.55];
    up.push(ball(sh, 0.05, 0.05, 0.048, spec.coat, 8, 6));
    up.push(limb([sh, el], [0.047, 0.036], spec.coat));
    up.push(ball(el, 0.037, 0.037, 0.037, spec.coat, 7, 5));
    up.push(limb([el, [hand[0], hand[1], hand[2]]], [0.035, 0.024], sleeve));
    up.push(ball(hand, 0.027, 0.036, 0.024, skin, 8, 6));
    up.push(limb([[hand[0] - s * 0.012, hand[1] + 0.008, hand[2] + 0.008], [hand[0] - s * 0.03, hand[1] - 0.012, hand[2] + 0.028]], [0.011, 0.008], skin));
    up.push(ball([hand[0], hand[1] - 0.028, hand[2] + 0.01], 0.022, 0.018, 0.02, skin, 6, 5));
    const cuff = V(el).lerp(V(hand), 0.82);
    up.push(ball([cuff.x, cuff.y, cuff.z], 0.031, 0.026, 0.031, 0xd8cfbc, 7, 5));
  });
  // tools
  const L = V(spec.left), R = V(spec.right);
  const along = (a: THREE.Vector3, c: THREE.Vector3, k: number): P3 => { const p = a.clone().lerp(c, k); return [p.x, p.y, p.z]; };
  if (spec.tool === 'axe' || spec.tool === 'hoe') {
    const butt = along(R, L, spec.tool === 'axe' ? -0.45 : -0.7), head = along(R, L, spec.tool === 'axe' ? 2.5 : 3.0);
    if (spec.tool === 'hoe') head[1] = Math.max(head[1], -HIP + 0.05);
    up.push(limb([butt, head], [0.017, 0.019], 0x8a6a44));
    const g = spec.tool === 'axe' ? new THREE.BoxGeometry(0.03, 0.085, 0.15) : new THREE.BoxGeometry(0.15, 0.03, 0.08);
    up.push(paint(g.toNonIndexed(), 0x6d7076));
    up[up.length - 1].translate(head[0], head[1], head[2] + (spec.tool === 'axe' ? 0.05 : 0));
  }
  if (spec.tool === 'saw') {
    const mid = L.clone().lerp(R, 0.5);
    const blade = new THREE.BoxGeometry(0.008, 0.1, 0.62).toNonIndexed().translate(mid.x, mid.y - 0.06, mid.z + 0.2);
    up.push(paint(blade, 0x9aa0a6));
    up.push(limb([[spec.left[0], spec.left[1], spec.left[2]], [spec.right[0], spec.right[1], spec.right[2]]], [0.018, 0.018], 0x7a5a38));
  }
  if (spec.tool === 'basket') {
    const c = L.clone().lerp(R, 0.5);
    up.push(paint(new THREE.CylinderGeometry(0.14, 0.1, 0.13, 14, 2).translate(c.x, c.y, c.z + 0.04), 0x9a7440, 0.3));
    up.push(paint(new THREE.TorusGeometry(0.14, 0.016, 5, 16).rotateX(Math.PI / 2).translate(c.x, c.y + 0.066, c.z + 0.04), 0x7a5a30, 0.2));
    for (let i = 0; i < 7; i++) up.push(ball([c.x + (r() - 0.5) * 0.18, c.y + 0.075, c.z + 0.04 + (r() - 0.5) * 0.17], 0.042, 0.036, 0.042, i % 3 ? 0x7e8a36 : 0xa84a2a, 7, 5));
  }
  if (spec.tool === 'net') {
    const c = L.clone().lerp(R, 0.5);
    for (let i = -4; i <= 4; i++) {
      up.push(limb([[c.x + i * 0.045, c.y + 0.02, c.z - 0.02], [c.x + i * 0.075, c.y - 0.16, c.z + 0.14], [c.x + i * 0.1, -HIP + 0.04, c.z + 0.34]], [0.006, 0.006, 0.006], 0x8f7d5a));
    }
    for (const k of [0.3, 0.6, 0.9]) up.push(limb([[c.x - 0.18 - 0.2 * k, c.y - k * 0.42, c.z + 0.02 + 0.3 * k], [c.x + 0.18 + 0.2 * k, c.y - k * 0.42, c.z + 0.02 + 0.3 * k]], [0.006, 0.006], 0x8f7d5a));
  }
  if (spec.tool === 'sack') up.push(ball([0.02, 0.36, -0.15], 0.15, 0.19, 0.12, 0x9c845c));

  const merged = mergeGeometries(up.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  // shade toward the hips and under the hat
  const pos = merged.attributes.position, cc = merged.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const k = 0.72 + 0.28 * Math.min(1, Math.max(0, (pos.getY(i) + 0.15) / 0.5));
    cc.setXYZ(i, cc.getX(i) * k, cc.getY(i) * k, cc.getZ(i) * k);
  }
  merged.scale(1.1, 1, 1.1);
  return { lower: lg, upper: merged };
}

function assemble(b: Builder, spec: PersonSpec, material: THREE.Material, lg: THREE.BufferGeometry, merged: THREE.BufferGeometry): THREE.Group {
  const col = lg.attributes.color as THREE.BufferAttribute;
  b.at(spec.x, spec.y, spec.z, spec.ry, () => {
    const keep = Float32Array.from(col.array as Float32Array);
    b.add('cloth', lg);
    (lg.attributes.color.array as Float32Array).set(keep);
    b.occlude(0.22, HIP + 0.5, 0.18, { y: (HIP + 0.5) / 2 });
  });

  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = true; mesh.receiveShadow = true;
  const pivot = new THREE.Group();
  pivot.position.y = HIP;
  pivot.rotation.x = spec.lean ?? 0;
  pivot.add(mesh);
  const root = new THREE.Group();
  root.position.set(spec.x, spec.y, spec.z);
  root.rotation.y = spec.ry;
  root.add(pivot);
  const m = spec.motion, lean = spec.lean ?? 0, phase = r() * 6;
  root.userData.update = (t: number) => {
    if (!m) return;
    const s = Math.sin(t * m.speed + phase);
    pivot.rotation.x = lean + s * m.rock;
    pivot.rotation.y = s * m.twist;
  };
  return root;
}
