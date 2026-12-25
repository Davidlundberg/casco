// Tree, bush and crop shapes, each one geometry on the shared atlas, stamped out as instances per map cell.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './noise';
import { tube } from './geo';
import { cutoutTexture, leaf } from './foliage';

/** atlas quadrants: leaves, needles (top), bark, bare twigs (bottom) */
export function treeAtlas(): THREE.DataTexture {
  const S = 1024, H = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const r = rng(111);
  // texture v runs upward, the canvas downward: quadrant (u0, v0) sits at canvas y = H
  const quad = (u: number, v: number, fn: () => void) => { g.save(); g.translate(u * H, (1 - v) * H); g.beginPath(); g.rect(0, 0, H, H); g.clip(); fn(); g.restore(); };
  g.lineCap = 'round';
  quad(0, 0, () => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      g.strokeStyle = '#8a7a60'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(256, 256); g.quadraticCurveTo(256 + Math.cos(a + 0.4) * 90, 256 + Math.sin(a + 0.4) * 90, 256 + Math.cos(a) * 180, 256 + Math.sin(a) * 180); g.stroke();
    }
    for (let i = 0; i < 135; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 186, t = i / 135;
      leaf(g, 256 + Math.cos(a) * d, 256 + Math.sin(a) * d, a + (r() - 0.5) * 1.6, 60 + r() * 30, 25 + r() * 10, 52 + r() * 40, 50 + t * 34 + r() * 10, 16);
    }
  });
  quad(1, 0, () => {
    g.strokeStyle = '#6a5a44'; g.lineWidth = 9; g.beginPath(); g.moveTo(8, 256); g.lineTo(440, 256); g.stroke();
    for (let i = 0; i < 96; i++) {
      const t = i / 96, x = 30 + t * 400 + (r() - 0.5) * 30, spread = (1 - Math.abs(t - 0.45) * 1.25) * 165;
      const y = 256 + (r() - 0.5) * 2 * Math.max(30, spread), dir = y < 256 ? -0.55 : 0.55, light = 42 + r() * 26 + (y < 256 ? 10 : 0);
      g.strokeStyle = '#6a5a44'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 42, 256); g.lineTo(x, y); g.stroke();
      for (let k = 0; k < 24; k++) {
        const a = dir + (r() - 0.5) * 2.4, l = 56 * (0.6 + r() * 0.55);
        g.strokeStyle = `hsl(${80 + r() * 50} 12% ${light + r() * 22}%)`; g.lineWidth = 3.6;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
    }
  });
  quad(0, 1, () => {
    g.fillStyle = '#c2bdb4'; g.fillRect(0, 0, H, H);
    for (let i = 0; i < 700; i++) {
      const x = r() * H, y = r() * H, l = 20 + r() * 90;
      g.strokeStyle = r() < 0.6 ? `rgba(40,30,22,${0.25 + r() * 0.5})` : `rgba(255,250,240,${0.25 + r() * 0.4})`; g.lineWidth = 2 + r() * 7;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 10, y + l); g.stroke();
    }
  });
  quad(1, 1, () => {
    g.strokeStyle = '#d8d0c4';
    const branch = (x: number, y: number, a: number, len: number, w: number) => {
      const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
      g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      if (w < 2.6) return;
      branch(nx, ny, a - 0.35 - r() * 0.4, len * 0.74, w * 0.66);
      branch(nx, ny, a + 0.35 + r() * 0.4, len * 0.74, w * 0.66);
    };
    for (let i = 0; i < 6; i++) branch(256, 256, (i / 6) * Math.PI * 2 + r() * 0.5, 74, 10);
  });
  const t = cutoutTexture(cv, 0.45);
  return t;
}

const QUAD: [number, number][] = [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]];

