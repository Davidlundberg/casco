// The battle figures: seven-heads-tall bodies built from lofted rings, a 13 bone skeleton posed on the
// CPU and skinned in the vertex shader from one float texture, so every man moves on his own.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Kind = 'town' | 'wabanaki' | 'canadian' | 'marine';

// ---------------------------------------------------------------- rest skeleton
const PELVIS = 0, TORSO = 1, HEAD = 2, UAL = 3, FAL = 4, UAR = 5, FAR = 6, THL = 7, SHL = 8, THR = 9, SHR = 10, GUN = 11, ROD = 12;
const BONES = 13;
const ROW = 48; // 13 bones x 3 texels, then 8 palette texels
const HIP_Y = 0.7, KNEE_Y = 0.38, ANKLE_Y = 0.065, SPINE_Y = 0.74, NECK_Y = 1.15;
const SH_Y = 1.085, EL_Y = 0.88, WR_Y = 0.68, SH_X = 0.15;
/** palette slots; FIXED keeps the vertex colour */
const COAT = 0, LEGS = 1, HOSE = 2, SKIN = 3, HAT = 4, TRIM = 5, VEST = 6, HAIR = 7, FIXED = 8;

// ---------------------------------------------------------------- geometry
type Ring = [y: number, rx: number, rz: number, zc?: number, xc?: number];

/** smooth tube of elliptical rings, bottom to top */
function loft(rings: Ring[], sides: number, capBottom = true, capTop = true, arc = Math.PI * 2, start = 0, fold = 0): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  const closed = arc > 6.2;
  const cols = closed ? sides : sides + 1;
  rings.forEach(([y, rx, rz, zc = 0, xc = 0], j) => {
    for (let i = 0; i < cols; i++) {
      const a = start + (i / sides) * arc;
      const f = 1 + (j === 0 ? Math.sin(a * 5) * fold : 0);
      pos.push(xc + Math.sin(a) * rx * f, y, zc + Math.cos(a) * rz * f);
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < (closed ? sides : sides); i++) {
    const a = j * cols + i, b = j * cols + ((i + 1) % cols), c = a + cols, d = b + cols;
    idx.push(a, b, c, b, d, c);
  }
  const cap = (j: number, up: boolean) => {
    const [y, , , zc = 0, xc = 0] = rings[j];
    const c = pos.length / 3;
    pos.push(xc, y, zc);
    for (let i = 0; i < (closed ? sides : sides); i++) {
      const a = j * cols + i, b = j * cols + ((i + 1) % cols);
      if (up) idx.push(c, a, b); else idx.push(c, b, a);
    }
  };
  if (capBottom) cap(0, false);
  if (capTop) cap(rings.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

interface Skin { slot: number; bone: number; bone2?: number; w?: (x: number, y: number, z: number) => number; hex?: number; shade?: number }

class Body {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, s: Skin) {
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    const p = g.attributes.position, n = p.count;
    const col = new Float32Array(n * 3), skin = new Float32Array(n * 3), slot = new Float32Array(n);
    const c = new THREE.Color(s.hex ?? 0xffffff);
    for (let i = 0; i < n; i++) {
      const y = p.getY(i);
      // grounded: darker towards the feet and under the hat
      let k = s.shade ?? 1;
      if (s.bone !== GUN && s.bone !== ROD) k *= 0.74 + 0.26 * Math.min(1, Math.max(0, y / 1.05));
      k *= 0.95 + 0.1 * Math.abs(Math.sin(p.getX(i) * 91.7 + y * 53.3 + p.getZ(i) * 77.1));
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
      skin.set([s.bone, s.bone2 ?? s.bone, s.w ? Math.min(1, Math.max(0, s.w(p.getX(i), y, p.getZ(i)))) : 0], i * 3);
      slot[i] = s.slot;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSkin', new THREE.BufferAttribute(skin, 3));
    g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
    this.parts.push(g);
    return g;
  }
  merge() { return mergeGeometries(this.parts, false)!; }
}

const ball = (x: number, y: number, z: number, sx: number, sy: number, sz: number, w = 5, h = 4) =>
  new THREE.SphereGeometry(1, w, h).scale(sx, sy, sz).translate(x, y, z);
const bx = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number, open = true) =>
  new THREE.CylinderGeometry(rt, rb, h, seg, 1, open).translate(x, y, z);
/** round rod from a to b */
function rod(a: [number, number, number], b: [number, number, number], r0: number, r1 = r0, seg = 4, cap = false): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, !cap).translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate(A.x, A.y, A.z);
}

export type Coat = 'long' | 'vest' | 'frock' | 'capote' | 'trade' | 'matchcoat' | 'marine';
export type Hat = 'cocked' | 'felt' | 'tuque' | 'hood' | 'bare';
export interface Variant { kind: Kind; coat: Coat; hat: Hat; hold?: 'musket' | 'sword' | 'drum'; hoodDown?: boolean }

export const VARIANTS = {
  townCoat: { kind: 'town', coat: 'long', hat: 'cocked' },
  townVest: { kind: 'town', coat: 'vest', hat: 'felt' },
  townFrock: { kind: 'town', coat: 'frock', hat: 'felt' },
  townDrum: { kind: 'town', coat: 'vest', hat: 'cocked', hold: 'drum' },
  townCaptain: { kind: 'town', coat: 'long', hat: 'cocked', hold: 'sword' },
  wabHood: { kind: 'wabanaki', coat: 'trade', hat: 'hood' },
  wabMatch: { kind: 'wabanaki', coat: 'matchcoat', hat: 'bare' },
  wabCoat: { kind: 'wabanaki', coat: 'trade', hat: 'bare' },
  canTuque: { kind: 'canadian', coat: 'capote', hat: 'tuque' },
  canHood: { kind: 'canadian', coat: 'capote', hat: 'tuque', hoodDown: true },
  marine: { kind: 'marine', coat: 'marine', hat: 'cocked' },
} satisfies Record<string, Variant>;
export type VariantName = keyof typeof VARIANTS;

function musket(b: Body) {
  const wood = { slot: FIXED, bone: GUN, hex: 0x6a3d1e };
  // stock: deep butt, slim wrist, long forestock
  const along = (rings: Ring[]) => loft(rings, 6).scale(1.3, 1, 1.22).rotateX(Math.PI / 2);
  // ring "zc" becomes -y after the turn, so a positive zc drops the butt below the bore
  b.add(along([[-0.3, 0.017, 0.056, 0.05], [-0.19, 0.018, 0.042, 0.035], [-0.07, 0.015, 0.021, 0.012], [0.02, 0.021, 0.03, 0.006], [0.14, 0.018, 0.022, 0.008], [0.48, 0.014, 0.015, 0.006]]), wood);
  b.add(rod([0, 0.013, -0.02], [0, 0.013, 0.74], 0.0125, 0.0105, 6), { slot: FIXED, bone: GUN, hex: 0x45464a });
  b.add(bx(0.012, 0.028, 0.11, -0.024, 0.004, 0.02), { slot: FIXED, bone: GUN, hex: 0x9a9da2 }); // lock plate
  b.add(bx(0.01, 0.045, 0.018, -0.03, 0.038, -0.012), { slot: FIXED, bone: GUN, hex: 0x55585e }); // cock
  for (const z of [0.2, 0.46]) b.add(cyl(0.019, 0.019, 0.018, 6, 0, 0, 0).rotateX(Math.PI / 2).translate(0, 0.004, z), { slot: FIXED, bone: GUN, hex: 0xb08a45 });
}

