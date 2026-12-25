// Leaf-cluster cards on real branches, layered pine boughs, grass blades and flowers, all moving a little in the wind.
import * as THREE from 'three';
import { rng } from './noise';
import { tube, type Builder } from './geo';

export const wind = { value: 0 };

/** canvas to a texture with colour bled into clear pixels and mips that keep the same leaf coverage */
export function cutoutTexture(cv: HTMLCanvasElement, cutoff: number): THREE.DataTexture {
  const S = cv.width;
  const src = cv.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, S, S).data;
  let ar = 0, ag = 0, ab = 0, an = 0;
  for (let i = 0; i < src.length; i += 4) if (src[i + 3] > 200) { ar += src[i]; ag += src[i + 1]; ab += src[i + 2]; an++; }
  const base = new Uint8Array(src.length);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, j = ((S - 1 - y) * S + x) * 4;
    const a = src[i + 3];
    base[j] = a > 20 ? src[i] : ar / an; base[j + 1] = a > 20 ? src[i + 1] : ag / an; base[j + 2] = a > 20 ? src[i + 2] : ab / an; base[j + 3] = a;
  }
  const coverage = (d: Uint8Array, s: number) => { let c = 0; for (let i = 3; i < d.length; i += 4) if (d[i] * s >= cutoff * 255) c++; return c / (d.length / 4); };
  const want = coverage(base, 1);
  const mips: { data: Uint8Array; width: number; height: number }[] = [{ data: base, width: S, height: S }];
  let prev = base;
  for (let s = S >> 1; s >= 1; s >>= 1) {
    const d = new Uint8Array(s * s * 4);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (let c = 0; c < 4; c++) {
      const a = (y * 2 * s * 2 + x * 2) * 4 + c;
      d[(y * s + x) * 4 + c] = (prev[a] + prev[a + 4] + prev[a + s * 8] + prev[a + s * 8 + 4]) / 4;
    }
    prev = d;
    const out = d.slice();
    let lo = 0.5, hi = 4;
    for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (coverage(d, m) < want) lo = m; else hi = m; }
    for (let i = 3; i < out.length; i += 4) out[i] = Math.min(255, out[i] * lo);
    mips.push({ data: out, width: s, height: s });
  }
  const t = new THREE.DataTexture(base, S, S);
  t.mipmaps = mips;
  t.generateMipmaps = false;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function leaf(g: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, wid: number, hue: number, light: number, sat = 46) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.fillStyle = `hsl(${hue} ${sat}% ${light}%)`;
  g.beginPath(); g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.45, -wid, len, 0);
  g.quadraticCurveTo(len * 0.45, wid, 0, 0);
  g.fill();
  g.fillStyle = `hsl(${hue - 4} ${sat}% ${light + 9}%)`;
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.45, -wid, len, 0); g.lineTo(0, 0); g.fill();
  g.restore();
}

/** one dense spray of broad leaves */
function leafAtlas(): THREE.DataTexture {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const r = rng(101);
  g.strokeStyle = '#4a3a22'; g.lineWidth = 5; g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    g.beginPath(); g.moveTo(256, 256); g.quadraticCurveTo(256 + Math.cos(a + 0.4) * 90, 256 + Math.sin(a + 0.4) * 90, 256 + Math.cos(a) * 180, 256 + Math.sin(a) * 180); g.stroke();
  }
  for (let i = 0; i < 125; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 190;
    const x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d;
    const depth = i / 125;
    leaf(g, x, y, a + (r() - 0.5) * 1.6, 62 + r() * 30, 25 + r() * 10, 76 + r() * 28, 14 + depth * 21 + r() * 8);
  }
  return cutoutTexture(cv, 0.5);
}

