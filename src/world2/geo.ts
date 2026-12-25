// Collects shaped, textured pieces, bakes ambient occlusion into vertex colours and merges per material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from './noise';

export type Tint = number | [number, number, number];
export interface PartOpts {
  x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number;
  color?: Tint;
  /** block ambient light (default: true for pieces of some size) */
  occlude?: boolean;
  bevel?: number;
  /** max edge length of the face grid, for smooth occlusion gradients */
  seg?: number;
  deform?: (p: THREE.Vector3) => void;
  /** swap u and v so boards or grain run the other way */
  turn?: boolean;
}
interface Occluder { inv: THREE.Matrix4; h: THREE.Vector3; box: THREE.Box3 }

const colorOf = (t: Tint | undefined): [number, number, number] => {
  if (t === undefined) return [1, 1, 1];
  if (Array.isArray(t)) return t;
  const c = new THREE.Color(t);
  return [c.r, c.g, c.b];
};

function axisStops(size: number, bevel: number, seg: number): number[] {
  const h = size / 2, out = [-h];
  const inner = size - bevel * 2;
  const n = Math.max(1, Math.ceil(inner / seg));
  for (let i = 0; i <= n; i++) {
    const v = -h + bevel + (inner * i) / n;
    if (v - out[out.length - 1] > 1e-5) out.push(v);
  }
  if (h - out[out.length - 1] > 1e-5) out.push(h);
  return out;
}

