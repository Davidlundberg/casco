// One smooth ground mesh: four painted surfaces blended by noise-broken masks, ruts in the road,
// and a soft baked shade under everything that stands on it.
import * as THREE from 'three';
import type { Textures } from './textures';
import { at, clamp, lerp, rng, smooth } from './noise';
import type { Tuft } from './foliage';
import { season } from './mat';

export interface Blot { x: number; z: number; w: number; d: number; rot?: number; k?: number }
export interface Ground {
  bounds: { x0: number; x1: number; z0: number; z1: number };
  road: [number, number][]; path: [number, number][]; stream: [number, number][];
  shore: (x: number) => number;
  yards: Blot[]; soil: Blot[];
  /** places where no grass grows: buildings, stacks */
  solid: Blot[];
  contact: Blot[];
  /** more foot paths besides `path` */
  paths?: [number, number][][];
}
export const WATER_Y = -0.2;

function segDist(x: number, z: number, line: [number, number][]) {
  let best = 1e9, side = 1;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const px = x - ax - dx * t, pz = z - az - dz * t;
    const d = Math.hypot(px, pz);
    if (d < best) { best = d; side = Math.sign(px * dz - pz * dx) || 1; }
  }
  return best * side;
}
/** signed distance-like value inside a rounded rectangle blot: 1 in the middle, 0 outside the edge */
function inBlot(x: number, z: number, b: Blot, soft: number) {
  const c = Math.cos(b.rot ?? 0), s = Math.sin(b.rot ?? 0);
  const dx = x - b.x, dz = z - b.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  const ex = Math.abs(lx) - b.w / 2, ez = Math.abs(lz) - b.d / 2;
  const d = Math.hypot(Math.max(ex, 0), Math.max(ez, 0)) + Math.min(Math.max(ex, ez), 0);
  return 1 - smooth(-soft, soft, d);
}

export function makeField(cfg: Ground, fields: Textures['fields']) {
  const { n1, n2 } = fields;
  const height = (x: number, z: number) => {
    let y = (at(n1, x / 37 + 0.1, z / 37) - 0.5) * 0.7 + (at(n2, x / 13, z / 13) - 0.5) * 0.12;
    let flat = 0;
    for (const b of cfg.solid) flat = Math.max(flat, inBlot(x, z, { ...b, w: b.w + 0.6, d: b.d + 0.6 }, 1.0));
    y *= 1 - flat;
    const rd = Math.abs(segDist(x, z, cfg.road));
    y -= (1 - smooth(0.6, 1.2, rd)) * 0.04;
    // stream bed with a cut bank
    const sd = Math.abs(segDist(x, z, cfg.stream)) + (at(n2, x / 5, z / 5) - 0.5) * 1.05;
    y = lerp(-0.65, y, smooth(0.45, 1.35, sd));
    // beach falling into the sea
    const s = z - cfg.shore(x);
    if (s > -3.5) {
      const beach = lerp(y, -0.05, smooth(-3.5, -1.2, s));
      y = Math.min(y, s < 0 ? beach : -0.05 - smooth(0, 4.5, s) * 1.1);
    }
    return y;
  };
  const masks = (x: number, z: number, y = height(x, z)) => {
    const rd = segDist(x, z, cfg.road);
    let pd = segDist(x, z, cfg.path);
    for (const q of cfg.paths ?? []) { const d = segDist(x, z, q); if (Math.abs(d) < Math.abs(pd)) pd = d; }
    const sd = Math.abs(segDist(x, z, cfg.stream));
    let dirt = Math.max(1 - smooth(0.7, 1.35, Math.abs(rd)), (1 - smooth(0.2, 0.7, Math.abs(pd))) * 0.85);
    for (const y of cfg.yards) dirt = Math.max(dirt, inBlot(x, z, y, 0.9) * (y.k ?? 0.8));
    let soil = 0;
    for (const s of cfg.soil) soil = Math.max(soil, inBlot(x, z, s, 0.18));
    const shore = z - cfg.shore(x);
    let sand = smooth(-2.6, -1.0, shore);
    sand = Math.max(sand, (1 - smooth(0.7, 1.2, sd)) * 0.3);
    dirt = Math.max(dirt, (1 - smooth(1.1, 1.7, sd)) * 0.75);
    const wet = Math.max(1 - smooth(0.02, 0.34, y - WATER_Y), 0);
    return { dirt, soil, sand, wet, rd, pd };
  };
  return { height, masks };
}
export type Field = ReturnType<typeof makeField>;