function buildBody(v: Variant): THREE.BufferGeometry {
  const b = new Body();
  const { coat, hat, kind } = v;
  const wab = kind === 'wabanaki';
  const sleeves = coat === 'vest' ? { slot: FIXED, hex: 0xd9d0bb } : { slot: COAT, hex: 0xffffff };
  const body = coat === 'vest' ? VEST : COAT;

  // ---- legs: breeches and stockings, or leggings and moccasins
  for (const s of [1, -1]) {
    const th = s > 0 ? THL : THR, sh = s > 0 ? SHL : SHR, x = s * 0.072;
    const shinW = (_x: number, y: number) => (KNEE_Y + 0.045 - y) / 0.09;
    b.add(loft([[KNEE_Y - 0.035, 0.04, 0.043, 0, x * 1.06], [KNEE_Y + 0.045, 0.046, 0.05, 0.003, x * 1.04], [0.55, 0.057, 0.062, 0, x], [HIP_Y + 0.02, 0.07, 0.074, 0, x * 0.9]], 6, false, false),
      { slot: wab ? HOSE : LEGS, bone: th, bone2: sh, w: shinW });
    b.add(loft([[ANKLE_Y, 0.025, 0.028, -0.004, x * 1.12], [0.18, 0.033, 0.038, -0.012, x * 1.1], [0.29, 0.046, 0.05, -0.012, x * 1.08], [KNEE_Y - 0.03, 0.039, 0.042, 0, x * 1.05]], 6, false, false),
      { slot: wab ? HOSE : kind === 'canadian' ? LEGS : HOSE, bone: sh });
    b.add(cyl(0.044, 0.044, 0.018, 6, x * 1.05, KNEE_Y - 0.035, 0), { slot: wab ? TRIM : FIXED, bone: sh, hex: wab ? 0xffffff : 0x2a2018 }); // garter
    const shoe = wab || kind === 'canadian' ? 0x8a6238 : 0x241a12;
    b.add(ball(x * 1.13, 0.038, 0.035, 0.038, 0.037, 0.085, 6, 4), { slot: FIXED, bone: sh, hex: shoe });
  }

  // ---- trunk
  b.add(loft([[HIP_Y - 0.06, 0.1, 0.075], [HIP_Y + 0.05, 0.11, 0.08]], 7, false, false), { slot: wab ? TRIM : LEGS, bone: PELVIS });
  b.add(loft([
    [0.73, 0.112, 0.082], [0.82, 0.098, 0.075], [0.93, 0.118, 0.09, 0.004], [1.03, 0.142, 0.095, 0.002], [1.09, 0.148, 0.082, -0.004], [1.125, 0.1, 0.066, -0.004], [1.15, 0.045, 0.045],
  ], 9, false, true), { slot: body, bone: TORSO });

  // ---- skirts: they follow the thighs as a man strides or kneels
  const hem = coat === 'capote' ? 0.4 : coat === 'long' || coat === 'marine' ? 0.44 : coat === 'frock' ? 0.47 : coat === 'trade' ? 0.5 : 0.62;
  const flare = coat === 'vest' ? 0.99 : coat === 'capote' ? 1.04 : 1.16;
  const skirtW = (_x: number, y: number) => ((HIP_Y + 0.04 - y) / 0.3) * 0.82;
  const skirtRings: Ring[] = [[hem, 0.148 * flare, 0.118 * flare, -0.008], [(hem + 0.75) / 2, 0.135, 0.103, -0.004], [0.76, 0.114, 0.084]];
  // open at the front for coats, split left and right so each half goes with its leg
  const open = coat === 'capote' ? 0.1 : coat === 'vest' ? 0.3 : 0.55;
  for (const s of [1, -1]) {
    const g = loft(skirtRings, 5, false, false, Math.PI - open / 2, s > 0 ? open / 2 : Math.PI, 0.07);
    b.add(g, { slot: body, bone: PELVIS, bone2: s > 0 ? THL : THR, w: skirtW, shade: 0.93 });
  }
  if (coat !== 'capote' && coat !== 'vest') {
    // waistcoat or shirt showing down the front
    b.add(loft([[0.62, 0.075, 0.03, 0.055], [0.78, 0.062, 0.022, 0.062], [0.93, 0.062, 0.02, 0.08], [1.06, 0.045, 0.018, 0.084], [1.12, 0.026, 0.012, 0.066]], 4, false, false),
      { slot: VEST, bone: TORSO });
  }
  if (coat === 'capote') b.add(loft([[hem + 0.035, 0.158, 0.127, -0.008], [hem + 0.085, 0.152, 0.121, -0.007]], 9, false, false, Math.PI * 2 - open, open / 2), { slot: TRIM, bone: PELVIS, bone2: THL, w: (x, y) => (x > 0 ? skirtW(x, y) : 0), shade: 0.9 });
  // lapels and collar
  if (coat === 'long' || coat === 'marine' || coat === 'frock') {
    for (const s of [1, -1]) {
      b.add(rod([s * 0.075, 0.9, 0.094], [s * 0.052, 1.1, 0.086], 0.011, 0.022, 4), { slot: coat === 'marine' ? TRIM : COAT, bone: TORSO, shade: coat === 'marine' ? 1 : 1.25 });
      for (let i = 0; i < 2; i++) b.add(bx(0.012, 0.012, 0.008, s * 0.052, 0.8 + i * 0.06, 0.09 + (i === 2 ? 0.008 : 0)), { slot: FIXED, bone: TORSO, hex: 0xc9ab6a });
    }
    b.add(cyl(0.056, 0.078, 0.035, 7, 0, 1.135, -0.004), { slot: coat === 'marine' ? TRIM : COAT, bone: TORSO, shade: 1.15 });
  }
  if (coat === 'vest') b.add(cyl(0.05, 0.072, 0.03, 8, 0, 1.135, 0), { slot: FIXED, bone: TORSO, hex: 0xd9d0bb });
  if (coat === 'matchcoat') { // a blanket over one shoulder
    const g = loft([[0.42, 0.21, 0.165, -0.04], [0.8, 0.15, 0.125, -0.012], [1.03, 0.182, 0.128, -0.008], [1.14, 0.125, 0.09]], 8, false, false, 4.5, 1.35, 0.1);
    b.add(g, { slot: TRIM, bone: TORSO, bone2: PELVIS, w: (_x, y) => (0.8 - y) / 0.2, shade: 1.12 });
    b.add(loft([[0.47, 0.207, 0.163, -0.038], [0.52, 0.2, 0.157, -0.034]], 8, false, false, 4.5, 1.35), { slot: FIXED, bone: PELVIS, hex: 0xc4b490 }); // ribbon border
    b.add(rod([0.13, 1.115, 0.06], [-0.11, 0.8, 0.098], 0.022, 0.03, 4), { slot: TRIM, bone: TORSO, shade: 1.2 });
  }
  // belt or sash
  const sash = coat === 'capote' || wab;
  if (coat !== 'long' && coat !== 'marine') {
    b.add(cyl(0.117, 0.119, sash ? 0.055 : 0.03, 8, 0, 0.79, 0).scale(1, 1, 0.78), { slot: sash ? (wab ? HOSE : TRIM) : FIXED, bone: TORSO, hex: sash ? 0xffffff : 0x2c1e12 });
    if (sash) b.add(bx(0.028, 0.17, 0.014, 0.075, 0.69, 0.092), { slot: wab ? HOSE : TRIM, bone: PELVIS, bone2: THL, w: skirtW });
  } else {
    b.add(cyl(0.12, 0.122, 0.028, 8, 0, 0.775, -0.002).scale(1, 1, 0.79), { slot: FIXED, bone: TORSO, hex: 0x2c1e12 });
  }
  if (wab) { // silver brooches and gorget
    for (const [x, y] of [[-0.05, 1.04], [0.05, 1.0], [0.0, 1.085]]) b.add(ball(x, y, 0.097, 0.016, 0.016, 0.008, 5, 3), { slot: FIXED, bone: TORSO, hex: 0xe8e8ee, shade: 1.3 });
  }
  // shoulder belts, horn and pouch
  const strap = (a: [number, number, number], m: [number, number, number], c: [number, number, number], hex: number) => {
    b.add(rod(a, m, 0.011, 0.011, 3), { slot: FIXED, bone: TORSO, hex });
    b.add(rod(m, c, 0.011, 0.011, 3), { slot: FIXED, bone: TORSO, hex });
  };
  if (kind === 'marine') {
    strap([0.12, 1.115, 0.05], [0.02, 0.95, 0.104], [-0.11, 0.79, 0.078], 0xc9b48a);
    b.add(bx(0.03, 0.085, 0.1, -0.138, 0.76, -0.02), { slot: FIXED, bone: TORSO, hex: 0x3a2616 });
  } else if (v.hold !== 'drum') {
    strap([0.125, 1.11, 0.045], [0.01, 0.93, 0.108], [-0.105, 0.8, 0.075], 0x4a2e18);
    strap([0.125, 1.11, -0.05], [0.0, 0.93, -0.098], [-0.105, 0.8, -0.065], 0x4a2e18);
    // powder horn: pale, curved, with a dark tip
    b.add(rod([-0.135, 0.79, -0.035], [-0.158, 0.74, 0.03], 0.033, 0.024, 6), { slot: FIXED, bone: TORSO, hex: 0xd8c492 });
    b.add(rod([-0.158, 0.74, 0.03], [-0.156, 0.73, 0.09], 0.022, 0.008, 5), { slot: FIXED, bone: TORSO, hex: 0xb89a62 });
    b.add(bx(0.04, 0.085, 0.095, 0.138, 0.74, -0.03), { slot: FIXED, bone: TORSO, hex: 0x4a2e18 });
  }

  // ---- neck, head, hair
  b.add(cyl(0.034, 0.042, 0.08, 5, 0, 1.165, -0.002), { slot: SKIN, bone: HEAD, shade: 0.85 });
  b.add(loft([[1.168, 0.028, 0.03, 0.036], [1.19, 0.052, 0.056, 0.016], [1.232, 0.069, 0.076, 0.006], [1.275, 0.073, 0.082, 0.002], [1.318, 0.066, 0.074], [1.35, 0.038, 0.044]], 7),
    { slot: SKIN, bone: HEAD, shade: 1.02 });
  b.add(rod([0, 1.265, 0.078], [0, 1.228, 0.096], 0.009, 0.015, 4), { slot: SKIN, bone: HEAD, shade: 0.98 });
  for (const s of [1, -1]) {
    b.add(bx(0.022, 0.008, 0.008, s * 0.027, 1.258, 0.0815), { slot: FIXED, bone: HEAD, hex: 0x2a1a12 });
    b.add(ball(s * 0.073, 1.248, -0.002, 0.012, 0.022, 0.016, 3, 2), { slot: SKIN, bone: HEAD });
  }
  b.add(bx(0.034, 0.008, 0.008, 0, 1.2, 0.074), { slot: FIXED, bone: HEAD, hex: 0x6a3a30 });
  if (hat !== 'hood') {
    b.add(loft([[1.185, 0.052, 0.03, -0.058], [1.25, 0.079, 0.072, -0.02], [1.31, 0.075, 0.084, -0.01], [1.362, 0.038, 0.048, -0.008]], 7), { slot: HAIR, bone: HEAD });
    if (wab) { // loose to the shoulders
      b.add(loft([[1.07, 0.085, 0.022, -0.075], [1.16, 0.09, 0.045, -0.055], [1.27, 0.08, 0.055, -0.035]], 7, true, false, Math.PI * 1.3, Math.PI * 0.35), { slot: HAIR, bone: HEAD });
    } else {
      b.add(rod([0, 1.21, -0.082], [0, 1.135, -0.098], 0.018, 0.012, 4, true), { slot: HAIR, bone: HEAD, shade: 0.7 });
      b.add(bx(0.055, 0.022, 0.012, 0, 1.2, -0.095), { slot: FIXED, bone: HEAD, hex: 0x14100e });
    }
  }

  // ---- hats
  if (hat === 'cocked' || hat === 'felt') {
    const R = hat === 'cocked' ? 0.135 : v.coat === 'frock' ? 0.15 : 0.138;
    const rings: Ring[] = [[0, 0.07, 0.074], [0, R * 0.74, R * 0.74], [0, R, R]];
    const brim = loft(rings, 12, false, false);
    const p = brim.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z), a = Math.atan2(x, z), k = Math.max(0, (d - 0.072) / (R - 0.072));
      if (hat === 'cocked') { // three cocked sides, point forward
        const up = Math.cos((a * 3) / 2) ** 2; // 1 at the three corners
        const fold = 1 - up;
        p.setXYZ(i, x * (1 - fold * 0.34 * k), 1.318 + fold * 0.07 * k * k, z * (1 - fold * 0.34 * k));
      } else p.setXYZ(i, x, 1.318 - k * k * 0.02 + Math.sin(a * 2 + 1) * 0.008 * k, z);
    }
    brim.computeVertexNormals();
    b.add(brim, { slot: HAT, bone: HEAD });
    if (hat === 'cocked') { // pale binding on the cocked edge
      const edge: number[] = [], start = 12 * 2;
      for (let i = start; i < start + 12; i++) edge.push(p.getX(i), p.getY(i), p.getZ(i));
      for (let i = 0; i < 12; i++) {
        const a = i * 3, c = ((i + 1) % 12) * 3;
        b.add(rod([edge[a], edge[a + 1], edge[a + 2]], [edge[c], edge[c + 1], edge[c + 2]], 0.006, 0.006, 3),
          { slot: FIXED, bone: HEAD, hex: kind === 'marine' ? 0xc9c4b4 : 0x8a7a5a });
      }
    }
    b.add(loft([[1.316, 0.075, 0.08], [1.375, 0.068, 0.072], [1.4, 0.045, 0.048]], 7, false, true), { slot: HAT, bone: HEAD, shade: 1.12 });
    b.add(cyl(0.077, 0.078, 0.018, 7, 0, 1.333, 0).scale(1, 1, 1.04).translate(0, 0, -0.0001), { slot: FIXED, bone: HEAD, hex: kind === 'marine' ? 0xd8d2c0 : 0x17110c });
    if (kind === 'marine') b.add(ball(0.072, 1.352, 0.04, 0.02, 0.02, 0.012, 5, 3), { slot: FIXED, bone: HEAD, hex: 0x10101a });
  } else if (hat === 'tuque') {
    b.add(loft([[1.3, 0.082, 0.09, -0.006], [1.34, 0.083, 0.092, -0.008]], 7, false, false), { slot: HAT, bone: HEAD, shade: 0.75 });
    b.add(loft([[1.335, 0.077, 0.086, -0.008], [1.395, 0.058, 0.064, -0.02], [1.428, 0.03, 0.034, -0.055]], 7, false, true), { slot: HAT, bone: HEAD });
    b.add(rod([0, 1.42, -0.055], [0.02, 1.33, -0.14], 0.026, 0.018, 5), { slot: HAT, bone: HEAD, shade: 0.9 });
  } else if (hat === 'hood') {
    b.add(loft([[1.12, 0.11, 0.088, -0.028], [1.22, 0.093, 0.093, -0.022], [1.31, 0.089, 0.103, -0.01], [1.375, 0.062, 0.075, -0.012], [1.405, 0.018, 0.028, -0.04]], 9, false, true, 4.65, 0.82),
      { slot: TRIM, bone: HEAD, shade: 1.08 });
  }
  if (v.hoodDown) { // the capote's hood lies down the back
    b.add(loft([[0.9, 0.012, 0.01, -0.1], [1.0, 0.075, 0.036, -0.112], [1.12, 0.11, 0.05, -0.085], [1.15, 0.07, 0.03, -0.062]], 8), { slot: COAT, bone: TORSO, shade: 0.86 });
  }

  // ---- arms
  for (const s of [1, -1]) {
    const ua = s > 0 ? UAL : UAR, fa = s > 0 ? FAL : FAR, x = s * SH_X;
    b.add(loft([[WR_Y, 0.021, 0.021, 0, x * 1.14], [0.8, 0.033, 0.034, 0, x * 1.12], [EL_Y - 0.035, 0.032, 0.035, 0, x * 1.1]], 6, false, false), { ...sleeves, bone: fa });
    b.add(loft([[EL_Y - 0.035, 0.032, 0.035, 0, x * 1.1], [EL_Y + 0.035, 0.035, 0.038, 0, x * 1.09], [1.02, 0.042, 0.045, 0, x * 1.05], [SH_Y + 0.008, 0.043, 0.047, 0, x * 0.99], [SH_Y + 0.035, 0.018, 0.026, 0, x * 0.86]], 6, false, true),
      { ...sleeves, bone: ua, bone2: fa, w: (_x, y) => (EL_Y + 0.035 - y) / 0.07 });
    // deep turned-back cuffs
    if (coat !== 'vest') b.add(cyl(0.037, 0.043, coat === 'capote' ? 0.04 : 0.06, 6, x * 1.135, 0.73, 0, false), { slot: coat === 'marine' || coat === 'capote' ? TRIM : COAT, bone: fa, shade: coat === 'marine' || coat === 'capote' ? 1 : 1.3 });
    else b.add(cyl(0.028, 0.029, 0.028, 6, x * 1.14, 0.695, 0, false), { slot: FIXED, bone: fa, hex: 0xb9ae96 });
    if (wab && s > 0) b.add(cyl(0.041, 0.041, 0.02, 6, x * 1.09, 0.93, 0), { slot: FIXED, bone: ua, hex: 0xe4e4ea });
    b.add(ball(x * 1.145, 0.648, 0.006, 0.022, 0.034, 0.025, 5, 4), { slot: SKIN, bone: fa });
  }

  // ---- what he carries
  if (v.hold === 'sword') {
    b.add(rod([0, 0, -0.07], [0, 0, 0.03], 0.012, 0.012, 5), { slot: FIXED, bone: GUN, hex: 0x3a2414 });
    b.add(bx(0.11, 0.016, 0.022, 0, 0, 0.035), { slot: FIXED, bone: GUN, hex: 0xc9a75c });
    b.add(rod([0, 0, 0.04], [0, 0, 0.52], 0.013, 0.004, 4), { slot: FIXED, bone: GUN, hex: 0xd8dce4, shade: 1.25 });
    b.add(rod([0.13, 0.78, 0.0], [0.19, 0.5, -0.24], 0.016, 0.01, 4), { slot: FIXED, bone: PELVIS, hex: 0x2a1c10 }); // scabbard
    b.add(rod([-0.11, 1.09, 0.072], [0.12, 0.8, 0.096], 0.022, 0.022, 4), { slot: FIXED, bone: TORSO, hex: 0x9a2a22 }); // sash
    b.add(cyl(0.122, 0.124, 0.05, 11, 0, 0.8, 0).scale(1, 1, 0.8), { slot: FIXED, bone: TORSO, hex: 0x9a2a22 });
  } else if (v.hold === 'drum') {
    const drum = (g: THREE.BufferGeometry, hex: number, shade = 1) => b.add(g.rotateZ(0.32).rotateX(0.12).translate(0.05, 0.7, 0.2), { slot: FIXED, bone: PELVIS, hex, shade });
    drum(new THREE.CylinderGeometry(0.13, 0.13, 0.17, 14, 1, true), 0x8c3522, 1.15);
    for (const y of [-0.085, 0.085]) drum(new THREE.CylinderGeometry(0.137, 0.137, 0.028, 14, 1, true).translate(0, y, 0), 0xc9a75c);
    drum(new THREE.CircleGeometry(0.132, 14).rotateX(-Math.PI / 2).translate(0, 0.092, 0), 0xe6dabc, 1.15);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; drum(rod([Math.sin(a) * 0.133, -0.08, Math.cos(a) * 0.133], [Math.sin(a + 0.45) * 0.133, 0.08, Math.cos(a + 0.45) * 0.133], 0.005, 0.005, 3), 0xe0d2a8); }
    strap([-0.12, 1.11, 0.04], [0.0, 0.93, 0.11], [0.08, 0.78, 0.15], 0xd8cdb0);
    b.add(rod([0, 0, -0.03], [0, 0, 0.21], 0.011, 0.014, 4), { slot: FIXED, bone: GUN, hex: 0xd8b878 });
    b.add(rod([0, 0, -0.03], [0, 0, 0.21], 0.011, 0.014, 4), { slot: FIXED, bone: ROD, hex: 0xd8b878 });
  } else {
    musket(b);
    b.add(rod([0, 0.013, 0], [0, 0.013, 0.66], 0.006, 0.006, 4), { slot: FIXED, bone: ROD, hex: 0xc8ccd4 });
  }
  return b.merge();
}

