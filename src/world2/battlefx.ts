// Black powder and fire: lit smoke puffs with soft ground fade, muzzle flashes that light the men
// around them, dirt, splinters, embers and building fires. Four draw calls, fixed pools, no per-frame allocation.
import * as THREE from 'three';

export type GroundFn = (x: number, z: number) => number;

export interface BattleFx {
  /** shot from a muzzle at (x,y,z) towards the unit vector (dx,dz) */
  muzzle(x: number, y: number, z: number, dx: number, dz: number): void;
  dirt(x: number, z: number): void;
  splinters(x: number, y: number, z: number): void;
  wound(x: number, y: number, z: number): void;
  dust(x: number, z: number): void;
  clash(x: number, z: number): void;
  /** keep a building alight here until clear() */
  ignite(id: string, x: number, z: number, lift?: number): void;
  update(dt: number): void;
  clear(): void;
}

const WIND_X = 0.5, WIND_Z = -0.14;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- textures
function hash(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** four cauliflower puffs: rgb = surface normal, a = density */
function puffAtlas(): THREE.DataTexture {
  const N = 128, data = new Uint8Array(N * N * 4 * 4), h = new Float32Array(N * N);
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < 4; t++) {
    const lobes: [number, number, number][] = [[0, 0, 0.55]];
    for (let i = 0; i < 16; i++) { const a = r() * 6.283, d = 0.18 + r() * 0.38; lobes.push([Math.cos(a) * d, Math.sin(a) * d, 0.16 + r() * 0.2]); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x / (N - 1)) * 2 - 1, v = (y / (N - 1)) * 2 - 1;
      let top = 0;
      for (const [cx, cy, cr] of lobes) { const q = cr * cr - (u - cx) ** 2 - (v - cy) ** 2; if (q > 0) top = Math.max(top, Math.sqrt(q)); }
      const n = vnoise(u * 7 + t * 9, v * 7) * 0.65 + vnoise(u * 17, v * 17 + t * 5) * 0.35;
      h[y * N + x] = top * (0.65 + n * 0.7);
    }
    const ox = (t % 2) * N, oy = Math.floor(t / 2) * N;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const at = (i: number, j: number) => h[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];
      const nx = (at(x - 3, y) - at(x + 3, y)) * 5.5, ny = (at(x, y - 3) - at(x, y + 3)) * 5.5;
      const l = Math.hypot(nx, ny, 1);
      const u = (x / (N - 1)) * 2 - 1, v = (y / (N - 1)) * 2 - 1;
      const edge = Math.max(0, 1 - Math.max(0, Math.hypot(u, v) - 0.62) / 0.36);
      const alpha = Math.min(1, at(x, y) * 2.3) * edge;
      const o = ((oy + y) * N * 2 + ox + x) * 4;
      data[o] = (nx / l * 0.5 + 0.5) * 255; data[o + 1] = (ny / l * 0.5 + 0.5) * 255; data[o + 2] = (1 / l * 0.5 + 0.5) * 255; data[o + 3] = alpha * 255;
    }
  }
  const tex = new THREE.DataTexture(data, N * 2, N * 2, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** tile 0: a ragged star of fire, tile 1: a soft glow */
function flashAtlas(): THREE.CanvasTexture {
  const n = 128, c = document.createElement('canvas');
  c.width = n * 2; c.height = n;
  const g = c.getContext('2d')!;
  const glow = (x: number, y: number, r: number, stops: [number, string][]) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    for (const [k, col] of stops) gr.addColorStop(k, col);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  glow(n / 2, n / 2, n / 2, [[0, 'rgba(255,220,150,0.9)'], [0.4, 'rgba(255,130,30,0.45)'], [1, 'rgba(255,90,0,0)']]);
  g.save();
  g.translate(n / 2, n / 2);
  g.fillStyle = 'rgba(255,205,100,0.95)';
  for (let i = 0; i < 9; i++) {
    g.rotate((Math.PI * 2) / 9);
    const len = n * (0.2 + hash(i, 3) * 0.28);
    g.beginPath(); g.moveTo(-6, 0); g.quadraticCurveTo(-2, -len * 0.6, 0, -len); g.quadraticCurveTo(3, -len * 0.5, 6, 0); g.fill();
  }
  g.restore();
  glow(n / 2, n / 2, n * 0.18, [[0, 'rgba(255,255,240,1)'], [0.6, 'rgba(255,240,190,0.9)'], [1, 'rgba(255,200,90,0)']]);
  glow(n * 1.5, n / 2, n / 2, [[0, 'rgba(255,190,100,0.8)'], [0.5, 'rgba(255,130,40,0.28)'], [1, 'rgba(255,100,0,0)']]);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- shaders
const VERT = /* glsl */ `
attribute vec4 aPos;   // centre, size
attribute vec4 aCol;
attribute vec4 aMisc;  // rotation, tile, ground height, flat on the ground
varying vec2 vUv;
varying vec4 vCol;
varying vec3 vW;
varying vec3 vM;
#include <fog_pars_vertex>
void main() {
  float c = cos(aMisc.x), s = sin(aMisc.x);
  vec2 p = mat2(c, s, -s, c) * position.xy * aPos.w;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 w = aPos.xyz + right * p.x + up * p.y + back * aPos.w * 0.3;
  if (aMisc.w > 0.5) w = aPos.xyz + vec3(p.x, 0.0, -p.y);
  vW = w;
  vM = vec3(c, s, aMisc.z);
  vCol = aCol;
  vUv = uv;
  float t = aMisc.y;
  vec4 mvPosition = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = (uv + vec2(mod(t, 2.0), floor(t / 2.0)));
  #include <fog_vertex>
}`;

const SMOKE_FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec3 uSun;
uniform vec4 uFlash[8];
varying vec2 vUv;
varying vec4 vCol;
varying vec3 vW;
varying vec3 vM;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv * 0.5);
  vec3 n = t.rgb * 2.0 - 1.0;
  n.xy = mat2(vM.x, vM.y, -vM.y, vM.x) * n.xy;
  vec3 sunView = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
  float lit = clamp(dot(normalize(n), sunView) * 0.55 + 0.45, 0.0, 1.0);
  vec3 col = vCol.rgb * (vec3(0.3, 0.37, 0.55) + vec3(1.5, 1.14, 0.76) * lit * lit * lit * 1.3);
  for (int i = 0; i < 8; i++) {
    vec3 d = uFlash[i].xyz - vW;
    col += vec3(1.0, 0.55, 0.2) * uFlash[i].w * 2.6 / (1.0 + dot(d, d) * 1.3);
  }
  float a = vCol.a * t.a * smoothstep(vM.z - 0.05, vM.z + 0.55, vW.y);
  if (a < 0.008) discard;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const FLASH_FRAG = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
varying vec4 vCol;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv * vec2(0.5, 1.0));
  gl_FragColor = vec4(vCol.rgb * t.rgb, vCol.a * t.a);
  if (gl_FragColor.a < 0.01) discard;
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- particle layer
interface Part {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  age: number; life: number; s0: number; s1: number; grow: number;
  r: number; g: number; b: number; a: number; rot: number; spin: number;
  drag: number; rise: number; wind: number; ground: number; tile: number; flat: number; fadeIn: number;
}
const blank = (): Part => ({
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, s0: 1, s1: 1, grow: 1, r: 1, g: 1, b: 1, a: 1,
  rot: 0, spin: 0, drag: 0, rise: 0, wind: 0, ground: -99, tile: 0, flat: 0, fadeIn: 14,
});