/** box with rounded edges; uv are local world units / tile */
export function bevelBox(w: number, h: number, d: number, bevel: number, seg: number, tile: number, turn = false): THREE.BufferGeometry {
  // slim pieces keep hard edges: the rounding would cost more triangles than it shows
  const b = Math.min(w, h, d) < 0.15 ? 0 : Math.min(bevel, w / 2.2, h / 2.2, d / 2.2);
  const xs = axisStops(w, b, seg), ys = axisStops(h, b, seg), zs = axisStops(d, b, seg);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const half = [w / 2, h / 2, d / 2];
  // axis u, axis v, normal axis, sign, u direction
  const faces: [number[], number[], number, number, number, number, number][] = [
    [xs, ys, 0, 1, 2, 1, 1], [xs, ys, 0, 1, 2, -1, -1],
    [zs, ys, 2, 1, 0, 1, -1], [zs, ys, 2, 1, 0, -1, 1],
    [xs, zs, 0, 2, 1, 1, 1], [xs, zs, 0, 2, 1, -1, 1],
  ];
  const p = [0, 0, 0], q = new THREE.Vector3(), c = new THREE.Vector3();
  for (const [us, vs, au, av, an, sn, su] of faces) {
    const base = pos.length / 3;
    for (let j = 0; j < vs.length; j++) for (let i = 0; i < us.length; i++) {
      p[au] = us[i]; p[av] = vs[j]; p[an] = sn * half[an];
      q.set(p[0], p[1], p[2]);
      c.set(clamp(p[0], -half[0] + b, half[0] - b), clamp(p[1], -half[1] + b, half[1] - b), clamp(p[2], -half[2] + b, half[2] - b));
      q.sub(c);
      if (q.lengthSq() < 1e-12) { q.set(0, 0, 0).setComponent(an, sn); }
      q.normalize();
      nor.push(q.x, q.y, q.z);
      pos.push(c.x + q.x * b, c.y + q.y * b, c.z + q.z * b);
      let U = (us[i] * su) / tile, V = (vs[j] * (an === 1 ? -sn : 1)) / tile;
      if (turn) [U, V] = [V, U];
      uv.push(U, V);
    }
    // winding: make the triangle face along the face normal
    const e1 = [0, 0, 0], e2 = [0, 0, 0]; e1[au] = 1; e2[av] = 1;
    const cr = new THREE.Vector3().fromArray(e1).cross(new THREE.Vector3().fromArray(e2));
    const flip = cr.getComponent(an) * sn < 0;
    const W = us.length;
    for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < W - 1; i++) {
      const a = base + j * W + i, bb = a + 1, cc = a + W, dd = cc + 1;
      if (flip) idx.push(a, cc, bb, bb, cc, dd); else idx.push(a, bb, cc, bb, dd, cc);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** tapered round piece along a path of points; uv: u around, v along */
export function tube(points: THREE.Vector3[], radii: number[], sides: number, tile: number, cap = true): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const n = points.length;
  const up = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), nn = new THREE.Vector3();
  let v = 0;
  const reps = Math.max(1, Math.round((Math.PI * 2 * radii[0]) / tile));
  for (let i = 0; i < n; i++) {
    t.subVectors(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
    up.set(0, 1, 0); if (Math.abs(t.y) > 0.95) up.set(1, 0, 0);
    a.crossVectors(up, t).normalize(); b.crossVectors(t, a);
    if (i > 0) v += points[i].distanceTo(points[i - 1]) / tile;
    for (let s = 0; s <= sides; s++) {
      const th = (s / sides) * Math.PI * 2;
      nn.copy(a).multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th));
      pos.push(points[i].x + nn.x * radii[i], points[i].y + nn.y * radii[i], points[i].z + nn.z * radii[i]);
      nor.push(nn.x, nn.y, nn.z);
      uv.push((s / sides) * reps, v);
    }
  }
  const W = sides + 1;
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) {
    const p = i * W + s;
    idx.push(p, p + 1, p + W, p + 1, p + W + 1, p + W);
  }
  if (cap) for (const [i, dir] of [[0, -1], [n - 1, 1]] as const) {
    if (radii[i] < 0.012) continue;
    t.subVectors(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]).normalize().multiplyScalar(dir);
    const c = pos.length / 3;
    pos.push(points[i].x, points[i].y, points[i].z); nor.push(t.x, t.y, t.z); uv.push(0.5, 0.5);
    for (let s = 0; s <= sides; s++) {
      const k = (i * W + s) * 3;
      pos.push(pos[k], pos[k + 1], pos[k + 2]); nor.push(t.x, t.y, t.z);
      uv.push(0.5 + Math.cos((s / sides) * Math.PI * 2) * radii[i] / tile, 0.5 + Math.sin((s / sides) * Math.PI * 2) * radii[i] / tile);
    }
    for (let s = 0; s < sides; s++) if (dir > 0) idx.push(c, c + 1 + s, c + 2 + s); else idx.push(c, c + 2 + s, c + 1 + s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** put the triangles that matter to a shadow first, so the shadow pass can stop after them */
function shadowOrder(g: THREE.BufferGeometry) {
  const p = g.attributes.position, idx = g.index!, n = idx.count / 3;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Triangle(a, b, c);
  const area = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    a.fromBufferAttribute(p, idx.getX(i * 3)); b.fromBufferAttribute(p, idx.getX(i * 3 + 1)); c.fromBufferAttribute(p, idx.getX(i * 3 + 2));
    area[i] = t.getArea();
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => area[y] - area[x]);
  const out = new Uint32Array(idx.count);
  let keep = 0;
  order.forEach((tri, k) => {
    for (let j = 0; j < 3; j++) out[k * 3 + j] = idx.getX(tri * 3 + j);
    if (area[tri] > 0.045) keep = k + 1;
  });
  g.setIndex(new THREE.BufferAttribute(out, 1));
  g.userData.shadowCount = keep * 3;
}

export class Builder {
  private parts = new Map<string, THREE.BufferGeometry[]>();
  private occluders: Occluder[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  constructor(private tiles: Record<string, number>) {}

  get top() { return this.stack[this.stack.length - 1]; }
  tile(mat: string) { return this.tiles[mat] ?? 1; }

  /** run fn inside a local frame */
  at(x: number, y: number, z: number, ry: number, fn: () => void, scale = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(scale, scale, scale));
    this.stack.push(this.top.clone().multiply(m));
    fn();
    this.stack.pop();
  }

  private local(o: PartOpts) {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(o.x ?? 0, o.y ?? 0, o.z ?? 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    );
  }