/** a few dozen triangles a man, only ever drawn into the shadow map */
function buildProxy(): THREE.BufferGeometry {
  const b = new Body();
  const limb = (bone: number, x: number, y0: number, y1: number, r0: number, r1: number) =>
    b.add(loft([[y0, r0, r0, 0, x], [y1, r1, r1, 0, x]], 4, false, false), { slot: FIXED, bone });
  limb(THL, 0.072, KNEE_Y, HIP_Y, 0.055, 0.075); limb(THR, -0.072, KNEE_Y, HIP_Y, 0.055, 0.075);
  limb(SHL, 0.078, 0.02, KNEE_Y, 0.04, 0.05); limb(SHR, -0.078, 0.02, KNEE_Y, 0.04, 0.05);
  limb(UAL, 0.16, EL_Y, SH_Y, 0.04, 0.05); limb(UAR, -0.16, EL_Y, SH_Y, 0.04, 0.05);
  limb(FAL, 0.168, WR_Y - 0.04, EL_Y, 0.03, 0.04); limb(FAR, -0.168, WR_Y - 0.04, EL_Y, 0.03, 0.04);
  b.add(loft([[0.5, 0.17, 0.13], [0.82, 0.11, 0.09], [1.06, 0.16, 0.1], [1.14, 0.08, 0.06]], 6), { slot: FIXED, bone: TORSO });
  b.add(loft([[1.17, 0.05, 0.05], [1.26, 0.078, 0.085], [1.33, 0.135, 0.135], [1.4, 0.05, 0.05]], 6), { slot: FIXED, bone: HEAD });
  b.add(rod([0, 0, -0.3], [0, 0, 0.74], 0.028, 0.02, 3), { slot: FIXED, bone: GUN });
  return b.merge();
}