class Layer {
  private pool: Part[] = [];
  private n = 0;
  private next = 0;
  private pos: THREE.InstancedBufferAttribute;
  private col: THREE.InstancedBufferAttribute;
  private misc: THREE.InstancedBufferAttribute;
  private geo = new THREE.InstancedBufferGeometry();
  readonly mesh: THREE.Mesh;

  constructor(max: number, mat: THREE.ShaderMaterial, order: number) {
    for (let i = 0; i < max; i++) this.pool.push(blank());
    const q = new THREE.PlaneGeometry(1, 1);
    this.geo.index = q.index;
    this.geo.setAttribute('position', q.getAttribute('position'));
    this.geo.setAttribute('uv', q.getAttribute('uv'));
    const attr = (name: string) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(name, a);
      return a;
    };
    this.pos = attr('aPos'); this.col = attr('aCol'); this.misc = attr('aMisc');
    this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
  }

  spawn(x: number, y: number, z: number): Part {
    const p = this.n < this.pool.length ? this.pool[this.n++] : this.pool[(this.next = (this.next + 1) % this.pool.length)];
    p.x = x; p.y = y; p.z = z;
    p.age = 0; p.vx = p.vy = p.vz = 0; p.drag = p.rise = p.wind = p.spin = 0; p.flat = 0; p.tile = 0; p.ground = -99; p.fadeIn = 14;
    p.rot = Math.random() * 6.283; p.grow = 1;
    return p;
  }

  clear() { this.n = 0; this.geo.instanceCount = 0; this.mesh.visible = false; }

  update(dt: number) {
    const pos = this.pos.array as Float32Array, col = this.col.array as Float32Array, misc = this.misc.array as Float32Array;
    let i = 0;
    while (i < this.n) {
      const p = this.pool[i];
      p.age += dt;
      if (p.age >= p.life) {
        const last = --this.n;
        this.pool[i] = this.pool[last]; this.pool[last] = p;
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k + p.rise * p.drag * dt;
      p.x += (p.vx + WIND_X * p.wind) * dt;
      p.y += p.vy * dt;
      p.z += (p.vz + WIND_Z * p.wind) * dt;
      p.rot += p.spin * dt;
      const u = p.age / p.life;
      const fade = Math.min(1, p.age * p.fadeIn + 0.2) * (u < 0.3 ? 1 : (1 - (u - 0.3) / 0.7) ** 1.3);
      const j = i * 4;
      pos[j] = p.x; pos[j + 1] = p.y; pos[j + 2] = p.z; pos[j + 3] = p.s0 + (p.s1 - p.s0) * (1 - Math.exp(-p.age * p.grow * 2));
      col[j] = p.r; col[j + 1] = p.g; col[j + 2] = p.b; col[j + 3] = p.a * fade;
      misc[j] = p.rot; misc[j + 1] = p.tile; misc[j + 2] = p.ground; misc[j + 3] = p.flat;
      i++;
    }
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) { this.pos.needsUpdate = true; this.col.needsUpdate = true; this.misc.needsUpdate = true; }
  }
}