interface Buf { pos: number[]; nor: number[]; uv: number[]; col: number[]; fx: number[]; idx: number[] }
const buf = (): Buf => ({ pos: [], nor: [], uv: [], col: [], fx: [], idx: [] });
function geom(b: Buf) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.setAttribute('fx', new THREE.Float32BufferAttribute(b.fx, 3));
  g.setIndex(b.idx);
  g.computeBoundingSphere();
  return g;
}
/** a card as rows of [left, right] points */
function strip(b: Buf, quad: number, rows: THREE.Vector3[][], nrm: THREE.Vector3[][], shade: number[], sway: number[], kind: number, hue: number, uFrom = 0) {
  const base = b.pos.length / 3, n = rows.length, [qu, qv] = QUAD[quad];
  for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) {
    const p = rows[i][s], m = nrm[i][s];
    b.pos.push(p.x, p.y, p.z); b.nor.push(m.x, m.y, m.z);
    b.uv.push(qu + 0.004 + (uFrom + (1 - uFrom) * (i / (n - 1))) * 0.492, qv + 0.004 + s * 0.492);
    b.col.push(shade[i], shade[i], shade[i]); b.fx.push(kind, hue, sway[i]);
  }
  for (let i = 0; i < n - 1; i++) { const a = base + i * 2; b.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
}
/** bark tube re-mapped into the atlas */
function limb(parts: THREE.BufferGeometry[], pts: THREE.Vector3[], radii: number[], sides: number, color: [number, number, number]) {
  const g = tube(pts, radii, sides, 1, false);
  const uv = g.attributes.uv as THREE.BufferAttribute, n = uv.count;
  const col = new Float32Array(n * 3), fx = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const tri = (v: number) => { const f = v * 0.5; const m = f - Math.floor(f); return m < 0.5 ? m * 2 : 2 - m * 2; };
    uv.setXY(i, 0.01 + tri(uv.getX(i)) * 0.48, 0.51 + tri(uv.getY(i)) * 0.48);
    col.set(color, i * 3); fx[i * 3] = 2;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('fx', new THREE.BufferAttribute(fx, 3));
  parts.push(g);
}

export interface Species {
  near: THREE.BufferGeometry; far: THREE.BufferGeometry; height: number; radius: number; pine: boolean;
  /** its own material when the far shape is a baked picture */
  farMat?: THREE.Material;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function clump(b: Buf, r: () => number, c: THREE.Vector3, rad: number, size: number, count: number, crown: THREE.Vector3, crownR: number, hue: number, sway: number, tint = 1, flat = 0.8) {
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < count; i++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2, rr = rad * (0.45 + 0.6 * Math.sqrt(r()));
    const p = c.clone().add(V(Math.sqrt(1 - u * u) * Math.cos(th), u * flat, Math.sqrt(1 - u * u) * Math.sin(th)).multiplyScalar(rr));
    e.set(-0.7 + (r() - 0.5) * 1.5, (r() - 0.5) * 2.2, r() * Math.PI * 2, 'YXZ'); q.setFromEuler(e);
    const s = size * (0.75 + r() * 0.5);
    const ax = V(s / 2, 0, 0).applyQuaternion(q), ay = V(0, s / 2, 0).applyQuaternion(q);
    const rows = [[p.clone().sub(ax).sub(ay), p.clone().sub(ax).add(ay)], [p.clone().add(ax).sub(ay), p.clone().add(ax).add(ay)]];
    const nrm = rows.map((row) => row.map((v) => v.clone().sub(crown).divideScalar(crownR).multiplyScalar(0.5).addScaledVector(v.clone().sub(c).divideScalar(rad), 0.75).add(V(0, 0.3, 0)).normalize()));
    const depth = Math.min(1, p.distanceTo(crown) / crownR);
    const low = Math.max(0, Math.min(1, ((p.y - crown.y) / crownR) * 0.6 + 0.62));
    const sh = (0.34 + 0.72 * depth * depth) * (0.2 + 0.98 * low) * (0.92 + r() * 0.16) * tint;
    strip(b, 0, rows, nrm, [sh, sh], [sway, sway], 0, hue);
  }
}