/** a flat spray of pine needles along a twig, twig running left to right */
function needleAtlas(): THREE.DataTexture {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const r = rng(103);
  g.lineCap = 'round';
  g.strokeStyle = '#4b3b28'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(8, 256); g.lineTo(440, 256); g.stroke();
  const tuft = (x: number, y: number, dir: number, size: number, light: number) => {
    for (let k = 0; k < 26; k++) {
      const a = dir + (r() - 0.5) * 2.4, l = size * (0.6 + r() * 0.55);
      g.strokeStyle = `hsl(${112 + r() * 36} ${30 + r() * 14}% ${light + r() * 14}%)`;
      g.lineWidth = 3.4;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  };
  for (let i = 0; i < 96; i++) {
    const t = i / 96;
    const x = 30 + t * 400 + (r() - 0.5) * 30;
    const spread = (1 - Math.abs(t - 0.45) * 1.25) * 165;
    const y = 256 + (r() - 0.5) * 2 * Math.max(30, spread);
    g.strokeStyle = '#4b3b28'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x - 42, 256); g.lineTo(x, y); g.stroke();
    tuft(x, y, (y < 256 ? -0.55 : 0.55), 56, 14 + r() * 14 + (y < 256 ? 6 : 0));
  }
  return cutoutTexture(cv, 0.45);
}

interface Cards { pos: number[]; nor: number[]; uv: number[]; col: number[]; sway: number[]; idx: number[] }
const cards = (): Cards => ({ pos: [], nor: [], uv: [], col: [], sway: [], idx: [] });

function addStrip(c: Cards, pts: THREE.Vector3[][], normals: THREE.Vector3[][], color: THREE.Color, shade: number[], sway: number[], uvx: [number, number]) {
  // pts[i] = [left, right] rows along the card
  const base = c.pos.length / 3;
  const n = pts.length;
  for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) {
    const p = pts[i][s], nn = normals[i][s];
    c.pos.push(p.x, p.y, p.z); c.nor.push(nn.x, nn.y, nn.z);
    c.uv.push(uvx[0] + (uvx[1] - uvx[0]) * (i / (n - 1)), s);
    c.col.push(color.r * shade[i], color.g * shade[i], color.b * shade[i]);
    c.sway.push(sway[i]);
  }
  for (let i = 0; i < n - 1; i++) { const a = base + i * 2; c.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
}

function cardGeometry(c: Cards) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(c.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(c.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c.col, 3));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(c.sway, 1));
  g.setIndex(c.idx);
  return g;
}

function windChunk(shader: THREE.WebGLProgramParametersWithUniforms, amount: string) {
  shader.uniforms.uWind = wind;
  shader.vertexShader = 'attribute float sway;\nuniform float uWind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float ph = position.x * 0.9 + position.z * 0.7 + position.y * 0.4;
    #ifdef USE_INSTANCING
      ph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.7;
    #endif
    float gust = sin(uWind * 1.3 + ph) * 0.7 + sin(uWind * 2.9 + ph * 2.3) * 0.3;
    transformed.x += gust * sway * ${amount};
    transformed.z += gust * sway * ${amount} * 0.5;`);
}

/** foliage material: cut-out, two sided with the dome normal kept, a little light through the leaf */
function leafMaterial(map: THREE.Texture, cutoff: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: cutoff, side: THREE.DoubleSide, vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.3 });
  m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => {
    windChunk(s, '0.075');
    s.fragmentShader = s.fragmentShader
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 0.25; material.specularF90 = 0.1;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // light wrapping round and through thin leaves
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.27, 0.25, 0.08);`);
  };
  return m;
}

export class Forest {
  private near = { leaves: cards(), needles: cards() };
  private far = { leaves: cards(), needles: cards() };
  private leaves = this.near.leaves;
  private needles = this.near.needles;
  private bark = 'bark';
  /** distant trees: no cast shadow, fewer and larger sprays */
  private thin = 1;
  distant(on: boolean) {
    const s = on ? this.far : this.near;
    this.leaves = s.leaves; this.needles = s.needles; this.bark = on ? 'barkFar' : 'bark'; this.thin = on ? 0.6 : 1;
  }
  private r = rng(207);
  leafMat: THREE.MeshStandardMaterial;
  needleMat: THREE.MeshStandardMaterial;
  constructor(private b: Builder) {
    this.leafMat = leafMaterial(leafAtlas(), 0.5);
    this.needleMat = leafMaterial(needleAtlas(), 0.42);
  }