// ---------------------------------------------------------------- flame cards
const FLAME_VERT = /* glsl */ `
attribute vec4 aPos;  // foot of the card, seed
attribute vec2 aSize;
varying vec2 vUv;
varying float vSeed;
uniform float uTime;
void main() {
  vUv = uv;
  vSeed = aPos.w;
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  float flick = 1.0 + 0.16 * sin(uTime * (9.0 + fract(aPos.w) * 5.0) + aPos.w * 7.0);
  float sway = sin(uTime * 3.0 + aPos.w * 3.0) * 0.18 * uv.y * uv.y;
  vec3 w = aPos.xyz + right * (position.x * aSize.x + sway) + vec3(0.0, uv.y * aSize.y * flick, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const FLAME_FRAG = /* glsl */ `
varying vec2 vUv;
varying float vSeed;
uniform float uTime;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 q = vec2(vUv.x * 3.2 + vSeed * 13.0, vUv.y * 3.0 - uTime * 2.8);
  float t = n(q) * 0.6 + n(q * 2.3 + 4.0) * 0.4;
  float x = (vUv.x - 0.5) * 2.0 + (t - 0.5) * 0.9 * vUv.y;
  float body = (1.0 - x * x / max(0.04, 1.0 - vUv.y * 0.85)) - vUv.y * 0.75 + (t - 0.5) * 1.35;
  body *= smoothstep(0.0, 0.12, vUv.y);
  float a = smoothstep(0.02, 0.34, body);
  if (a < 0.01) discard;
  vec3 col = mix(vec3(0.28, 0.02, 0.0), vec3(0.9, 0.22, 0.01), smoothstep(0.05, 0.55, body));
  col = mix(col, vec3(1.0, 0.66, 0.18), smoothstep(0.7, 1.15, body));
  // premultiplied: hot parts add light, cool edges still cover
  gl_FragColor = vec4(col * a, a * 0.72);
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- the whole thing
export function createBattleFx(scene: THREE.Scene, groundY: GroundFn, flashes: THREE.Vector4[]): BattleFx {
  const root = new THREE.Group();
  root.name = 'battlefx';
  scene.add(root);

  const sun = new THREE.Vector3(-0.8, 0.5, 0.3).normalize();
  const particleMat = (frag: string, map: THREE.Texture, additive: boolean) => {
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, uSun: { value: sun.clone() } }]),
      vertexShader: VERT, fragmentShader: frag, transparent: true, depthWrite: false, fog: !additive,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    m.uniforms.map.value = map;
    m.uniforms.uFlash = { value: flashes };
    return m;
  };
  const smoke = new Layer(700, particleMat(SMOKE_FRAG, puffAtlas(), false), 22);
  const glow = new Layer(260, particleMat(FLASH_FRAG, flashAtlas(), true), 24);
  root.add(smoke.mesh, glow.mesh);

  // ---- debris: clods, splinters and chips
  const DEB = 220;
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), DEB);
  debris.frustumCulled = false;
  debris.setColorAt(0, new THREE.Color(1, 1, 1));
  debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  debris.count = 0;
  root.add(debris);
  const bits = Array.from({ length: DEB }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, spin: 0, sx: 0.05, sy: 0.05, sz: 0.05, ground: 0, age: 0, life: 0, r: 1, g: 1, b: 1 }));
  let nextBit = 0;
  const CLOD = new THREE.Color(0x4a3320), WOOD = new THREE.Color(0xc09562), STONE = new THREE.Color(0x8b857a);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  function bit(x: number, y: number, z: number, col: THREE.Color, sx: number, sy: number, sz: number, out: number, up: number) {
    const p = bits[(nextBit = (nextBit + 1) % DEB)];
    p.x = x; p.y = y; p.z = z;
    p.vx = rnd(-out, out); p.vz = rnd(-out, out); p.vy = rnd(up * 0.5, up);
    p.sx = sx; p.sy = sy; p.sz = sz; p.rx = rnd(0, 6); p.ry = rnd(0, 6); p.spin = rnd(-14, 14);
    p.ground = groundY(x, z) + 0.02; p.age = 0; p.life = rnd(1.2, 2.4);
    p.r = col.r; p.g = col.g; p.b = col.b;
  }

  // ---- fire
  const CARDS = 22, MAXFIRE = 6;
  const flameGeo = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  flameGeo.index = plane.index;
  flameGeo.setAttribute('position', plane.getAttribute('position'));
  flameGeo.setAttribute('uv', plane.getAttribute('uv'));
  const flamePos = new THREE.InstancedBufferAttribute(new Float32Array(CARDS * MAXFIRE * 4), 4);
  const flameSize = new THREE.InstancedBufferAttribute(new Float32Array(CARDS * MAXFIRE * 2), 2);
  flameGeo.setAttribute('aPos', flamePos);
  flameGeo.setAttribute('aSize', flameSize);
  flameGeo.instanceCount = 0;
  const flameMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } }, vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const flames = new THREE.Mesh(flameGeo, flameMat);
  flames.frustumCulled = false;
  flames.renderOrder = 20;
  flames.visible = false;
  root.add(flames);
  const fires: { id: string; x: number; y: number; z: number; t: number; smoke: number; ember: number }[] = [];
  let time = 0;

  // ---- flash lights shared with the figures
  let slot = 0;
  function light(x: number, y: number, z: number, power: number) {
    slot = (slot + 1) % flashes.length;
    flashes[slot].set(x, y, z, power);
  }

  function puff(x: number, y: number, z: number, shade: number, a: number, s0: number, s1: number, life: number, ground: number): Part {
    const p = smoke.spawn(x, y, z);
    p.r = shade; p.g = shade * 0.98; p.b = shade * 0.95; p.a = a; p.s0 = s0; p.s1 = s1; p.life = life;
    p.tile = (Math.random() * 4) | 0; p.ground = ground; p.spin = rnd(-0.3, 0.3);
    return p;
  }
  function spark(x: number, y: number, z: number, s: number, a: number, life: number, tile: number): Part {
    const p = glow.spawn(x, y, z);
    p.r = 1; p.g = 1; p.b = 1; p.a = a; p.s0 = p.s1 = s; p.life = life; p.tile = tile; p.fadeIn = 100;
    return p;
  }

  return {
    muzzle(x, y, z, dx, dz) {
      const g = groundY(x, z);
      // the pan flashes at the lock, then the tongue at the muzzle
      spark(x + dx * 0.12, y, z + dz * 0.12, 1.3, 1, 0.16, 0);
      spark(x + dx * 0.45, y, z + dz * 0.45, 0.95, 1, 0.11, 0);
      spark(x + dx * 0.68, y, z + dz * 0.68, 0.38, 1, 0.08, 0);
      spark(x - dx * 0.6, y + 0.12, z - dz * 0.6, 0.35, 0.9, 0.08, 0);
      const ground = spark(x + dx * 0.3, g + 0.06, z + dz * 0.3, 2.6, 0.5, 0.14, 1);
      ground.flat = 1;
      light(x + dx * 0.4, y + 0.1, z + dz * 0.4, 1.0);
      // a hard jet that stalls into a slow bank and is gone inside two and a half seconds
      for (let i = 0; i < 6; i++) {
        const sp = 0.5 + i * 0.95 + rnd(0, 0.6);
        const p = puff(x + dx * 0.25 + rnd(-0.12, 0.12), y + rnd(-0.15, 0.2), z + dz * 0.25, rnd(0.5, 0.82), rnd(0.42, 0.68), 0.22, 0.75 + i * 0.13 + rnd(0, 0.45), rnd(1.6, 2.45), g);
        p.vx = dx * sp + rnd(-0.3, 0.3); p.vz = dz * sp + rnd(-0.3, 0.3); p.vy = rnd(0, 0.35);
        p.drag = 3.0; p.rise = rnd(0.12, 0.45); p.wind = rnd(0.35, 0.9); p.grow = rnd(0.8, 1.5);
      }
      const pan = puff(x - 0.06, y + 0.06, z, 0.7, 0.5, 0.08, 0.45, 0.9, g);
      pan.vy = 0.6; pan.drag = 1.5; pan.wind = 0.5;
    },
    dirt(x, z) {
      const y = groundY(x, z);
      for (let i = 0; i < 3; i++) {
        const p = puff(x + rnd(-0.08, 0.08), y + 0.18 + i * 0.14, z, 0.3, 0.8, 0.12, rnd(0.35, 0.65), rnd(0.5, 0.95), y - 0.3);
        p.r = 0.36; p.g = 0.25; p.b = 0.15; p.vy = 1.4 - i * 0.3; p.drag = 3.5; p.grow = 2.4;
      }
      for (let i = 0; i < 6; i++) bit(x, y + 0.08, z, i % 4 ? CLOD : STONE, 0.04, 0.035, 0.045, 1.2, 4.2);
    },
    splinters(x, y, z) {
      for (let i = 0; i < 9; i++) bit(x, y, z, i < 6 ? WOOD : STONE, i < 6 ? 0.03 : 0.06, 0.025, i < 6 ? rnd(0.1, 0.24) : 0.06, 2.2, 3.4);
      const p = puff(x, y, z, 0.55, 0.6, 0.1, 0.6, 0.7, groundY(x, z));
      p.vy = 0.5; p.drag = 2; p.grow = 2;
    },
    wound(x, y, z) {
      const p = puff(x, y, z, 0.4, 0.5, 0.1, 0.5, 0.45, -99);
      p.r = 0.4; p.g = 0.27; p.b = 0.2; p.vy = 0.3; p.drag = 2; p.grow = 3;
    },
    dust(x, z) {
      const y = groundY(x, z);
      const p = puff(x + rnd(-0.2, 0.2), y + 0.18, z + rnd(-0.2, 0.2), 0.3, 0.34, 0.15, rnd(0.55, 0.95), rnd(0.6, 1.1), y - 0.2);
      p.r = 0.5; p.g = 0.38; p.b = 0.22; p.vy = rnd(0.05, 0.3); p.drag = 1.5; p.wind = 0.3;
    },
    clash(x, z) {
      const y = groundY(x, z);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * 6.283 + rnd(-0.2, 0.2), sp = rnd(1.5, 3.6);
        const p = puff(x, y + 0.2, z, 0.4, 0.42, 0.3, rnd(0.8, 1.4), rnd(0.9, 1.7), y - 0.2);
        p.r = 0.55; p.g = 0.42; p.b = 0.26; p.vx = Math.cos(a) * sp; p.vz = Math.sin(a) * sp * 0.7; p.vy = rnd(0.1, 0.6); p.drag = 2.8; p.wind = 0.3;
      }
    },
    ignite(id, x, z, lift = 0) {
      if (fires.length >= MAXFIRE) return;
      for (let i = 0; i < fires.length; i++) if (fires[i].id === id) return;
      fires.push({ id, x, y: groundY(x, z) + lift, z, t: 0, smoke: 0, ember: 0 });
    },
    update(dt) {
      time += dt;
      flameMat.uniforms.uTime.value = time;
      for (let i = 0; i < flashes.length; i++) if (flashes[i].w > 0) flashes[i].w = Math.max(0, flashes[i].w - dt * 8.5);
      const pa = flamePos.array as Float32Array, sa = flameSize.array as Float32Array;
      for (let i = 0; i < fires.length; i++) {
        const f = fires[i];
        f.t += dt; f.smoke += dt; f.ember += dt;
        const s = Math.min(1, 0.3 + f.t / 3.5);
        // layered cards: low along the walls, taller ones over the roof
        for (let k = 0; k < CARDS; k++) {
          const j = i * CARDS + k;
          const h1 = hash(k, i + 1), h2 = hash(k + 19, i + 4);
          const roof = k < 12; // along the ridge and licking up the near slope; the rest at doors and walls
          pa[j * 4] = f.x + (roof ? ((k % 6) - 2.5) * 0.45 + (hash(k + 7, i) - 0.5) * 0.9 : (h1 - 0.5) * 3.2);
          pa[j * 4 + 1] = f.y + (roof ? (k < 6 ? 1.9 + h2 * 0.45 : 1.1 + hash(k, i + 9) * 0.75) : 0.05 + h2 * 0.55);
          pa[j * 4 + 2] = f.z + (roof ? (k < 6 ? h2 * 0.4 - 0.1 : 0.9 + h2 * 0.35) : 1.25 + h2 * 0.35);
          pa[j * 4 + 3] = k * 1.37 + i * 3.1;
          sa[j * 2] = (roof ? 0.75 + h2 * 0.55 : 0.45 + h2 * 0.5) * s;
          sa[j * 2 + 1] = (roof ? (k < 6 ? 1.0 + h1 * 1.9 : 0.35 + h1 * h1 * 1.2) : 0.6 + h1 * 0.9) * s;
        }
        if (Math.random() < dt * 12) {
          const g = spark(f.x + rnd(-0.6, 0.6), f.y + rnd(0.8, 2), f.z + rnd(0, 1), rnd(2.5, 3.8) * s, 0.2, 0.22, 1);
          g.fadeIn = 12;
          const floor = spark(f.x, f.y + 0.07, f.z + 1, 6 * s, 0.22, 0.25, 1);
          floor.flat = 1;
          light(f.x, f.y + 1.2, f.z + 1.4, rnd(0.25, 0.45));
        }
        while (f.ember > 0.07) {
          f.ember -= 0.07;
          const e = spark(f.x + rnd(-1.3, 1.3), f.y + rnd(1, 2.2), f.z + rnd(-0.5, 0.8), rnd(0.09, 0.17), 1, rnd(0.7, 1.7), 0);
          e.vy = rnd(0.8, 2.4); e.vx = rnd(-0.6, 0.6); e.vz = rnd(-0.5, 0.5); e.wind = 1.1; e.g = 0.75; e.b = 0.4;
        }
        while (f.smoke > 0.13) {
          f.smoke -= 0.13;
          const p = puff(f.x + rnd(-0.9, 0.9), f.y + rnd(3.1, 3.7), f.z + rnd(-0.5, 0.5), rnd(0.05, 0.18), 0.72, 0.7, rnd(2.2, 3.4), rnd(3.5, 5.5), -99);
          p.r *= 1.3; p.b *= 0.72; p.vy = rnd(1.0, 1.7); p.drag = 0.4; p.rise = 1.2; p.wind = rnd(0.9, 1.6); p.grow = 0.3; p.fadeIn = 2;
        }
      }
      flameGeo.instanceCount = fires.length * CARDS;
      flames.visible = fires.length > 0;
      if (fires.length) { flamePos.needsUpdate = true; flameSize.needsUpdate = true; }

      let n = 0;
      for (let i = 0; i < DEB; i++) {
        const p = bits[i];
        if (p.age >= p.life) continue;
        p.age += dt;
        if (p.y > p.ground || p.vy > 0) {
          p.vy -= 12 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.spin * dt; p.ry += p.spin * 0.6 * dt;
          if (p.y <= p.ground) { p.y = p.ground; p.vy = 0; p.rx = 0; }
        }
        const k = Math.min(1, (p.life - p.age) * 3);
        M.compose(V.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.rx, p.ry, 0)), S.set(p.sx * k, p.sy * k, p.sz * k));
        debris.setMatrixAt(n, M);
        debris.setColorAt(n++, C.setRGB(p.r, p.g, p.b));
      }
      debris.count = n;
      debris.visible = n > 0;
      if (n) { debris.instanceMatrix.needsUpdate = true; debris.instanceColor!.needsUpdate = true; }
      smoke.update(dt);
      glow.update(dt);
    },
    clear() {
      fires.length = 0; flameGeo.instanceCount = 0; flames.visible = false;
      for (let i = 0; i < DEB; i++) bits[i].life = 0;
      debris.count = 0; debris.visible = false;
      smoke.clear(); glow.clear();
      for (let i = 0; i < flashes.length; i++) flashes[i].w = 0;
    },
  };
}