/** round spreading crown (maple, oak), tall vase (elm) or slim white birch */
function broadleaf(kind: 'maple' | 'elm' | 'birch', far: boolean, seed: number): THREE.BufferGeometry {
  const r = rng(seed), b = buf(), wood: THREE.BufferGeometry[] = [];
  const H = kind === 'maple' ? 4.0 : kind === 'elm' ? 5.2 : 4.6;
  const S = kind === 'maple' ? 1.6 : kind === 'elm' ? 1.9 : 0.95;
  const bark: [number, number, number] = kind === 'birch' ? [0.85, 0.82, 0.74] : kind === 'elm' ? [0.13, 0.1, 0.08] : [0.17, 0.12, 0.085];
  const trunkH = H * (kind === 'maple' ? 0.33 : kind === 'elm' ? 0.45 : 0.55), tr = H * (kind === 'birch' ? 0.026 : 0.047);
  const top = V((r() - 0.5) * 0.3, trunkH, (r() - 0.5) * 0.3);
  limb(wood, [V(0, -0.1, 0), V(0, 0.22, 0), top], [tr * 1.8, tr * 1.1, tr * 0.75], far ? 4 : 7, bark);
  const crown = V(top.x, H * (kind === 'elm' ? 0.72 : 0.67), top.z);
  const hue = kind === 'maple' ? 0 : kind === 'elm' ? 1 : 2;
  const limbs = kind === 'birch' ? 7 : 8;
  for (let i = 0; i <= limbs; i++) {
    let end: THREE.Vector3;
    const a = i * 2.39996 + r() * 0.5;
    if (kind === 'maple') {
      const up = i === limbs ? 0.95 : -0.35 + (i / limbs) * 1.05 + (r() - 0.5) * 0.3, f = Math.sqrt(Math.max(0.05, 1 - up * up));
      end = crown.clone().add(V(Math.cos(a) * f * S * 0.95, up * H * 0.29, Math.sin(a) * f * S * 0.95));
    } else if (kind === 'elm') {
      // limbs rise and arch out into a flat fan
      const ring = i === limbs ? 0.15 : 0.6 + r() * 0.45;
      end = V(crown.x + Math.cos(a) * S * ring, H * (0.72 + 0.16 * (1 - ring * ring) + r() * 0.12), crown.z + Math.sin(a) * S * ring);
    } else {
      const f = i / limbs;
      end = V(crown.x + Math.cos(a) * S * 0.6 * (1 - f * 0.7), H * (0.45 + 0.5 * f), crown.z + Math.sin(a) * S * 0.6 * (1 - f * 0.7));
    }
    const from = kind === 'birch' ? V(top.x, Math.min(end.y - 0.2, trunkH + (i / limbs) * H * 0.3), top.z) : top.clone().add(V(0, (i / limbs) * H * 0.14 - 0.1, 0));
    const mid = from.clone().lerp(end, 0.55).add(V(0, H * (kind === 'elm' ? 0.12 : 0.06), 0));
    if (!far) limb(wood, [from, mid, end], [tr * 0.5, tr * 0.28, 0.02], 4, bark);
    const cr = kind === 'birch' ? S * 0.45 : S * (kind === 'elm' ? 0.34 : 0.37) * (0.85 + r() * 0.4);
    const tint = 0.9 + r() * 0.2;
    if (far) clump(b, r, end, cr * 0.8, cr * 2.3, 3, crown, S * 1.1, hue, 0.3, tint);
    else clump(b, r, end, cr, S * (kind === 'birch' ? 0.46 : kind === 'elm' ? 0.39 : 0.52), kind === 'birch' ? 13 : 15, crown, S * 1.1, hue, 0.6, tint, kind === 'elm' ? 0.55 : 0.8);
  }
  if (kind !== 'elm') clump(b, r, crown, S * 0.55, far ? S * 1.4 : S * 0.5, far ? 3 : 18, crown, S * 1.1, hue, 0.4);
  if (kind === 'birch') clump(b, r, V(top.x, H * 0.95, top.z), S * 0.4, far ? S : S * 0.4, far ? 2 : 12, crown, S, hue, 0.6);
  return shadowFirst(mergeGeometries([...wood, geom(b)], false)!, wood.reduce((n, w) => n + w.index!.count, 0));
}