  /** a clump of leaf cards around c; normals lean out of the whole crown */
  private clump(c: THREE.Vector3, rad: number, size: number, count: number, crown: THREE.Vector3, crownR: number, col: THREE.Color, sway: number) {
    const r = this.r;
    const q = new THREE.Quaternion(), e = new THREE.Euler();
    const big = this.thin < 1 ? 1.22 : 1;
    for (let i = 0; i < Math.round(count * this.thin); i++) {
      // points mostly on the shell of the clump
      const u = r() * 2 - 1, th = r() * Math.PI * 2, rr = rad * (0.45 + 0.6 * Math.sqrt(r()));
      const off = new THREE.Vector3(Math.sqrt(1 - u * u) * Math.cos(th), u * 0.8, Math.sqrt(1 - u * u) * Math.sin(th)).multiplyScalar(rr);
      const p = c.clone().add(off);
      e.set(-0.6 + (r() - 0.5) * 1.5, (r() - 0.5) * 2.2, r() * Math.PI * 2, 'YXZ');
      q.setFromEuler(e);
      const s = size * big * (0.75 + r() * 0.5);
      const ax = new THREE.Vector3(s / 2, 0, 0).applyQuaternion(q), ay = new THREE.Vector3(0, s / 2, 0).applyQuaternion(q);
      const rows = [
        [p.clone().sub(ax).sub(ay), p.clone().sub(ax).add(ay)],
        [p.clone().add(ax).sub(ay), p.clone().add(ax).add(ay)],
      ];
      const nrm = rows.map((row) => row.map((v) => {
        const a = v.clone().sub(crown).divideScalar(crownR);
        const k = v.clone().sub(c).divideScalar(rad);
        return a.multiplyScalar(0.45).addScaledVector(k, 0.8).add(new THREE.Vector3(0, 0.25, 0)).normalize();
      }));
      // inner and lower leaves sit in their own shade
      const depth = Math.min(1, p.distanceTo(crown) / crownR);
      const low = Math.max(0, Math.min(1, (p.y - crown.y) / crownR * 0.6 + 0.62));
      const sh = (0.3 + 0.75 * depth * depth) * (0.4 + 0.75 * low) * (0.92 + r() * 0.16);
      addStrip(this.leaves, rows, nrm, col, [sh, sh], [sway, sway], [0, 1]);
    }
  }