// ---------------------------------------------------------------- posing
export const P = {
  py: 0, px: 1, pz: 2, pp: 3, pr: 4, tp: 5, ty: 6, tr: 7, hp: 8, hy: 9,
  flx: 10, fly: 11, flz: 12, frx: 13, fry: 14, frz: 15,
  lx: 16, ly: 17, lz: 18, rx: 19, ry: 20, rz: 21,
  gx: 22, gy: 23, gz: 24, dx: 25, dy: 26, dz: 27,
  kneel: 28, rod: 29, rodZ: 30,
} as const;
export const NPOSE = 31;

export type Action = 'stand' | 'ready' | 'march' | 'run' | 'aim' | 'load' | 'club' | 'flee' | 'bowed' | 'carried' | 'helper' | 'down';

export interface PoseIn {
  action: Action;
  kneel: boolean;
  /** walk cycle phase */
  phase: number;
  /** seconds, already offset per man */
  t: number;
  /** 0..1 through loading */
  load: number;
  /** 1 just fired, 0 settled */
  recoil: number;
  /** ground speed, for the stride */
  speed: number;
  hold: 'musket' | 'sword' | 'drum';
}

/** write the wanted pose of a man into `o` (the caller blends towards it) */
export function poseTarget(o: Float32Array, i: PoseIn) {
  const set3 = (k: number, x: number, y: number, z: number) => { o[k] = x; o[k + 1] = y; o[k + 2] = z; };
  const { action, t, phase } = i;
  const breathe = Math.sin(t * 1.7) * 0.004;
  o[P.py] = HIP_Y + breathe; o[P.px] = 0; o[P.pz] = 0; o[P.pp] = 0; o[P.pr] = 0;
  o[P.tp] = 0.04; o[P.ty] = 0; o[P.tr] = Math.sin(t * 0.8) * 0.02; o[P.hp] = 0; o[P.hy] = Math.sin(t * 0.47) * 0.22;
  set3(P.flx, 0.1, ANKLE_Y, 0.04); set3(P.frx, -0.1, ANKLE_Y, -0.04);
  set3(P.lx, 0.19, 0.69, 0.04); set3(P.rx, -0.19, 0.69, 0.04);
  set3(P.gx, -0.19, 0.69, 0.04); set3(P.dx, 0.05, 1, 0.12);
  o[P.kneel] = 0; o[P.rod] = 0; o[P.rodZ] = 0;

  if (action === 'march' || action === 'run' || action === 'flee' || action === 'helper' || action === 'carried') {
    const run = action === 'run' || action === 'flee';
    const amp = run ? 0.25 : action === 'carried' ? 0.09 : Math.min(0.17, 0.08 + i.speed * 0.05);
    const s = Math.sin(phase), c = Math.cos(phase);
    set3(P.flx, 0.08, ANKLE_Y + Math.max(0, c) * (run ? 0.2 : 0.08), s * amp);
    set3(P.frx, -0.08, ANKLE_Y + Math.max(0, -c) * (run ? 0.2 : 0.08), -s * amp);
    o[P.py] = HIP_Y - (run ? 0.06 : 0.025) + Math.abs(c) * (run ? 0.075 : 0.03);
    o[P.tp] = run ? 0.32 : 0.09; o[P.ty] = s * 0.12; o[P.hy] = 0; o[P.hp] = run ? -0.18 : 0;
    if (action === 'march') { // shouldered on the left, right arm swinging
      set3(P.gx, 0.155, 0.95, 0.12); set3(P.dx, 0.06, 0.82, -0.55);
      set3(P.lx, 0.15, 0.89, 0.13); set3(P.rx, -0.2, 0.72, -s * 0.18);
    } else if (action === 'run') { // at the trail, both hands
      set3(P.rx, -0.19, 0.78, -0.04 - s * 0.06); set3(P.gx, -0.19, 0.78, -0.04 - s * 0.06); set3(P.dx, 0.12, 0.28, 0.95);
      set3(P.lx, 0.1, 0.92, 0.22 + s * 0.05);
    } else if (action === 'flee') { // musket dragging, looking back over the shoulder
      set3(P.rx, -0.22, 0.72, -0.08 - s * 0.14); set3(P.gx, -0.22, 0.72, -0.08 - s * 0.14); set3(P.dx, -0.08, -0.12, 1);
      set3(P.lx, 0.24, 0.86, s * 0.24); o[P.hy] = Math.sin(t * 1.9) > 0.6 ? 1.1 : 0.1; o[P.tp] = 0.42;
    } else if (action === 'helper') { // left arm round the hurt man
      set3(P.lx, 0.34, 0.98, -0.02); set3(P.rx, -0.02, 1.02, 0.2);
      set3(P.gx, -0.19, 0.72, 0.0); set3(P.dx, 0.02, 0.5, -1); o[P.tp] = 0.2; o[P.tr] = -0.06;
    } else { // hurt: an arm over his friend's shoulder, one leg dragging
      set3(P.rx, -0.31, 1.13, -0.03); set3(P.lx, 0.04, 0.86, 0.15);
      set3(P.frx, -0.07, ANKLE_Y, -0.16 - Math.abs(s) * 0.04);
      o[P.py] = HIP_Y - 0.07; o[P.tp] = 0.34; o[P.tr] = 0.13; o[P.hp] = 0.3;
      set3(P.gx, 0.1, 0.4, 0); set3(P.dx, 0, -1, 0);
    }
  } else if (action === 'ready') { // across the body
    set3(P.rx, -0.11, 0.8, 0.13); set3(P.gx, -0.11, 0.8, 0.13); set3(P.dx, 0.56, 0.74, 0.3);
    set3(P.lx, 0.055, 1.0, 0.205);
    set3(P.flx, 0.11, ANKLE_Y, 0.09); set3(P.frx, -0.11, ANKLE_Y, -0.08);
    o[P.ty] = -0.18; o[P.hy] *= 0.5;
  } else if (action === 'stand') { // resting on the piece
    set3(P.gx, 0.11, 0.37, 0.17); set3(P.dx, 0.0, 1, -0.04);
    set3(P.lx, 0.13, 0.9, 0.17); set3(P.rx, -0.19, 0.7, 0.02);
  } else if (action === 'aim') {
    const r = i.recoil;
    set3(P.flx, 0.1, ANKLE_Y, 0.17); set3(P.frx, -0.13, ANKLE_Y, -0.15);
    o[P.py] = HIP_Y - 0.035; o[P.ty] = -0.42; o[P.tp] = 0.14 - r * 0.34; o[P.hy] = 0.34; o[P.hp] = 0.16 - r * 0.3; o[P.tr] = -0.02;
    // the piece runs straight ahead of the man (the torso is turned, so turn the line back)
    const yaw = 0.42, up = r * 0.55, back = r * 0.11;
    const gx = -0.085, gy = 1.115 + r * 0.04, gz = 0.17 - back;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    set3(P.gx, gx, gy, gz); set3(P.dx, fx, up, fz);
    set3(P.rx, gx, gy - 0.02, gz - 0.015);
    set3(P.lx, gx + fx * 0.28, gy - 0.04 + up * 0.28, gz + fz * 0.28);
  } else if (action === 'load') {
    const l = i.load;
    set3(P.flx, 0.11, ANKLE_Y, 0.12); set3(P.frx, -0.11, ANKLE_Y, -0.09);
    set3(P.gx, 0.24, 0.32, 0.18); set3(P.dx, 0.05, 1, -0.02);
    set3(P.lx, 0.27, 0.9, 0.19);
    o[P.hy] = 0.3; o[P.tp] = 0.14; o[P.ty] = -0.12;
    if (l < 0.26) { // bite the cartridge
      set3(P.rx, -0.035, 1.195, 0.14); o[P.hp] = 0.26; o[P.tp] = 0.08; o[P.hy] = -0.25 + Math.sin(t * 14) * 0.07;
      set3(P.gx, 0.26, 0.34, 0.17);
    } else if (l < 0.5) { // pour it down the muzzle
      const k = Math.sin(t * 9) * 0.012;
      set3(P.rx, 0.21 + k, 1.11, 0.17); o[P.hp] = 0.3; o[P.hy] = 0.25; o[P.tp] = 0.18;
    } else { // draw the rammer and ram home
      const s = Math.sin(t * 8.5);
      const h = 1.2 + s * 0.13;
      set3(P.rx, 0.2, h, 0.175); o[P.rod] = 1; o[P.rodZ] = h - 0.32 - 0.66; o[P.hp] = 0.24; o[P.tp] = 0.14 - s * 0.07; o[P.py] = HIP_Y - 0.02 + s * 0.012;
    }
  } else if (action === 'club') {
    // wind up over the shoulder, then drive the butt down and through
    const c = (t * 1.05) % 1;
    const up = c < 0.55 ? Math.sin((c / 0.55) * Math.PI / 2) : Math.max(0, 1 - (c - 0.55) / 0.16);
    set3(P.flx, 0.11, ANKLE_Y, 0.2); set3(P.frx, -0.13, ANKLE_Y, -0.17);
    o[P.py] = HIP_Y - 0.1 + up * 0.06; o[P.tp] = 0.42 - up * 0.55; o[P.ty] = -0.5 * up + 0.2 * (1 - up); o[P.hp] = -0.15 + 0.15 * up; o[P.hy] = 0;
    const hx = -0.09 * up, hy = 0.86 + up * 0.5, hz = 0.33 - up * 0.3;
    // muzzle held in the hands, butt swinging: the barrel points away from the butt
    const dx = 0.06, dy = -0.25 + (1 - up) * 0.55 - up * 0.45, dz = -1 + up * 1.6;
    const n = Math.hypot(dx, dy, dz);
    set3(P.dx, dx / n, dy / n, dz / n);
    set3(P.gx, hx - (dx / n) * 0.5, hy - (dy / n) * 0.5, hz - (dz / n) * 0.5);
    set3(P.rx, hx, hy, hz); set3(P.lx, hx + (dx / n) * -0.14 + 0.03, hy + (dy / n) * -0.14, hz + (dz / n) * -0.14);
  } else if (action === 'bowed') {
    o[P.tp] = 0.55; o[P.hp] = 0.3; set3(P.gx, 0.1, 0.4, 0.3); set3(P.dx, -0.15, 1, 0.1); set3(P.lx, 0.07, 0.85, 0.3); set3(P.rx, -0.14, 0.72, 0.12);
  } else if (action === 'down') { // thrown limp
    set3(P.lx, 0.25, 0.74, 0.1); set3(P.rx, -0.04, 0.95, 0.15);
    set3(P.flx, 0.11, ANKLE_Y, 0.02); set3(P.frx, -0.13, 0.24, 0.02);
    set3(P.gx, -0.46, 0.3, 0.02); set3(P.dx, -0.35, 0.93, 0); o[P.hy] = 0.7; o[P.tr] = 0.12; o[P.tp] = -0.05;
  }

  if (i.kneel && action !== 'march' && action !== 'run' && action !== 'flee' && action !== 'down') {
    const drop = action === 'load' ? 0.25 : 0.29;
    o[P.kneel] = 1; o[P.py] = HIP_Y - drop;
    o[P.ly] -= drop; o[P.ry] -= drop; o[P.gy] -= drop;
    set3(P.flx, 0.12, ANKLE_Y, 0.25); set3(P.frx, -0.1, 0.06, -0.33);
    if (action === 'load') { o[P.gy] = 0.3; o[P.ly] = 0.68; o[P.ry] = Math.max(0.6, o[P.ry]); o[P.rodZ] -= 0.02; }
    if (action === 'bowed') o[P.gy] = 0.3;
  }

  if (i.hold === 'sword') {
    if (action === 'aim' || action === 'load') { // high sword: hold, then drop it to give the word
      const drop = action === 'load' ? 1 : i.recoil;
      set3(P.rx, -0.24, 1.36 - drop * 0.5, 0.1 + drop * 0.22); set3(P.lx, 0.19, 0.74, 0.04);
      set3(P.dx, 0.05, 1 - drop * 0.9, 0.2 + drop * 0.8); o[P.ty] = 0; o[P.hy] = 0; o[P.tp] = 0.04;
    } else if (action === 'club' || action === 'run') {
      const w = Math.sin(t * 6);
      set3(P.rx, -0.22, 1.3 + w * 0.08, 0.16); set3(P.dx, 0.1, 0.7, 0.6 + w * 0.4); set3(P.lx, 0.24, 0.9, -0.08);
    } else {
      set3(P.rx, -0.2, 0.74, 0.1); set3(P.dx, 0.0, 0.35, 0.95); set3(P.lx, 0.19, 0.74, 0.04);
    }
    o[P.gx] = o[P.rx]; o[P.gy] = o[P.ry]; o[P.gz] = o[P.rz]; o[P.rod] = 0;
  } else if (i.hold === 'drum' && action !== 'down' && action !== 'carried') {
    const beat = action === 'flee' || action === 'bowed' ? 0 : 1;
    const a = Math.max(0, Math.sin(t * 9.4)), c = Math.max(0, Math.sin(t * 9.4 + Math.PI));
    const d = o[P.py] - HIP_Y;
    set3(P.rx, -0.1, 0.89 + a * 0.13 * beat + d, 0.19); set3(P.lx, 0.19, 0.91 + c * 0.13 * beat + d, 0.17);
    o[P.gx] = o[P.rx]; o[P.gy] = o[P.ry]; o[P.gz] = o[P.rz];
    set3(P.dx, 0.45, -0.3 + a * 0.5, 0.75);
    o[P.rod] = 1; o[P.ty] *= 0.3; o[P.tp] = 0.03;
  }
}