/** ragged white pine, or a dense narrow spruce */
function conifer(kind: 'pine' | 'spruce', far: boolean, seed: number): THREE.BufferGeometry {
  const r = rng(seed), b = buf(), wood: THREE.BufferGeometry[] = [];
  const spruce = kind === 'spruce';
  const H = spruce ? 4.6 : 6.6, bark: [number, number, number] = spruce ? [0.09, 0.065, 0.05] : [0.16, 0.105, 0.075];
  const tr = H * 0.026;
  const top = V((r() - 0.5) * 0.25, H, (r() - 0.5) * 0.25);
  limb(wood, [V(0, -0.1, 0), top.clone().multiplyScalar(0.55), top], [tr * 1.5, tr * 0.7, 0.02], far ? 4 : 7, bark);
  const tiers = far ? (spruce ? 5 : 6) : spruce ? 10 : 9;
  const spread = H * (spruce ? 0.22 : 0.25);
  let ang = r() * 7;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const h = H * ((spruce ? 0.14 : 0.3) + (spruce ? 0.84 : 0.69) * f) + (spruce ? 0 : (r() - 0.5) * 0.4);
    const n = far ? 3 : spruce ? 5 : f > 0.9 ? 3 : 4;
    const len0 = spread * (1 - f * 0.82) * (spruce ? 0.9 + r() * 0.2 : 0.6 + r() * 0.85);
    for (let i = 0; i < n; i++) {
      ang += (Math.PI * 2) / n + (r() - 0.5) * 0.7;
      const len = len0 * (0.75 + r() * 0.5) * (far ? 1.15 : 1);
      const dir = V(Math.cos(ang), 0, Math.sin(ang)), side = V(-dir.z, 0, dir.x);
      const axis = top.clone().multiplyScalar(h / H); axis.y = h;
      const droop = (spruce ? 0.42 - f * 0.3 : 0.28 - f * 0.45) * len;
      const rows: THREE.Vector3[][] = [], nrm: THREE.Vector3[][] = [];
      const tilt = (r() - 0.5) * 0.5, K = far ? 3 : 4;
      for (let k = 0; k < K; k++) {
        const s = k / (K - 1);
        const p = axis.clone().addScaledVector(dir, s * len * 1.12);
        p.y += -Math.sin(s * Math.PI * 0.62) * droop + Math.max(0, s - 0.6) * len * 0.34;
        const w = len * (spruce ? 0.68 : 0.7) * (k === 0 ? 0.5 : k === K - 1 ? 0.75 : 1) * (far ? 1.2 : 1);
        const l = p.clone().addScaledVector(side, -w), rr = p.clone().addScaledVector(side, w);
        l.y += tilt * w - 0.07 * len; rr.y += -tilt * w - 0.07 * len;
        rows.push([l, rr]);
        const up = V(dir.x * (0.25 + s * 0.6), 0.9, dir.z * (0.25 + s * 0.6));
        nrm.push([up.clone().addScaledVector(side, -0.35).normalize(), up.clone().addScaledVector(side, 0.35).normalize()]);
      }
      const sh = far ? [0.45, 0.95, 1.3] : [0.35, 0.68, 1.02, 1.35];
      const jit = 0.9 + r() * 0.2;
      strip(b, 1, rows, nrm, sh.map((v) => v * jit), far ? [0, 0.4, 1] : [0, 0.25, 0.6, 1], 1, 0);
      if (!far && !spruce && len > 0.55) {
        const tip = rows.map((row) => row.map((v) => v.clone().addScaledVector(dir, -len * 0.18).add(V(0, len * 0.14, 0))));
        strip(b, 1, [tip[1], tip[2], tip[3]], [nrm[1], nrm[2], nrm[3]], [0.8, 1.02, 1.25], [0.4, 0.7, 1], 1, 0, 0.25);
      }
    }
  }
  return shadowFirst(mergeGeometries([...wood, geom(b)], false)!, wood.reduce((n, w) => n + w.index!.count, 0));
}