  broadleaf(x: number, y: number, z: number, height: number, spread: number, tint: number) {
    const r = this.r, base = new THREE.Vector3(x, y - 0.05, z);
    const col = new THREE.Color(tint);
    const trunkH = height * 0.34;
    const lean = new THREE.Vector3((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
    const top = base.clone().add(new THREE.Vector3(lean.x, trunkH, lean.z));
    const tr = height * 0.05;
    this.b.add(this.bark, tube([base, base.clone().add(new THREE.Vector3(0, 0.2, 0)), top], [tr * 1.9, tr * 1.15, tr * 0.8], 8, 1.0));
    for (let i = 0; i < 4; i++) { // root flare
      const a = i * 1.7 + r();
      this.b.add(this.bark, tube([base.clone().add(new THREE.Vector3(Math.cos(a) * tr * 3.2, 0, Math.sin(a) * tr * 3.2)), base.clone().add(new THREE.Vector3(0, 0.28, 0))], [0.02, tr * 0.7], 5, 1.0, false));
    }
    const crown = new THREE.Vector3(x + lean.x, y + height * 0.66, z + lean.z);
    const crownR = spread;
    const limbs = 8;
    for (let i = 0; i <= limbs; i++) {
      const a = i * 2.39996 + r() * 0.5;
      const up = i === limbs ? 0.95 : -0.35 + (i / limbs) * 1.05 + (r() - 0.5) * 0.3;
      const flat = Math.sqrt(Math.max(0.05, 1 - up * up));
      const end = crown.clone().add(new THREE.Vector3(Math.cos(a) * flat * spread * 0.95, up * height * 0.3, Math.sin(a) * flat * spread * 0.95));
      const from = top.clone().add(new THREE.Vector3(0, (i / limbs) * height * 0.2 - 0.1, 0));
      const mid = from.clone().lerp(end, 0.55).add(new THREE.Vector3(0, height * 0.07, 0));
      this.b.add(this.bark, tube([from, mid, end], [tr * 0.5, tr * 0.3, 0.025], 5, 1.0, false));
      const cc = col.clone().offsetHSL((r() - 0.5) * 0.045, (r() - 0.5) * 0.12, (r() - 0.5) * 0.09);
      this.clump(end, spread * 0.36 * (0.85 + r() * 0.4), spread * 0.45, 22, crown, crownR * 1.1, cc, 0.7);
    }
    this.clump(crown, spread * 0.55, spread * 0.52, 22, crown, crownR * 1.1, col, 0.4);
  }

  bush(x: number, y: number, z: number, rad: number, tint: number, count = 14) {
    const c = new THREE.Vector3(x, y + rad * 0.55, z);
    this.clump(c, rad * 0.75, rad * 0.95, count, new THREE.Vector3(x, y, z), rad * 1.3, new THREE.Color(tint), 0.25);
  }

  /** eastern white pine: tall bare bole, ragged flat tiers */
  pine(x: number, y: number, z: number, height: number, tint: number) {
    const r = this.r, base = new THREE.Vector3(x, y - 0.05, z);
    const col = new THREE.Color(tint);
    const tr = height * 0.027;
    const top = base.clone().add(new THREE.Vector3((r() - 0.5) * 0.3, height, (r() - 0.5) * 0.3));
    this.b.add(this.bark, tube([base, base.clone().lerp(top, 0.06), base.clone().lerp(top, 0.55), top], [tr * 1.7, tr, tr * 0.65, 0.02], 8, 1.0));
    const tiers = Math.round(height * 1.3);
    const spread = height * 0.24;
    let ang = r() * 7;
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const h = base.y + height * (0.3 + 0.69 * f) + (r() - 0.5) * 0.4;
      const n = f > 0.9 ? 3 : 4 + (r() < 0.5 * this.thin * this.thin ? 1 : 0);
      const len0 = spread * (1 - f * 0.8) * (0.6 + r() * 0.85);
      for (let i = 0; i < n; i++) {
        ang += (Math.PI * 2) / n + (r() - 0.5) * 0.7;
        const len = len0 * (0.7 + r() * 0.55);
        const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), side = new THREE.Vector3(-dir.z, 0, dir.x);
        const axis = base.clone().lerp(top, (h - base.y) / height); axis.y = h;
        const droop = (0.28 - f * 0.45) * len;
        const rows: THREE.Vector3[][] = [], nrm: THREE.Vector3[][] = [];
        const tilt = (r() - 0.5) * 0.5;
        for (let k = 0; k < 4; k++) {
          const s = k / 3;
          const p = axis.clone().addScaledVector(dir, s * len * 1.12);
          p.y += -Math.sin(s * Math.PI * 0.62) * droop + Math.max(0, s - 0.6) * len * 0.34;
          const w = len * 0.5 * (k === 0 ? 0.45 : k === 3 ? 0.75 : 1);
          const l = p.clone().addScaledVector(side, -w), rr = p.clone().addScaledVector(side, w);
          l.y += tilt * w - 0.07 * len; rr.y += -tilt * w - 0.07 * len;
          rows.push([l, rr]);
          const up = new THREE.Vector3(dir.x * (0.25 + s * 0.6), 0.9, dir.z * (0.25 + s * 0.6));
          nrm.push([up.clone().addScaledVector(side, -0.35).normalize(), up.clone().addScaledVector(side, 0.35).normalize()]);
        }
        const cc = col.clone().offsetHSL((r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.05 + f * 0.03);
        addStrip(this.needles, rows, nrm, cc, [0.3, 0.65, 1.05, 1.45], [0, 0.25, 0.6, 1], [0, 1]);
        if (len > 0.55 && this.thin === 1) {
          // a second spray lifted off the tip for thickness
          const tip = rows.map((row) => row.map((v) => v.clone().addScaledVector(dir, -len * 0.18).add(new THREE.Vector3(0, len * 0.14, 0))));
          addStrip(this.needles, [tip[1], tip[2], tip[3]], [nrm[1], nrm[2], nrm[3]], cc, [0.8, 1.05, 1.25], [0.4, 0.7, 1], [0.25, 1]);
        }
        if (f < 0.45 && this.thin === 1) this.b.add(this.bark, tube([axis, axis.clone().addScaledVector(dir, len * 0.6).add(new THREE.Vector3(0, -droop * 0.8, 0))], [tr * 0.28, 0.012], 3, 1.0, false));
      }
    }
  }

  meshes(): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const [set, cast] of [[this.near, true], [this.far, false]] as const) {
      for (const [c, mat] of [[set.leaves, this.leafMat], [set.needles, this.needleMat]] as const) {
        const m = new THREE.Mesh(cardGeometry(c), mat);
        m.castShadow = cast; m.receiveShadow = true;
        out.push(m);
      }
    }
    return out;
  }
}
export interface Tuft { x: number; y: number; z: number; s: number; color: THREE.Color }

function bladeMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, envMapIntensity: 0.5 });
  m.onBeforeCompile = (s) => {
    windChunk(s, '0.09');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
  };
  return m;
}

/** instanced clumps of grass blades; the root colour matches the ground below */
export function grass(tufts: Tuft[]): THREE.InstancedMesh {
  const r = rng(303);
  const pos: number[] = [], nor: number[] = [], col: number[] = [], sway: number[] = [], idx: number[] = [];
  for (let b = 0; b < 4; b++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.2;
    const bx = Math.cos(a) * d, bz = Math.sin(a) * d;
    const h = 0.11 + r() * 0.13, w = 0.028 + r() * 0.012;
    const la = r() * Math.PI * 2, lean = 0.05 + r() * 0.12;
    const lx = Math.cos(la) * lean, lz = Math.sin(la) * lean;
    const sx = Math.cos(la + 1.57) * w, sz = Math.sin(la + 1.57) * w;
    const base = pos.length / 3;
    const rows: [number, number, number, number][] = [[bx - sx, 0, bz - sz, 0], [bx + sx, 0, bz + sz, 0], [bx + lx * 0.4 - sx * 0.7, h * 0.65, bz + lz * 0.4 - sz * 0.7, 0.55], [bx + lx * 0.4 + sx * 0.7, h * 0.65, bz + lz * 0.4 + sz * 0.7, 0.55], [bx + lx, h, bz + lz, 1]];
    for (const [x, y, z, t] of rows) {
      pos.push(x, y, z); nor.push(lx * 0.8, 1, lz * 0.8 + 0.1);
      const k = 0.82 + t * 0.42;
      col.push(k * (1 + t * 0.12), k, k * (1 - t * 0.2)); sway.push(t * t);
    }
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
  g.setIndex(idx);
  const mesh = new THREE.InstancedMesh(g, bladeMaterial(), tufts.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  tufts.forEach((t, i) => {
    m.compose(new THREE.Vector3(t.x, t.y - 0.015, t.z), q.setFromAxisAngle(up, r() * 7), new THREE.Vector3(t.s, t.s * (0.8 + r() * 0.5), t.s));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, t.color);
  });
  mesh.receiveShadow = true;
  return mesh;
}

/** small flower heads: daisies, buttercups, lupine */
export function flowers(spots: Tuft[]): THREE.InstancedMesh {
  const pos: number[] = [], nor: number[] = [], sway: number[] = [], idx: number[] = [], col: number[] = [];
  for (const [ox, oy, oz] of [[0, 0.2, 0], [0.09, 0.15, 0.05], [-0.06, 0.17, -0.07]]) {
    const base = pos.length / 3;
    pos.push(ox, oy + 0.012, oz); nor.push(0, 1, 0.2); sway.push(1); col.push(0.75, 0.65, 0.3);
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      pos.push(ox + Math.cos(a) * 0.042, oy, oz + Math.sin(a) * 0.042); nor.push(0, 1, 0.2); sway.push(1); col.push(1, 1, 1);
    }
    for (let i = 0; i < 6; i++) idx.push(base, base + 2 + i, base + 1 + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
  g.setIndex(idx);
  const mesh = new THREE.InstancedMesh(g, bladeMaterial(), spots.length);
  const m = new THREE.Matrix4();
  spots.forEach((t, i) => { m.makeScale(t.s, t.s, t.s).setPosition(t.x, t.y, t.z); mesh.setMatrixAt(i, m); mesh.setColorAt(i, t.color); });
  return mesh;
}