/** colour drift of the grass, shared by the ground and the blades */
function meadowTint(x: number, z: number, f: Textures['fields'], out: THREE.Color) {
  const a = at(f.n1, x / 19 + 0.3, z / 19 + 0.7), b = at(f.n2, x / 9 + 0.5, z / 9);
  out.setRGB(1, 1, 1);
  const dry = smooth(0.52, 0.8, a);
  const lush = smooth(0.55, 0.78, b) * (1 - dry);
  out.r *= lerp(1, 1.55, dry) * lerp(1, 0.68, lush);
  out.g *= lerp(1, 1.22, dry) * lerp(1, 0.86, lush);
  out.b *= lerp(1, 0.92, dry) * lerp(1, 0.85, lush);
  return out;
}

export function terrainMesh(cfg: Ground, field: Field, tex: Textures, opts: { step?: number; res?: number; chunks?: [number, number]; deferShade?: boolean } = {}) {
  const { x0, x1, z0, z1 } = cfg.bounds;
  const step = opts.step ?? 0.52;
  const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
  const n = (nx + 1) * (nz + 1);
  const pos = new Float32Array(n * 3), splat = new Float32Array(n * 4), road = new Float32Array(n), tint = new Float32Array(n * 3);
  const c = new THREE.Color();
  let i = 0;
  for (let j = 0; j <= nz; j++) for (let k = 0; k <= nx; k++, i++) {
    const x = x0 + (k / nx) * (x1 - x0), z = z0 + (j / nz) * (z1 - z0);
    const y = field.height(x, z), m = field.masks(x, z, y);
    pos.set([x, y, z], i * 3);
    splat.set([m.dirt, m.soil, m.sand, m.wet], i * 4);
    road[i] = clamp(m.rd, -4, 4);
    meadowTint(x, z, tex.fields, c);
    tint.set([c.r, c.g, c.b], i * 3);
  }
  const attrs = {
    position: new THREE.BufferAttribute(pos, 3), splat: new THREE.BufferAttribute(splat, 4),
    roadD: new THREE.BufferAttribute(road, 1), tint: new THREE.BufferAttribute(tint, 3),
  };
  const whole: number[] = [];
  const [cx, cz] = opts.chunks ?? [1, 1];
  const parts: number[][] = Array.from({ length: cx * cz }, () => []);
  for (let j = 0; j < nz; j++) for (let k = 0; k < nx; k++) {
    const a = j * (nx + 1) + k, b = a + 1, d = a + nx + 1, e = d + 1;
    const list = parts[Math.min(cz - 1, Math.floor((j / nz) * cz)) * cx + Math.min(cx - 1, Math.floor((k / nx) * cx))];
    list.push(a, d, b, b, d, e);
    whole.push(a, d, b, b, d, e);
  }
  // normals from the whole sheet so that chunk seams do not show
  const all = new THREE.BufferGeometry();
  all.setAttribute('position', attrs.position);
  all.setIndex(whole);
  all.computeVertexNormals();
  const geos = parts.map((list) => {
    const g = new THREE.BufferGeometry();
    for (const [k, v] of Object.entries(attrs)) g.setAttribute(k, v);
    g.setAttribute('normal', all.attributes.normal);
    g.setIndex(list);
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (const i of list) box.expandByPoint(v.fromArray(pos, i * 3));
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  });

  // soft contact shade painted from above
  const RES = opts.res ?? 14; // pixels per unit
  const cv = document.createElement('canvas');
  cv.width = Math.round((x1 - x0) * RES); cv.height = Math.round((z1 - z0) * RES);
  const g2 = cv.getContext('2d', { willReadFrequently: true })!;
  const paintShade = () => {
  g2.fillStyle = '#fff'; g2.fillRect(0, 0, cv.width, cv.height);
  for (const b of cfg.contact) {
    // soft edge from a few stacked rectangles: a canvas blur filter costs a quarter of a second here
    g2.save();
    g2.translate((b.x - x0) * RES, (b.z - z0) * RES);
    g2.rotate(-(b.rot ?? 0));
    for (const [grow, a] of [[1.5, 0.05], [1.1, 0.07], [0.75, 0.09], [0.45, 0.1], [0.2, 0.17], [-0.05, 0.19], [-0.35, 0.12]] as const) {
      const w = Math.max(0.1, b.w + grow) * RES, d = Math.max(0.1, b.d + grow) * RES;
      g2.fillStyle = `rgba(0,0,0,${a * (b.k ?? 1)})`;
      g2.beginPath();
      g2.roundRect(-w / 2, -d / 2, w, d, Math.min(w, d) * 0.45);
      g2.fill();
    }
    g2.restore();
  }
  };
  g2.fillStyle = '#fff'; g2.fillRect(0, 0, cv.width, cv.height);
  if (!opts.deferShade) paintShade();
  const shade = new THREE.CanvasTexture(cv);
  shade.flipY = false;

  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.55 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tGrass: { value: tex.meadow.map }, tDirt: { value: tex.dirt.map }, tSoil: { value: tex.soil.map }, tSand: { value: tex.sand.map },
      nGrass: { value: tex.meadow.normalMap }, nDirt: { value: tex.dirt.normalMap }, nSoil: { value: tex.soil.normalMap }, nSand: { value: tex.sand.normalMap },
      tNoise: { value: tex.noise }, tShade: { value: shade }, uSnow: season.uSnow, uGrass: season.uGrass,
      uBounds: { value: new THREE.Vector4(x0, z0, x1 - x0, z1 - z0) },
    });
    s.vertexShader = `attribute vec4 splat; attribute float roadD; attribute vec3 tint;
      varying vec4 vSplat; varying float vRoad; varying vec3 vTint; varying vec3 vW;\n` +
      s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vSplat = splat; vRoad = roadD; vTint = tint; vW = position;`);
    s.fragmentShader = `uniform sampler2D tGrass, tDirt, tSoil, tSand, nGrass, nDirt, nSoil, nSand, tNoise, tShade; uniform vec4 uBounds; uniform float uSnow; uniform vec3 uGrass;
      varying vec4 vSplat; varying float vRoad; varying vec3 vTint; varying vec3 vW;\n` +
      s.fragmentShader
        .replace('#include <map_fragment>', `
        vec2 p = vW.xz;
        vec3 nz = texture2D(tNoise, p / 7.0).rgb;
        vec3 nzBig = texture2D(tNoise, p / 31.0 + 0.37).rgb;
        float br = (nz.b - 0.5) * 0.9 + (nz.g - 0.5) * 0.7;
        float wd = smoothstep(0.36, 0.62, vSplat.x + br * 0.75 * step(0.02, vSplat.x));
        float ws = smoothstep(0.42, 0.58, vSplat.y + br * 0.35 * step(0.02, vSplat.y));
        float wa = smoothstep(0.34, 0.66, vSplat.z + br * 0.6 * step(0.02, vSplat.z));
        // two scales of the meadow, swapped by noise, hide the repeat
        float swap = smoothstep(0.42, 0.58, nz.r);
        vec2 gu2 = mat2(0.62, -0.78, 0.78, 0.62) * p / 5.9 + 0.31;
        vec3 grassC = mix(texture2D(tGrass, p / 4.2).rgb, texture2D(tGrass, gu2).rgb, swap) * vTint;
        grassC *= (0.82 + nzBig.g * 0.38) * uGrass;
        // bare patches and clover in the sward
        float bare = smoothstep(0.66, 0.8, texture2D(tNoise, p / 4.3 + 0.6).g);
        vec3 dirtC = texture2D(tDirt, p / 3.4).rgb * (0.82 + nzBig.r * 0.36);
        grassC = mix(grassC, dirtC * vec3(0.8, 0.82, 0.62), bare * 0.55);
        float litter = smoothstep(0.7, 0.82, texture2D(tNoise, p / 1.7 + 0.2).b) * smoothstep(0.55, 0.75, nzBig.b);
        grassC = mix(grassC, grassC * vec3(1.5, 1.1, 0.75), litter);
        vec3 col = grassC;
        col = mix(col, dirtC, wd);
        // road: two wheel ruts and a grassy crown
        float onRoad = 1.0 - smoothstep(0.85, 1.15, abs(vRoad));
        float wob = (nz.g - 0.5) * 0.25;
        float rut = (1.0 - smoothstep(0.08, 0.25, abs(abs(vRoad + wob) - 0.5))) * onRoad;
        float ridge = (1.0 - smoothstep(0.04, 0.16, abs(abs(vRoad + wob) - 0.8))) * onRoad;
        col = mix(col, col * vec3(1.32, 1.28, 1.2), ridge * 0.8 * wd);
        float crown = (1.0 - smoothstep(0.02, 0.24, abs(vRoad + wob))) * onRoad;
        col *= mix(vec3(1.0), vec3(0.63, 0.58, 0.54), rut);
        col = mix(col, grassC * 0.95, crown * smoothstep(0.3, 0.52, nz.b));
        float puddle = rut * smoothstep(0.64, 0.74, texture2D(tNoise, p / 5.1 + 0.13).r);
        col = mix(col, col * vec3(0.42, 0.4, 0.4), puddle);
        col = mix(col, texture2D(tSoil, p / 2.0).rgb, ws);
        vec3 sandC = texture2D(tSand, p / 3.0).rgb * (0.9 + nzBig.g * 0.2);
        col = mix(col, sandC, wa);
        float wet = vSplat.w;
        col *= 1.0 - wet * 0.42;
        float snow = 0.0;
        float shadeV = texture2D(tShade, (p - uBounds.xy) / uBounds.zw).r;
        if (uSnow > 0.001) {
          // everything lies under it: no summer paint shows through but what feet have trodden
          snow = uSnow;
          vec3 snowC = vec3(0.72, 0.76, 0.86) * (0.9 + nz.g * 0.1 + nzBig.r * 0.1);
          // feet and wheels tread it down to a grey brown
          float trod = clamp(mix(0.45 * smoothstep(0.7, 1.0, wd), wd * (0.72 + nz.b * 0.35), onRoad) + rut * 0.8, 0.0, 0.92);
          snowC = mix(snowC, vec3(0.3, 0.26, 0.24), trod);
          col = mix(col, snowC, snow);
        }
        col *= mix(mix(vec3(0.34, 0.33, 0.4), vec3(0.66, 0.74, 0.94), snow), vec3(1.0), shadeV);
        diffuseColor.rgb = col;`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.95, 0.5, wet * wa); roughnessFactor = mix(roughnessFactor, 0.07, puddle * (1.0 - snow)); roughnessFactor = mix(roughnessFactor, 0.82, snow);`)
        .replace('#include <normal_fragment_maps>', `
        vec3 tn = texture2D(nGrass, p / 4.2).xyz * 2.0 - 1.0;
        tn = mix(tn, texture2D(nDirt, p / 3.4).xyz * 2.0 - 1.0, wd);
        tn = mix(tn, texture2D(nSoil, p / 2.0).xyz * 2.0 - 1.0, ws);
        tn = mix(tn, texture2D(nSand, p / 3.0).xyz * 2.0 - 1.0, wa);
        tn.xy *= (1.0 - puddle) * (1.0 - snow * 0.75);
        tn.y += sign(abs(vRoad + wob) - 0.5) * sign(vRoad) * rut * 0.7;
        // u runs with +x, v with +z
        normal = normalize(normal + (viewMatrix * vec4(tn.x, 0.0, tn.y, 0.0)).xyz * 0.9);`);
  };
  const group = new THREE.Group();
  for (const g of geos) { const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; group.add(mesh); }
  /** recompute the worn earth and soil round a spot after what stands there changed */
  const repaint = (x: number, z: number, r: number) => {
    for (let j = 0; j <= nz; j++) for (let k = 0; k <= nx; k++) {
      const px = x0 + (k / nx) * (x1 - x0), pz = z0 + (j / nz) * (z1 - z0);
      if (Math.abs(px - x) > r || Math.abs(pz - z) > r) continue;
      const m = field.masks(px, pz);
      attrs.splat.setXYZW(j * (nx + 1) + k, m.dirt, m.soil, m.sand, m.wet);
    }
    attrs.splat.needsUpdate = true;
  };
  return { group, repaint, shade: () => { paintShade(); shade.needsUpdate = true; } };
}

