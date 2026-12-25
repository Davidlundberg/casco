// Every surface is painted in code: albedo, height (turned into a normal map) and roughness.
import * as THREE from 'three';
import { at, clamp, fbmField, lerp, rng, smooth } from './noise';

export interface Surface { map: THREE.DataTexture; normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture; tile: number }

/** pixel painter: sRGB 0..255 colour, height 0..1, roughness 0..1 */
type Paint = (u: number, v: number, o: { r: number; g: number; b: number; h: number; k: number }) => void;

let maxAniso = 8;
export const setAnisotropy = (a: number) => { maxAniso = Math.min(8, a); };

export function dataTex(data: Uint8Array, size: number, srgb: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function normalFromHeight(h: Float32Array, size: number, strength: number): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const m = size - 1;
  for (let y = 0; y < size; y++) {
    const ym = ((y - 1) & m) * size, y0 = y * size, yp = ((y + 1) & m) * size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1) & m, xp = (x + 1) & m;
      const gx = h[ym + xp] + 2 * h[y0 + xp] + h[yp + xp] - h[ym + xm] - 2 * h[y0 + xm] - h[yp + xm];
      const gy = h[yp + xm] + 2 * h[yp + x] + h[yp + xp] - h[ym + xm] - 2 * h[ym + x] - h[ym + xp];
      const nx = -gx * strength, ny = -gy * strength;
      const l = Math.hypot(nx, ny, 1);
      const i = (y0 + x) * 4;
      out[i] = (nx / l * 0.5 + 0.5) * 255;
      out[i + 1] = (ny / l * 0.5 + 0.5) * 255;
      out[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      out[i + 3] = 255;
    }
  }
  return out;
}

function surface(size: number, tile: number, bump: number, paint: Paint): Surface {
  const alb = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const h = new Float32Array(size * size);
  const o = { r: 0, g: 0, b: 0, h: 0, k: 1 };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x, j = i * 4;
      paint((x + 0.5) / size, (y + 0.5) / size, o);
      alb[j] = clamp(o.r, 0, 255); alb[j + 1] = clamp(o.g, 0, 255); alb[j + 2] = clamp(o.b, 0, 255); alb[j + 3] = 255;
      h[i] = o.h;
      rough[j] = rough[j + 1] = rough[j + 2] = clamp(o.k) * 255; rough[j + 3] = 255;
    }
  }
  return {
    map: dataTex(alb, size, true),
    normalMap: dataTex(normalFromHeight(h, size, bump), size, false),
    roughnessMap: dataTex(rough, size, false),
    tile,
  };
}

type RGB = [number, number, number];
const mix3 = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** split 0..1 into wrapping segments of random width; lookup gives index, position and width */
function segments(r: () => number, min: number, max: number) {
  const edges = [0];
  while (edges[edges.length - 1] < 1) edges.push(edges[edges.length - 1] + lerp(min, max, r()));
  const s = 1 / edges[edges.length - 1];
  for (let i = 0; i < edges.length; i++) edges[i] *= s;
  const off = r();
  return {
    n: edges.length - 1,
    find(u: number) {
      let x = u + off; x -= Math.floor(x);
      let i = 0;
      while (i < edges.length - 2 && x >= edges[i + 1]) i++;
      return { i, d: Math.min(x - edges[i], edges[i + 1] - x), f: (x - edges[i]) / (edges[i + 1] - edges[i]) };
    },
  };
}