/** shuffle the leaf triangles so that the first part of the list is an even thinning of the crown */
function shadowFirst(g: THREE.BufferGeometry, woodCount: number): THREE.BufferGeometry {
  const idx = g.index!, r = rng(31);
  const tris = Array.from({ length: (idx.count - woodCount) / 3 }, (_, i) => [0, 1, 2].map((k) => idx.getX(woodCount + i * 3 + k)));
  for (let i = tris.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [tris[i], tris[j]] = [tris[j], tris[i]]; }
  tris.forEach((t, i) => t.forEach((v, k) => idx.setX(woodCount + i * 3 + k, v)));
  g.userData.shadowCount = woodCount + Math.round(tris.length * 0.34) * 3;
  return g;
}

/** a rosette of arching fronds for the undergrowth */
export function fernGeometry(seed: number): THREE.BufferGeometry {
  const r = rng(seed), b = buf();
  for (let i = 0; i < 7; i++) {
    const a = i * 2.39996 + r() * 0.5, len = 0.55 + r() * 0.3;
    const dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-dir.z, 0, dir.x);
    const rows = [0, 0.55, 1].map((s) => {
      const p = dir.clone().multiplyScalar(s * len).add(V(0, Math.sin(s * 2.2) * len * 0.75 + 0.03, 0));
      const w = len * (s === 0 ? 0.08 : s === 1 ? 0.1 : 0.24);
      return [p.clone().addScaledVector(side, -w), p.clone().addScaledVector(side, w)];
    });
    const up = V(dir.x * 0.3, 1, dir.z * 0.3).normalize();
    strip(b, 1, rows, rows.map(() => [up, up]), [0.35, 0.72, 1.0], [0, 0.3, 0.8], 1, 0);
  }
  return geom(b);
}

export function bushGeometry(seed: number, hue: number): THREE.BufferGeometry {
  const r = rng(seed), b = buf();
  clump(b, r, V(0, 0.55, 0), 0.75, 0.95, 16, V(0, 0, 0), 1.3, hue, 0.3);
  return geom(b);
}
/** a plant of standing blades and broad leaves for gardens and corn rows; tinted by the crop colour */
export function cropGeometry(tall: boolean, seed: number): THREE.BufferGeometry {
  const r = rng(seed), b = buf();
  const h = tall ? 0.78 : 0.24, n = tall ? 6 : 5;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r(), y = tall ? 0.08 + (i / n) * h * 0.75 : 0.04, len = tall ? 0.34 : 0.2;
    const dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-dir.z, 0, dir.x).multiplyScalar(len * 0.32);
    const p0 = V(0, y, 0), p1 = p0.clone().addScaledVector(dir, len * 0.6).add(V(0, len * 0.75, 0)), p2 = p0.clone().addScaledVector(dir, len * 1.25).add(V(0, len * 0.4, 0));
    const rows = [p0, p1, p2].map((p, k) => [p.clone().addScaledVector(side, k === 1 ? -1 : -0.4), p.clone().addScaledVector(side, k === 1 ? 1 : 0.4)]);
    const up = V(dir.x * 0.4, 1, dir.z * 0.4).normalize();
    strip(b, 1, rows, rows.map(() => [up, up]), [0.6, 1.1, 1.35], [0, 0.4, 0.9], 3, 0, 0.15);
  }
  if (tall) for (let k = 0; k < 2; k++) { // stalk and tassel
    const s = V(k ? 0 : 0.02, 0, k ? 0.02 : 0), up = V(0, 1, 0.3).normalize();
    const rows = [0, h, h + 0.16].map((y, i) => [V(-0.025, y, 0).add(s), V(0.025, y, 0).add(s)].map((p) => (i === 2 ? p.multiplyScalar(1) : p)));
    strip(b, 2, rows, rows.map(() => [up, up]), [0.8, 1.3, 1.9], [0, 0.6, 1], 3, 0);
  }
  return geom(b);
}