  add(mat: string, g: THREE.BufferGeometry, o: PartOpts = {}) {
    const n = g.attributes.position.count;
    if (o.color !== undefined || !g.attributes.color) {
      const [r, gg, b] = colorOf(o.color);
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    g.applyMatrix4(this.top.clone().multiply(this.local(o)));
    let list = this.parts.get(mat);
    if (!list) this.parts.set(mat, (list = []));
    list.push(g);
  }

  box(mat: string, w: number, h: number, d: number, o: PartOpts = {}) {
    const g = bevelBox(w, h, d, o.bevel ?? 0.02, o.seg ?? 0.6, this.tile(mat), o.turn);
    // shift the pattern so that neighbouring pieces never repeat each other
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const du = ((o.x ?? 0) * 0.37 + (o.z ?? 0) * 0.71) % 1, dv = w > 1 && h > 1 ? 0 : ((o.y ?? 0) * 0.53) % 1;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv);
    if (o.deform) {
      const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); o.deform(v); p.setXYZ(i, v.x, v.y, v.z); }
    }
    if (o.occlude ?? (w * h > 0.12 || w * d > 0.12 || h * d > 0.12)) this.occlude(w, h, d, o);
    this.add(mat, g, o);
  }

  /** register an invisible blocker for the occlusion bake */
  occlude(w: number, h: number, d: number, o: PartOpts = {}) {
    const m = this.top.clone().multiply(this.local(o));
    const hv = new THREE.Vector3(w / 2, h / 2, d / 2);
    const box = new THREE.Box3(hv.clone().negate(), hv.clone()).applyMatrix4(m);
    const inv = m.clone().invert();
    this.occluders.push({ inv, h: hv, box });
  }

  /** beam between two points */
  beam(mat: string, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides: number, color?: Tint) {
    this.add(mat, tube([a, b], [r0, r1], sides, this.tile(mat)), { color });
  }

  /** drop triangles for which keep() says no (building sites and burnt shells) */
  clip(keep: (mat: string, x: number, y: number, z: number) => boolean) {
    for (const [mat, list] of this.parts) {
      for (const g of list) {
        const p = g.attributes.position, idx = g.index!, out: number[] = [];
        for (let i = 0; i < idx.count; i += 3) {
          const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
          if (keep(mat, (p.getX(a) + p.getX(b) + p.getX(c)) / 3, (p.getY(a) + p.getY(b) + p.getY(c)) / 3, (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3)) out.push(a, b, c);
        }
        g.setIndex(out);
      }
    }
  }
  /** multiply every colour so far (char) */
  darken(k: (x: number, y: number, z: number) => [number, number, number]) {
    for (const list of this.parts.values()) for (const g of list) {
      const p = g.attributes.position, c = g.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const m = k(p.getX(i), p.getY(i), p.getZ(i)); c.setXYZ(i, c.getX(i) * m[0], c.getY(i) * m[1], c.getZ(i) * m[2]); }
    }
  }

  /** one geometry for one shared material: surf = texture layer, roughness, metalness, glow */
  bakeOne(surf: Record<string, [number, number, number, number]>): THREE.BufferGeometry | null {
    for (const [mat, list] of this.parts) {
      const s = surf[mat];
      if (!s) throw new Error('no surface ' + mat);
      for (const g of list) {
        const n = g.attributes.position.count, a = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) a.set(s, i * 4);
        g.setAttribute('surf', new THREE.BufferAttribute(a, 4));
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'surf'].includes(k)) g.deleteAttribute(k);
      }
    }
    const all: THREE.BufferGeometry[] = [];
    for (const list of this.parts.values()) all.push(...list.filter((g) => g.index!.count > 0));
    if (!all.length) return null;
    const merged = mergeGeometries(all, false)!;
    this.occlusion(merged);
    shadowOrder(merged);
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    return merged;
  }

  private occlusion(g: THREE.BufferGeometry) {
    const RAYS = 16, MAX = 1.5, CELL = 2;
    const dirs: THREE.Vector3[] = [];
    for (let i = 0; i < RAYS; i++) {
      const r = Math.sqrt((i + 0.5) / RAYS), th = i * 2.39996;
      dirs.push(new THREE.Vector3(Math.cos(th) * r, Math.sin(th) * r, Math.sqrt(1 - r * r)));
    }
    const grid = new Map<number, Occluder[]>();
    const key = (i: number, j: number) => (i + 500) * 1000 + (j + 500);
    for (const oc of this.occluders) {
      for (let i = Math.floor((oc.box.min.x - MAX) / CELL); i <= Math.floor((oc.box.max.x + MAX) / CELL); i++)
        for (let j = Math.floor((oc.box.min.z - MAX) / CELL); j <= Math.floor((oc.box.max.z + MAX) / CELL); j++) {
          const k = key(i, j);
          let l = grid.get(k); if (!l) grid.set(k, (l = []));
          l.push(oc);
        }
    }
    const P = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), O = new THREE.Vector3();
    const lo = new THREE.Vector3(), ld = new THREE.Vector3();
    const near: Occluder[] = [];
    const cache = new Map<string, number>();
    const pos = g.attributes.position, nor = g.attributes.normal, col = g.attributes.color as THREE.BufferAttribute, surf = g.attributes.surf;
    for (let v = 0; v < pos.count; v++) {
      P.fromBufferAttribute(pos, v); N.fromBufferAttribute(nor, v).normalize();
      const ck = `${(P.x * 25) | 0},${(P.y * 25) | 0},${(P.z * 25) | 0},${(N.x * 3) | 0},${(N.y * 3) | 0},${(N.z * 3) | 0}`;
      let ao = cache.get(ck);
      if (ao === undefined) {
        O.copy(P).addScaledVector(N, 0.035);
        T.set(0, 1, 0); if (Math.abs(N.y) > 0.9) T.set(1, 0, 0);
        B.crossVectors(N, T).normalize(); T.crossVectors(B, N);
        near.length = 0;
        for (const oc of grid.get(key(Math.floor(P.x / CELL), Math.floor(P.z / CELL))) ?? []) {
          if (oc.box.distanceToPoint(O) < MAX) near.push(oc);
        }
        let hit = 0;
        for (const d of dirs) {
          D.set(0, 0, 0).addScaledVector(T, d.x).addScaledVector(B, d.y).addScaledVector(N, d.z);
          let best = MAX;
          if (D.y < -1e-3) { const t = -O.y / D.y; if (t >= 0 && t < best) best = t; }
          for (const oc of near) {
            lo.copy(O).applyMatrix4(oc.inv);
            ld.copy(O).add(D).applyMatrix4(oc.inv).sub(lo);
            let t0 = 0, t1 = best;
            for (let a = 0; a < 3; a++) {
              const o0 = a === 0 ? lo.x : a === 1 ? lo.y : lo.z, dd = a === 0 ? ld.x : a === 1 ? ld.y : ld.z, hh = a === 0 ? oc.h.x : a === 1 ? oc.h.y : oc.h.z;
              let n = (-hh - o0) / dd, f = (hh - o0) / dd;
              if (n > f) { const s = n; n = f; f = s; }
              if (n > t0) t0 = n;
              if (f < t1) t1 = f;
              if (t0 > t1) break;
            }
            if (t0 <= t1) best = t0;
          }
          if (best < MAX) hit += 1 - (best / MAX) * 0.75;
        }
        ao = 1 - (hit / RAYS) * 0.85;
        // grime where walls meet the ground
        ao *= 0.72 + 0.28 * clamp(P.y / 0.45);
        ao = Math.max(0.24, ao);
        cache.set(ck, ao);
      }
      // shingles keep only a little of it, or the chimney's occlusion looks like soot
      if (surf && surf.getX(v) < 0.5) ao = 0.7 + 0.3 * ao;
      col.setXYZ(v, col.getX(v) * ao, col.getY(v) * ao, col.getZ(v) * ao * (0.94 + 0.06 * ao) );
    }
  }

  bake(materials: Record<string, THREE.Material>): THREE.Group {
    const group = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const g = mergeGeometries(list, false)!;
      this.occlusion(g);
      const mesh = new THREE.Mesh(g, materials[mat]);
      if (!materials[mat]) throw new Error('no material ' + mat);
      mesh.castShadow = !mat.endsWith('Far'); mesh.receiveShadow = true;
      mesh.name = mat;
      group.add(mesh);
    }
    return group;
  }
}