export function makeTextures() {
  const g = textureSteps();
  for (;;) { const n = g.next(); if (n.done) return n.value; }
}
/** the same work, one surface at a time, so the page stays alive while it loads */
export function* textureSteps() {
  const n1 = fbmField(11, 4, 6), n2 = fbmField(23, 8, 6), n3 = fbmField(37, 32, 4), fine = fbmField(41, 128, 3);

  // ---- cedar shingles ----
  const shingles = (() => {
    const r = rng(5), C = 9;
    const rows = Array.from({ length: C }, () => {
      const s = segments(r, 0.055, 0.125);
      return { s, tone: Array.from({ length: s.n }, () => r()), drop: Array.from({ length: s.n }, () => (r() - 0.5) * 0.22), hue: Array.from({ length: s.n }, () => r()) };
    });
    return surface(512, 2.0, 2.6, (u, v, o) => {
      const wob = (at(n2, u, v) - 0.5) * 0.02;
      let vv = v * C + wob * C;
      let row = Math.floor(vv), fv = vv - row;
      let R = rows[((row % C) + C) % C];
      let sg = R.s.find(u);
      const drop = R.drop[sg.i];
      // the butt of each shingle hangs a little lower or higher than its neighbours
      if (fv + drop * 0.6 < 0) { row--; fv += 1; R = rows[((row % C) + C) % C]; sg = R.s.find(u); }
      else if (fv > 1 + R.drop[sg.i] * 0) fv = 1;
      const t = R.tone[sg.i], q = R.hue[sg.i];
      let c: RGB = q < 0.5 ? mix3([128, 100, 76], [156, 126, 92], t) : mix3([112, 104, 96], [146, 132, 112], t);
      if (q > 0.93) c = [178, 140, 96]; // a new replacement shingle
      const grain = at(n3, u * 6, v * 0.5 + t) - 0.5;
      const streak = smooth(0.52, 0.85, at(n1, u * 4, v * 0.6));
      const under = smooth(0.62, 1.0, fv);            // shadow of the course above
      const gap = smooth(0.0022, 0.006, sg.d);
      let k = 1 + grain * 0.45 - streak * 0.08 - under * 0.42;
      k *= 0.45 + 0.55 * gap;
      if (fv < 0.07) k *= 1.12;                       // worn lit butt edge
      const moss = smooth(0.66, 0.82, at(n1, u, v) * 0.6 + at(n2, u * 2, v * 2) * 0.4 + under * 0.08);
      c = mix3(c, [98 + grain * 60, 108 + grain * 70, 52], moss * 0.18);
      o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k;
      o.h = (1 - fv) * 0.75 * gap + at(n3, u * 6, v) * 0.12 + moss * 0.25;
      o.k = 0.86 + grain * 0.2;
    });
  })();

  yield;
  // ---- weathered clapboard ----
  const clapboard = (() => {
    const r = rng(9), C = 10;
    const rows = Array.from({ length: C }, () => {
      const s = segments(r, 0.3, 0.7);
      return { s, tone: Array.from({ length: s.n }, () => r()) };
    });
    return surface(512, 1.7, 3.0, (u, v, o) => {
      const vv = v * C + (at(n2, u, v * 0.2) - 0.5) * 0.18;
      const row = Math.floor(vv), fv = vv - row, R = rows[((row % C) + C) % C], sg = R.s.find(u), t = R.tone[sg.i];
      let c = mix3([150, 132, 108], [186, 166, 134], t);
      const silver = smooth(0.4, 0.75, at(n1, u + 0.3, v));
      c = mix3(c, [150, 148, 138], silver * 0.7);
      const grain = at(n3, u * 0.7 + t, v * 7) - 0.5;
      const drip = smooth(0.55, 0.85, at(n2, u * 5, v * 0.5));
      const lap = smooth(0.7, 0.96, fv);             // shadow line under the board above
      const nail = Math.abs(sg.d - 0.012) < 0.004 && Math.abs(fv - 0.25) < 0.07 ? 1 : 0;
      let k = 1 + grain * 0.3 - drip * 0.16 - lap * 0.62 - nail * 0.45;
      if (sg.d < 0.0025) k *= 0.55;
      if (fv < 0.1) k *= 1.1;
      o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k;
      o.h = (1 - fv) * 0.8 + grain * 0.12;
      o.k = 0.82 + grain * 0.2;
    });
  })();

  yield;
  // ---- squared logs with clay chinking ----
  const logs = (() => {
    const r = rng(15), C = 6;
    const tone = Array.from({ length: C }, () => r());
    return surface(512, 1.8, 3.2, (u, v, o) => {
      const wav = (at(n1, u * 2, v) - 0.5) * 0.16;
      const vv = v * C + wav;
      const row = Math.floor(vv), fv = vv - row, t = tone[((row % C) + C) % C];
      const edge = 0.13 + (at(n3, u * 2, v) - 0.5) * 0.09;
      const chink = fv < edge ? 1 : 0;
      const g = at(n3, u * 0.5 + t, v * 9) - 0.5, axe = at(n2, u * 5 + t, v * 2);
      if (chink) {
        const s = (at(fine, u, v) - 0.5) * 50;
        const moss = smooth(0.6, 0.8, at(n2, u * 2, v * 2));
        o.r = lerp(158 + s, 100, moss * 0.6); o.g = lerp(142 + s, 108, moss * 0.6); o.b = lerp(114 + s, 68, moss * 0.6);
        o.h = 0.18 + s * 0.002; o.k = 1;
      } else {
        const f = (fv - edge) / (1 - edge);
        const round = Math.pow(Math.sin(Math.PI * clamp(f)), 0.28);
        const c = mix3([86, 62, 45], [120, 90, 64], t);
        let k = (0.72 + 0.28 * round) * (1 + g * 0.6 + (axe - 0.5) * 0.35);
        const check = smooth(0.74, 0.8, at(n3, u * 0.35 + t * 3, v * 5)); // drying checks
        k *= 1 - check * 0.45;
        const sil = smooth(0.5, 0.8, at(n1, u, v * 1.3));
        o.r = lerp(c[0], 110, sil * 0.45) * k; o.g = lerp(c[1], 100, sil * 0.45) * k; o.b = lerp(c[2], 88, sil * 0.45) * k;
        o.h = 0.35 + round * 0.65 + (axe - 0.5) * 0.18 - check * 0.2;
        o.k = 0.8 + g * 0.3;
      }
    });
  })();

  yield;
  // ---- planks (boards run along v) ----
  const planks = (() => {
    const r = rng(21);
    const s = segments(r, 0.1, 0.17);
    const tone = Array.from({ length: s.n }, () => r());
    const knots = Array.from({ length: 22 }, () => [r(), r(), 0.008 + r() * 0.016]);
    return surface(512, 1.6, 2.0, (u, v, o) => {
      const sg = s.find(u), t = tone[sg.i];
      const warp = (at(n2, u, v) - 0.5) * 0.05;
      const g = at(n3, (u + warp) * 7 + t, v * 0.6) - 0.5;
      let kn = 0;
      for (const [ku, kv, kr] of knots) {
        let du = u - ku, dv = v - kv;
        du -= Math.round(du); dv -= Math.round(dv);
        const d = Math.hypot(du * 1.8, dv) / kr;
        if (d < 1.6) kn = Math.max(kn, 1 - smooth(0.6, 1.6, d));
      }
      const c = mix3([150, 116, 82], [190, 158, 116], t);
      let k = 1 + g * 0.55 - kn * 0.5 - smooth(0.55, 0.85, at(n1, u * 2, v)) * 0.2;
      const gap = smooth(0.002, 0.008, sg.d);
      k *= 0.4 + 0.6 * gap;
      o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k;
      o.h = gap * 0.7 + g * 0.2;
      o.k = 0.82 + g * 0.2;
    });
  })();

  yield;
  // ---- brick ----
  const brick = (() => {
    const r = rng(27), C = 14, B = 6;
    const tone = Array.from({ length: C * B }, () => r());
    return surface(512, 1.3, 2.4, (u, v, o) => {
      const vv = v * C, row = Math.floor(vv), fv = vv - row;
      const uu = u * B + (row & 1) * 0.5 + (at(n3, u, v) - 0.5) * 0.08, col = Math.floor(uu), fu = uu - col;
      const t = tone[(row % C) * B + (((col % B) + B) % B)];
      const j = Math.min(fu / 1, (1 - fu)) > 0.035 && Math.min(fv, 1 - fv) > 0.085 ? 1 : 0;
      const s = at(fine, u, v) - 0.5, blot = at(n2, u * 2, v * 2) - 0.5;
      let c: RGB = t < 0.12 ? [92, 52, 44] : mix3([156, 72, 48], [186, 106, 68], t);
      if (!j) c = [176, 162, 140];
      const k = 1 + s * 0.4 + blot * 0.35 - smooth(0.6, 0.85, at(n1, u, v)) * 0.25;
      o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k;
      o.h = j * 0.8 + s * 0.3; o.k = j ? 0.85 : 1;
    });
  })();

  yield;
  // ---- fieldstone ----
  const stone = (() => {
    const r = rng(33), GX = 6, GY = 8;
    const pts = Array.from({ length: GX * GY }, () => ({ x: 0.1 + r() * 0.8, y: 0.15 + r() * 0.7, t: r(), q: r() }));
    return surface(512, 1.6, 2.8, (u, v, o) => {
      const wu = u + (at(n2, u, v) - 0.5) * 0.05, wv = v + (at(n2, v, u) - 0.5) * 0.05;
      const px = wu * GX, py = wv * GY, cx = Math.floor(px), cy = Math.floor(py);
      let d1 = 9, d2 = 9, best = pts[0];
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const gx = cx + i, gy = cy + j;
        const p = pts[(((gy % GY) + GY) % GY) * GX + (((gx % GX) + GX) % GX)];
        const d = Math.hypot((gx + p.x - px) * 0.85, gy + p.y - py);
        if (d < d1) { d2 = d1; d1 = d; best = p; } else if (d < d2) d2 = d;
      }
      const e = d2 - d1, s = at(fine, u, v) - 0.5, m = at(n2, u * 3, v * 3) - 0.5;
      let c: RGB = best.q < 0.3 ? [148, 132, 110] : mix3([118, 116, 110], [166, 158, 142], best.t);
      let k = 1 + s * 0.45 + m * 0.4;
      const lichen = smooth(0.68, 0.78, at(n1, u * 2, v * 2));
      c = mix3(c, [160, 162, 108], lichen * 0.6);
      const gap = smooth(0.04, 0.16, e);
      if (gap < 1) c = mix3([66, 56, 44], c, gap);
      o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k;
      o.h = Math.pow(clamp(e * 2.2), 0.5) * 0.9 + s * 0.15 + m * 0.2; o.k = 0.92;
    });
  })();

  yield;
  // ---- bark ----
  const bark = surface(256, 1.0, 2.6, (u, v, o) => {
    const ridge = Math.abs(at(n2, u * 3, v * 0.6) - 0.5) * 2;
    const s = at(fine, u, v) - 0.5;
    const k = 0.55 + ridge * 0.8 + s * 0.35;
    const moss = smooth(0.62, 0.8, at(n1, u, v));
    o.r = lerp(104, 96, moss) * k; o.g = lerp(86, 106, moss) * k; o.b = lerp(68, 54, moss) * k;
    o.h = ridge + s * 0.2; o.k = 0.95;
  });

  yield;
  // ---- ground: meadow, painted as thousands of short blades over mottled earth ----
  const meadow = (() => {
    const S = 512;
    const alb = new Float32Array(S * S * 3), h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, a = at(n2, u, v), b = at(n3, u, v), i = y * S + x;
      const c = mix3([66, 84, 38], [104, 118, 52], clamp(a * 0.7 + b * 0.5 - 0.1));
      alb[i * 3] = c[0]; alb[i * 3 + 1] = c[1]; alb[i * 3 + 2] = c[2];
      h[i] = b * 0.3;
    }
    const r = rng(51);
    for (let s = 0; s < 9000; s++) {
      let x = r() * S, y = r() * S;
      const ang = r() * Math.PI * 2, len = 5 + r() * 9, t = r(), q = r();
      const c: RGB = q < 0.1 ? mix3([150, 140, 74], [176, 162, 96], t) : mix3([72, 96, 34], [136, 152, 66], t);
      const dx = Math.cos(ang), dy = Math.sin(ang);
      for (let k = 0; k < len; k++) {
        const i = ((Math.floor(y + dy * k) & 511) << 9) | (Math.floor(x + dx * k) & 511);
        const f = 0.82 + (k / len) * 0.36;
        alb[i * 3] = c[0] * f; alb[i * 3 + 1] = c[1] * f; alb[i * 3 + 2] = c[2] * f;
        h[i] = 0.35 + (k / len) * 0.5;
      }
    }
    let p = 0;
    return surface(S, 4.2, 0.9, (_u, _v, o) => {
      o.r = alb[p * 3]; o.g = alb[p * 3 + 1]; o.b = alb[p * 3 + 2]; o.h = h[p]; o.k = 0.96; p++;
    });
  })();

  yield;
  // ---- trodden earth with pebbles ----
  const pebbles = (seed: number, G: number, density: number) => {
    const r = rng(seed);
    const pts = Array.from({ length: G * G }, () => ({ x: r(), y: r(), rad: r() < density ? 0.12 + r() * 0.3 : 0, t: r() }));
    return (u: number, v: number) => {
      const px = u * G, py = v * G, cx = Math.floor(px), cy = Math.floor(py);
      let best = 0, tone = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const gx = cx + i, gy = cy + j, p = pts[((gy + G) % G) * G + ((gx + G) % G)];
        if (!p.rad) continue;
        const d = 1 - Math.hypot(gx + p.x - px, gy + p.y - py) / p.rad;
        if (d > best) { best = d; tone = p.t; }
      }
      return { d: best, tone };
    };
  };
  const dirtP = pebbles(61, 34, 0.2);
  const dirt = surface(512, 3.4, 1.8, (u, v, o) => {
    const a = at(n2, u, v), b = at(n3, u, v), s = at(fine, u, v) - 0.5;
    const c = mix3([124, 96, 66], [172, 140, 100], clamp(a * 0.8 + b * 0.4 - 0.1));
    const pb = dirtP(u, v);
    let k = 1 + s * 0.2;
    let r = c[0], g = c[1], bl = c[2];
    if (pb.d > 0) { const pc = mix3([132, 114, 92], [172, 150, 118], pb.tone); const t = smooth(0, 0.25, pb.d); r = lerp(r, pc[0], t); g = lerp(g, pc[1], t); bl = lerp(bl, pc[2], t); k *= 0.85 + pb.d * 0.35; }
    o.r = r * k; o.g = g * k; o.b = bl * k;
    o.h = a * 0.5 + b * 0.25 + Math.sqrt(pb.d) * 0.45 + s * 0.15; o.k = 0.95;
  });

  yield;
  const soil = surface(512, 2.0, 3.0, (u, v, o) => {
    const fur = Math.sin((u * 6 + (at(n2, u, v) - 0.5) * 0.3) * Math.PI * 2) * 0.5 + 0.5;
    const b = at(n3, u * 2, v * 2), s = at(fine, u, v) - 0.5;
    const c = mix3([66, 46, 31], [118, 86, 58], clamp(fur * 0.7 + (b - 0.5) * 0.9 + 0.15));
    const k = 1 + s * 0.5;
    o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k;
    o.h = fur * 0.7 + b * 0.4 + s * 0.2; o.k = 0.97;
  });

  yield;
  const sandP = pebbles(71, 52, 0.22);
  const sand = surface(512, 3.0, 1.2, (u, v, o) => {
    const a = at(n2, u, v), s = at(fine, u, v) - 0.5;
    const rip = Math.sin((v * 11 + (at(n1, u, v) - 0.5) * 2.2) * Math.PI * 2) * 0.5 + 0.5;
    const c = mix3([176, 152, 112], [208, 186, 144], clamp(a * 0.9 + rip * 0.25 - 0.1));
    const pb = sandP(u, v);
    let r = c[0], g = c[1], b = c[2];
    if (pb.d > 0) { const pc = pb.tone > 0.8 ? [232, 222, 204] : mix3([104, 98, 90], [156, 140, 118], pb.tone); const t = smooth(0, 0.2, pb.d); r = lerp(r, pc[0], t); g = lerp(g, pc[1], t); b = lerp(b, pc[2], t); }
    const k = 1 + s * 0.3;
    o.r = r * k; o.g = g * k; o.b = b * k;
    o.h = rip * 0.35 + Math.sqrt(pb.d) * 0.5 + s * 0.25; o.k = 0.93;
  });

  yield;
  // ripples for the water
  const wave = fbmField(83, 8, 5, 0.6);
  const hh = new Float32Array(256 * 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) hh[y * 256 + x] = wave[y * 2 * 512 + x * 2];
  const waterNormal = dataTex(normalFromHeight(hh, 256, 2.2), 256, false);

  // grey noise used by the terrain shader to break edges and tiling
  const nd = new Uint8Array(512 * 512 * 4);
  for (let i = 0; i < 512 * 512; i++) { nd[i * 4] = n1[i] * 255; nd[i * 4 + 1] = n2[i] * 255; nd[i * 4 + 2] = n3[i] * 255; nd[i * 4 + 3] = 255; }
  const noise = dataTex(nd, 512, false);

  return { shingles, clapboard, logs, planks, brick, stone, bark, meadow, dirt, soil, sand, waterNormal, noise, fields: { n1, n2, n3 } };
}
export type Textures = ReturnType<typeof makeTextures>;