export function makeSpecies(): Species[] {
  const make = (near: THREE.BufferGeometry, far: THREE.BufferGeometry, height: number, radius: number, pine: boolean) => {
    near.computeBoundingSphere(); far.computeBoundingSphere();
    return { near, far, height, radius, pine };
  };
  return [
    make(broadleaf('maple', false, 1201), broadleaf('maple', true, 1201), 4.4, 1.9, false),
    make(broadleaf('elm', false, 1307), broadleaf('elm', true, 1307), 5.2, 2.1, false),
    make(broadleaf('birch', false, 1409), broadleaf('birch', true, 1409), 4.8, 1.1, false),
    make(conifer('pine', false, 1511), conifer('pine', true, 1511), 6.6, 1.6, true),
    make(conifer('spruce', false, 1613), conifer('spruce', true, 1613), 4.6, 1.0, true),
  ];
}

export interface Plant { x: number; y: number; z: number; s: number; r: number; kind: number; shade: number }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
export function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, depth: THREE.Material, plants: Plant[], cast: boolean): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, plants.length);
  plants.forEach((p, i) => {
    m.setMatrixAt(i, M.compose(P.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.r), Sc.setScalar(p.s)));
    m.setColorAt(i, C.setScalar(p.shade));
  });
  m.computeBoundingSphere();
  m.castShadow = cast; m.receiveShadow = true;
  if (cast) {
    m.customDepthMaterial = depth;
    const n = geo.userData.shadowCount as number | undefined;
    if (n) {
      m.onBeforeShadow = () => geo.setDrawRange(0, n);
      m.onAfterShadow = () => geo.setDrawRange(0, Infinity);
    }
  }
  return m;
}

/** trees grouped by map cell and species, each with a cheap far shape */
export class Woods {
  group = new THREE.Group();
  private fronds: THREE.Object3D[] = [];
  /** ferns die back in winter */
  ferns(show: boolean) { for (const m of this.fronds) m.visible = show; }
  private cells: { x: number; z: number; near: THREE.Group; far: THREE.Group }[] = [];
  constructor(species: Species[], plants: Plant[], mat: THREE.Material, depth: THREE.Material, cell = 22) {
    const bins = new Map<string, Plant[]>();
    for (const p of plants) {
      const k = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
      let l = bins.get(k); if (!l) bins.set(k, (l = []));
      l.push(p);
    }
    for (const [k, list] of bins) {
      const [i, j] = k.split(',').map(Number);
      const near = new THREE.Group(), far = new THREE.Group();
      species.forEach((sp, kind) => {
        const mine = list.filter((p) => p.kind === kind);
        if (!mine.length) return;
        // brush throws no shadow worth its draw calls
        const n = instanced(sp.near, mat, depth, mine, kind < 5);
        near.add(n);
        const f = instanced(sp.far, sp.farMat ?? mat, depth, mine, false);
        far.add(f);
        if (kind === 7) this.fronds.push(n, f);
      });
      far.visible = false;
      this.cells.push({ x: (i + 0.5) * cell, z: (j + 0.5) * cell, near, far });
      this.group.add(near, far);
    }
  }
  /** near shapes within `range` of the point looked at */
  lod(x: number, z: number, range: number) {
    for (const c of this.cells) {
      const n = Math.hypot(c.x - x, c.z - z) < range;
      c.near.visible = n; c.far.visible = !n;
    }
  }
}