// ---------------------------------------------------------------- the instanced, skinned draw
export interface Palette { coat: number; legs: number; hose: number; skin: number; hat: number; trim: number; vest: number; hair: number }

export interface Figures {
  begin(): void;
  /** draw one man: `root` places his feet, `pose` is NPOSE numbers, fade 0..1 */
  put(v: VariantName, root: THREE.Matrix4, pose: Float32Array, pal: Float32Array, fade: number): void;
  end(): void;
  /** shared by the figure and smoke shaders: xyz position, w brightness */
  flashes: THREE.Vector4[];
}

export const paletteArray = (p: Palette): Float32Array => {
  const out = new Float32Array(32);
  const c = new THREE.Color();
  [p.coat, p.legs, p.hose, p.skin, p.hat, p.trim, p.vest, p.hair].forEach((hex, i) => {
    c.setHex(hex);
    out.set([c.r, c.g, c.b, 1], i * 4);
  });
  return out;
};

const HEADER = /* glsl */ `
attribute vec3 aSkin;
attribute float aSlot;
attribute float aRow;
uniform highp sampler2D uBones;
varying float vFade;
varying vec3 vRest;
varying vec3 vAt;
mat4 boneMat(int b, int row) {
  return transpose(mat4(texelFetch(uBones, ivec2(b * 3, row), 0), texelFetch(uBones, ivec2(b * 3 + 1, row), 0),
    texelFetch(uBones, ivec2(b * 3 + 2, row), 0), vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 skinMat() {
  int row = int(aRow + 0.5);
  mat4 m = boneMat(int(aSkin.x + 0.5), row);
  if (aSkin.z > 0.001) m = m * (1.0 - aSkin.z) + boneMat(int(aSkin.y + 0.5), row) * aSkin.z;
  return m;
}`;