/** where grass blades and flowers go: thick in meadow, thinning into worn places */
export function scatter(cfg: Ground, field: Field, tex: Textures, area: { x0: number; x1: number; z0: number; z1: number }, spacing: number,
  /** stands of long seeding grass away from paths and yards */
  tall = false) {
  const r = rng(404);
  const tufts: Tuft[] = [], heads: Tuft[] = [];
  const c = new THREE.Color();
  const green = new THREE.Color(0x667a32);
  for (let z = area.z0; z < area.z1; z += spacing) for (let x = area.x0; x < area.x1; x += spacing) {
    const px = x + (r() - 0.5) * spacing, pz = z + (r() - 0.5) * spacing;
    const y = field.height(px, pz), m = field.masks(px, pz, y);
    if (y < WATER_Y + 0.06) continue;
    let solid = 0;
    for (const b of cfg.solid) solid = Math.max(solid, inBlot(px, pz, b, 0.1));
    if (solid > 0.5) continue;
    const verge = (Math.abs(m.rd) > 1.0 && Math.abs(m.rd) < 1.7) || Math.abs(m.rd) < 0.2;
    const worn = Math.max(m.dirt * 0.93, m.soil * 1.2, m.sand * 0.85);
    const clump = at(tex.fields.n2, px / 6 + 0.2, pz / 6 + 0.4);
    if (!verge && r() < worn) continue;
    if (!verge && clump < 0.36 && r() < 0.7) continue;
    meadowTint(px, pz, tex.fields, c);
    const col = green.clone().multiply(c);
    col.offsetHSL((r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.06);
    if (m.sand > 0.3) col.setRGB(0.42, 0.4, 0.17);
    const s = 0.62 + smooth(0.45, 0.75, clump) * 0.75 + r() * 0.25 + (verge ? 0.15 : 0);
    let long = 1;
    if (tall && m.dirt < 0.05 && m.soil < 0.05 && m.sand < 0.2 && Math.abs(m.rd) > 2.2 && Math.abs(m.pd) > 1.1) {
      const stand = smooth(0.56, 0.72, at(tex.fields.n1, px / 5.3 + 0.15, pz / 5.3 + 0.35));
      long = 1 + stand * (0.7 + r() * 0.7);
      if (stand > 0.5 && r() < 0.35) col.lerp(new THREE.Color(0x9a8a42), 0.65);
      else col.multiplyScalar(1 - stand * 0.18);
    }
    tufts.push({ x: px, y, z: pz, s: s * long * (1 - m.dirt * 0.45), color: col });
    const bloom = at(tex.fields.n1, px / 8 + 0.6, pz / 8 + 0.1);
    if (bloom > 0.62 && r() < 0.2 && worn < 0.3) {
      const kind = at(tex.fields.n2, px / 17, pz / 17);
      const color = new THREE.Color(kind < 0.45 ? 0xf2eedc : kind < 0.62 ? 0xe9c230 : 0x8d72c4);
      heads.push({ x: px, y: y + 0.03, z: pz, s: 0.8 + r() * 0.5, color });
    }
  }
  return { tufts, heads };
}