export function createFigures(scene: THREE.Object3D, capacity = 180): Figures {
  const data = new Float32Array(ROW * capacity * 4);
  const tex = new THREE.DataTexture(data, ROW, capacity, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  const flashes = Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, 0));
  const uniforms = { uBones: { value: tex }, uFlash: { value: flashes } };

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.75 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + HEADER)
      .replace('#include <color_vertex>', `#include <color_vertex>
        mat4 skin = skinMat();
        int rowC = int(aRow + 0.5);
        if (aSlot < 7.5) vColor.rgb *= texelFetch(uBones, ivec2(39 + int(aSlot + 0.5), rowC), 0).rgb;
        vFade = texelFetch(uBones, ivec2(39, rowC), 0).a;
        vRest = position;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mat3(skin) * normal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = (skin * vec4(position, 1.0)).xyz;\n vAt = transformed;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 uFlash[8];
        varying float vFade;
        varying vec3 vRest;
        varying vec3 vAt;
        float h13(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vFade < 0.999 && vFade <= fract(52.983 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005837))))) discard;
        // weave and wear
        diffuseColor.rgb *= 0.86 + 0.28 * h13(floor(vRest * 46.0)) * 0.6 + 0.08 * h13(floor(vRest * 13.0));`)
      .replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight += (diffuseColor.rgb * 0.7 + 0.03) * vec3(1.0, 0.82, 0.55) * rim * 0.9;
        outgoingLight += diffuseColor.rgb * 0.07;
        for (int i = 0; i < 8; i++) {
          vec3 d = uFlash[i].xyz - vAt;
          outgoingLight += (diffuseColor.rgb + 0.04) * vec3(1.0, 0.62, 0.25) * uFlash[i].w * 5.0 / (1.0 + dot(d, d) * 1.6);
        }
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'casco-figure';

  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + HEADER)
      .replace('#include <begin_vertex>', 'vec3 transformed = (skinMat() * vec4(position, 1.0)).xyz;\n vFade = 1.0; vRest = position; vAt = transformed;');
  };
  depth.customProgramCacheKey = () => 'casco-figure-depth';

  const make = (geo: THREE.BufferGeometry, max: number, mat: THREE.Material) => {
    const rows = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    rows.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aRow', rows);
    const mesh = new THREE.InstancedMesh(geo, mat, max);
    const id = new THREE.Matrix4();
    for (let i = 0; i < max; i++) mesh.setMatrixAt(i, id);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, rows, n: 0 };
  };

  const names = Object.keys(VARIANTS) as VariantName[];
  const meshes = {} as Record<VariantName, ReturnType<typeof make>>;
  for (const name of names) {
    const small = name === 'townDrum' || name === 'townCaptain';
    meshes[name] = make(buildBody(VARIANTS[name]), small ? 24 : 96, material);
    meshes[name].mesh.receiveShadow = false;
  }
  // the shadow caster: invisible to the camera, a fraction of the triangles
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const proxy = make(buildProxy(), capacity, ghost);
  // collapse it in the colour pass so it costs no fill
  ghost.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition = vec4(0.0); gl_Position = vec4(0.0, 0.0, -2.0, 1.0);');
  };
  proxy.mesh.castShadow = true;
  const proxyCount = proxy.mesh.geometry.index!.count;
  proxy.mesh.onBeforeRender = () => proxy.mesh.geometry.setDrawRange(0, 0);
  proxy.mesh.onBeforeShadow = () => proxy.mesh.geometry.setDrawRange(0, proxyCount);
  proxy.mesh.customDepthMaterial = depth;

  // scratch
  const M = THREE.Matrix4, V = THREE.Vector3, Q = THREE.Quaternion;
  const pelvisM = new M(), torsoM = new M(), tmp = new M(), tmp2 = new M(), local = new M(), W = new M();
  const boneM = Array.from({ length: BONES }, () => new M());
  const q = new Q(), e = new THREE.Euler(0, 0, 0, 'YXZ'), one = new V(1, 1, 1);
  const a = new V(), b = new V(), c = new V(), d = new V(), pole = new V(), elbow = new V(), wrist = new V(), knee = new V(), foot = new V(), hip = new V();
  const gx = new V(), gy = new V(), gz = new V();
  const DOWN = new V(0, -1, 0);

  /** bone turned so that its rest direction (straight down) points from `from` to `to` */
  function aimBone(out: THREE.Matrix4, from: THREE.Vector3, to: THREE.Vector3, rx: number, ry: number) {
    d.subVectors(to, from).normalize();
    q.setFromUnitVectors(DOWN, d);
    out.compose(from, q, one);
    out.multiply(tmp2.makeTranslation(-rx, -ry, 0));
  }
  /** two bone solve: middle joint into `mid`, reachable end into `end` */
  function ik(from: THREE.Vector3, to: THREE.Vector3, l1: number, l2: number, mid: THREE.Vector3, end: THREE.Vector3) {
    d.subVectors(to, from);
    const raw = d.length() || 1e-4;
    d.divideScalar(raw);
    const len = Math.min(l1 + l2 - 0.002, Math.max(Math.abs(l1 - l2) + 0.02, raw));
    const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
    const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    c.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
    end.copy(from).addScaledVector(d, len);
    mid.copy(from).addScaledVector(d, x).addScaledVector(c, h);
  }

  let total = 0;

  function solve(o: Float32Array, hold: 'musket' | 'sword' | 'drum') {
    // hips
    e.set(o[P.pp], 0, o[P.pr]);
    pelvisM.compose(a.set(o[P.px], o[P.py], o[P.pz]), q.setFromEuler(e), one).multiply(tmp.makeTranslation(0, -HIP_Y, 0));
    boneM[PELVIS].copy(pelvisM);
    // chest, turning about the small of the back
    e.set(o[P.tp], o[P.ty], o[P.tr]);
    torsoM.copy(pelvisM).multiply(tmp.compose(a.set(0, SPINE_Y, 0), q.setFromEuler(e), one)).multiply(tmp2.makeTranslation(0, -SPINE_Y, 0));
    boneM[TORSO].copy(torsoM);
    e.set(o[P.hp], o[P.hy], 0);
    boneM[HEAD].copy(torsoM).multiply(tmp.compose(a.set(0, NECK_Y, 0), q.setFromEuler(e), one)).multiply(tmp2.makeTranslation(0, -NECK_Y, 0));
    // arms, solved in the chest's own space
    for (let side = 0; side < 2; side++) {
      const s = side ? -1 : 1;
      a.set(s * SH_X, SH_Y, 0);
      b.set(o[side ? P.rx : P.lx], o[side ? P.ry : P.ly], o[side ? P.rz : P.lz]);
      pole.set(s * 0.8, -0.45, -0.6);
      ik(a, b, SH_Y - EL_Y, EL_Y - WR_Y + 0.02, elbow, wrist);
      aimBone(local, a, elbow, s * SH_X, SH_Y);
      boneM[side ? UAR : UAL].copy(torsoM).multiply(local);
      aimBone(local, elbow, wrist, s * SH_X * 1.1, EL_Y);
      boneM[side ? FAR : FAL].copy(torsoM).multiply(local);
    }
    // legs, solved on the ground
    const k = o[P.kneel];
    for (let side = 0; side < 2; side++) {
      const s = side ? -1 : 1;
      hip.set(s * 0.068, HIP_Y, 0).applyMatrix4(pelvisM);
      foot.set(o[side ? P.frx : P.flx], o[side ? P.fry : P.fly], o[side ? P.frz : P.flz]);
      pole.set(s * 0.1, 0, 1);
      ik(hip, foot, HIP_Y - KNEE_Y, KNEE_Y - ANKLE_Y, knee, wrist);
      if (side && k > 0.001) { // the right knee goes to the ground
        knee.lerp(a.set(-0.09, 0.075, 0.02), k);
        wrist.lerp(foot, k);
      }
      aimBone(boneM[side ? THR : THL], hip, knee, s * 0.074, HIP_Y);
      aimBone(boneM[side ? SHR : SHL], knee, wrist, s * 0.078, KNEE_Y);
    }
    // the piece, the sword or the sticks
    gz.set(o[P.dx], o[P.dy], o[P.dz]).normalize();
    if (Math.abs(gz.y) > 0.93) gy.set(0, 0, -1); else gy.set(0, 1, 0);
    gx.crossVectors(gy, gz).normalize();
    gy.crossVectors(gz, gx);
    local.makeBasis(gx, gy, gz).setPosition(o[P.gx], o[P.gy], o[P.gz]);
    boneM[GUN].copy(torsoM).multiply(local);
    if (hold === 'drum') {
      local.compose(a.set(o[P.lx], o[P.ly], o[P.lz]), q.setFromEuler(e.set(0.35, -0.55, 0)), one);
      boneM[ROD].copy(torsoM).multiply(local);
    } else if (o[P.rod] > 0.5) {
      local.makeBasis(gx, gy, gz).setPosition(o[P.gx], o[P.gy] + o[P.rodZ], o[P.gz]);
      boneM[ROD].copy(torsoM).multiply(local);
    } else boneM[ROD].makeScale(0, 0, 0);
  }

  return {
    flashes,
    begin() {
      total = 0;
      for (let i = 0; i < names.length; i++) meshes[names[i]].n = 0;
    },
    put(name, root, pose, pal, fade) {
      const m = meshes[name];
      if (total >= capacity || m.n >= m.rows.count || fade <= 0.01) return;
      const row = total++;
      const v = VARIANTS[name] as Variant;
      solve(pose, v.hold ?? 'musket');
      let at = row * ROW * 4;
      for (let i = 0; i < BONES; i++, at += 12) {
        const el = W.multiplyMatrices(root, boneM[i]).elements;
        data[at] = el[0]; data[at + 1] = el[4]; data[at + 2] = el[8]; data[at + 3] = el[12];
        data[at + 4] = el[1]; data[at + 5] = el[5]; data[at + 6] = el[9]; data[at + 7] = el[13];
        data[at + 8] = el[2]; data[at + 9] = el[6]; data[at + 10] = el[10]; data[at + 11] = el[14];
      }
      for (let i = 0; i < 32; i++) data[at + i] = pal[i];
      data[at + 3] = fade;
      m.rows.array[m.n++] = row;
    },
    end() {
      for (let i = 0; i < names.length; i++) {
        const m = meshes[names[i]];
        m.mesh.count = m.n;
        m.mesh.visible = m.n > 0;
        if (m.n) m.rows.needsUpdate = true;
      }
      for (let i = 0; i < total; i++) proxy.rows.array[i] = i;
      proxy.mesh.count = total;
      proxy.mesh.visible = total > 0;
      proxy.rows.needsUpdate = true;
      tex.needsUpdate = true;
    },
  };
}
