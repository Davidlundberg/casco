// Battle troops: who stands where, what each man is doing, casualties and the men who help them off,
// company ground marks and standards, and picking.
// sync() reads BattleState each frame and never clears b.events (the main loop does).
import * as THREE from 'three';
import { PLOTS, POSTS } from '../layout';
import type { Band, BattleState, Company } from '../types';
import { createFigures, paletteArray, poseTarget, NPOSE, P, type Action, type Kind, type Palette, type PoseIn, type VariantName } from './figures';
import { createBattleFx } from './battlefx';

export interface Soldiers {
  sync(b: BattleState | null, dt: number): void;
  anchor(id: string): THREE.Vector3 | null;
  pick(ray: THREE.Raycaster): string | null;
  /** x, z pairs at both flanks of every unit still in the fight */
  extents(out: number[]): void;
  /** ring one company in brass */
  select(id: string | null): void;
}

/** figures drawn per man */
const PER_MAN = 0.5;
const SIZE = 1.5; // at least 32 css px tall in the battle view of a 390 wide phone
const GIRTH = 1.07;
const LIE = 8, SINK = 1.6;
const MAX_MARKS = 190;

interface Fig {
  x: number; z: number; heading: number; phase: number; rnd: number; speed: number;
  ox: number; oz: number; rank: number;
  variant: VariantName; pal: Float32Array; hold: 'musket' | 'sword' | 'drum'; scale: number;
  pose: Float32Array;
  fireIn: number; recoil: number; born: number; flee: number;
}
interface Unit {
  id: string; town: boolean; kind: Kind; index: number;
  x: number; z: number; y: number; face: number;
  figs: Fig[]; spawned: number;
  data: Company | Band | null;
  anchor: THREE.Vector3; melee: number; foe: string; aimAt: string; engaged: number; goneFor: number; radiusX: number; radiusZ: number; seen: number;
}
/** a man out of the fight: either he lies where he fell or a friend takes him back */
interface Casualty { f: Fig; helper: Fig | null; t: number; back: number; forward: boolean; stumble: boolean; y: number }

// ---------------------------------------------------------------- dress
const SKIN = [0xd29a76, 0xc0855f, 0xdca886, 0xb87f5c];
const HAIR = [0x3a2517, 0x5a3a20, 0x2a1c14, 0x7a5a34, 0x8a8078];
interface Dress { coat: number[]; legs: number[]; hose: number[]; skin: number[]; hat: number[]; trim: number[]; vest: number[]; hair: number[] }
const DRESS: Record<Kind, Dress> = {
  town: { // worn browns, greys, dull blues and undyed linen
    coat: [0x6e4a2c, 0x55565a, 0x354254, 0x80633c, 0x4d3a2c, 0x706a58, 0x49525a],
    legs: [0x4a3727, 0x3c3f45, 0x6a5538, 0x55483a], hose: [0x8d8778, 0x5c6470, 0x9a8a6a, 0x6b4a36],
    skin: SKIN, hat: [0x2c231c, 0x4a3522, 0x1f1c1a, 0x5c4a34], trim: [0x3a2a1a], vest: [0x8a7452, 0x6a3f2a, 0x55604a, 0x9a9180, 0x3d4a62], hair: HAIR,
  },
  wabanaki: { // trade cloth: deep blue, green, brown, a little madder
    coat: [0x1f3050, 0x33492e, 0x5a3d26, 0x243a5e, 0x6e2a22, 0x2f4634, 0x6a5030],
    legs: [0x2b211d, 0x1e2a44, 0x3c2a1e], hose: [0x4e201a, 0x22283a, 0x3a2a1e, 0x26382a, 0x6a4a2c],
    skin: [0xa87049, 0x9a6440, 0xb27c54], hat: [0x1a1512], trim: [0x23334f, 0x7a2a22, 0x2f4a38, 0x54402e, 0x6e5c40], vest: [0x8a7c62, 0x6e3328, 0x3d4a5c, 0x5c4a30, 0xa4967a], hair: [0x15100d, 0x1c1410, 0x241812],
  },
  canadian: { // undyed blanket capotes, bright sashes and tuques
    coat: [0xa89878, 0x746c60, 0xb2a68c, 0x6a4e34, 0x3a4660],
    legs: [0x4a3426, 0x2c3854, 0x5a4230], hose: [0x2c3854, 0x6a2a20, 0x4a3426],
    skin: SKIN, hat: [0xa6241c, 0x25416e, 0x8e2018, 0xb03022], trim: [0xa8281c, 0x27457a, 0x2f5a3a], vest: [0x5a4634], hair: HAIR,
  },
  marine: {
    coat: [0xaaa99f, 0xa2a39b, 0xb0ab9c], legs: [0x2a3a5c, 0x303c56], hose: [0x2a3a5c, 0x8d8b80],
    skin: SKIN, hat: [0x17161a], trim: [0x293d68], vest: [0x2e3f66], hair: [0x3a2517, 0x8a8a86, 0x2a1c14],
  },
};
const CYCLE: Record<Kind, VariantName[]> = {
  town: ['townCoat', 'townVest', 'townFrock'],
  wabanaki: ['wabMatch', 'wabHood', 'wabCoat'],
  canadian: ['canTuque', 'canHood', 'canTuque'],
  marine: ['marine'],
};
const FLAGS = [0x2b4f86, 0xb8862c, 0x8c2f26, 0x3c6444];

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const frac = (v: number) => v - Math.floor(v);
const noise = (a: number, b: number) => frac(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const turn = (from: number, to: number, k: number) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * k;
};

// ---------------------------------------------------------------- ground marks and standards
function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function createMarks(scene: THREE.Object3D, groundY: (x: number, z: number) => number) {
  // dark contact patch under every man
  const patchTex = canvas(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(18,12,6,0.62)'); gr.addColorStop(0.55, 'rgba(18,12,6,0.3)'); gr.addColorStop(1, 'rgba(18,12,6,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
  const flat = (map: THREE.Texture, offset: number) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset });
  const patches = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), flat(patchTex, -3), MAX_MARKS);
  patches.frustumCulled = false; patches.renderOrder = 2; patches.count = 0;
  scene.add(patches);

  /** a disc or ring that drapes over the ground; `n` of them in one mesh */
  function drape(n: number, radii: number[], seg: number, mat: THREE.Material, order: number) {
    const per = radii.length * (seg + 1);
    const pos = new Float32Array(n * per * 3), uv = new Float32Array(n * per * 2), idx: number[] = [];
    for (let k = 0; k < n; k++) for (let r = 0; r < radii.length; r++) for (let i = 0; i <= seg; i++) {
      const v = k * per + r * (seg + 1) + i, a = (i / seg) * Math.PI * 2;
      uv[v * 2] = 0.5 + Math.cos(a) * radii[r] * 0.5; uv[v * 2 + 1] = 0.5 + Math.sin(a) * radii[r] * 0.5;
      if (r < radii.length - 1 && i < seg) { const b = v + seg + 1; idx.push(v, v + 1, b, v + 1, b + 1, b); }
    }
    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(pos, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', attr);
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = order;
    scene.add(mesh);
    return {
      mesh,
      set(k: number, x: number, z: number, rx: number, rz: number, turnBy: number, lift: number) {
        const c = Math.cos(turnBy), s = Math.sin(turnBy);
        for (let r = 0; r < radii.length; r++) for (let i = 0; i <= seg; i++) {
          const a = (i / seg) * Math.PI * 2, lx = Math.cos(a) * radii[r] * rx, lz = Math.sin(a) * radii[r] * rz;
          const px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
          const o = (k * per + r * (seg + 1) + i) * 3;
          pos[o] = px; pos[o + 1] = groundY(px, pz) + lift; pos[o + 2] = pz;
        }
        attr.needsUpdate = true;
      },
      hide(k: number) { pos.fill(0, k * per * 3, (k + 1) * per * 3); attr.needsUpdate = true; },
    };
  }

  const wornTex = canvas(256, 256, (g) => {
    let seed = 5;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 520; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 108;
      const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, rad = 7 + r() * 16;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const col = r() < 0.55 ? '128,100,62' : r() < 0.5 ? '96,76,46' : '158,134,86';
      gr.addColorStop(0, `rgba(${col},0.16)`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 1300; i++) { // flattened blades
      const a = r() * 6.283, d = Math.sqrt(r()) * 116;
      const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
      g.strokeStyle = r() < 0.5 ? 'rgba(188,170,104,0.5)' : 'rgba(70,56,30,0.42)';
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 12, y + (r() - 0.5) * 5); g.stroke();
    }
  });
  const worn = drape(4, [0, 0.5, 0.8, 1.12], 28, flat(wornTex, -1), 1);
  const brass = drape(1, [0.978, 0.99, 1.008, 1.02], 72, new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0.82, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    map: canvas(256, 256, (g) => {
      const gr = g.createLinearGradient(0, 0, 256, 256);
      gr.addColorStop(0, '#e8c878'); gr.addColorStop(0.35, '#a87a2c'); gr.addColorStop(0.65, '#dcb45c'); gr.addColorStop(1, '#8a6424');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    }),
  }), 3);
  brass.mesh.visible = false;

  // standards: an ash pole with a brass point and a small cloth that lifts in the breeze
  const poleGeo = (() => {
    const parts = [
      new THREE.CylinderGeometry(0.028, 0.036, 2.55, 6).translate(0, 1.27, 0),
      new THREE.ConeGeometry(0.06, 0.2, 6).translate(0, 2.65, 0),
      new THREE.SphereGeometry(0.052, 6, 4).translate(0, 2.54, 0),
    ];
    const cols = [0x5c4128, 0xd9ae55, 0xd9ae55];
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
    let base = 0;
    parts.forEach((p, i) => {
      const c = new THREE.Color(cols[i]);
      pos.push(...(p.attributes.position.array as Float32Array));
      nor.push(...(p.attributes.normal.array as Float32Array));
      for (let v = 0; v < p.attributes.position.count; v++) col.push(c.r, c.g, c.b);
      for (const v of p.index!.array) idx.push(v + base);
      base += p.attributes.position.count;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  })();
  const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }), 4);
  const flagTex = canvas(128, 96, (g) => {
    g.fillStyle = '#d8d4cc'; g.fillRect(0, 0, 128, 96);
    g.fillStyle = '#f7ecd0'; g.fillRect(0, 38, 128, 20);
    for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? 'rgba(60,40,20,0.09)' : 'rgba(255,250,235,0.1)'; g.fillRect((i * 37.7) % 128, (i * 61.3) % 96, 2 + (i % 5), 1.5); }
    g.strokeStyle = 'rgba(70,50,25,0.55)'; g.lineWidth = 5; g.strokeRect(2, 2, 124, 92);
  });
  const time = { value: 0 };
  const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.9, emissive: 0x2a2015, emissiveIntensity: 0.6 });
  flagMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float ph = position.x * 8.0 - uTime * 6.0 + instanceMatrix[3].x;
        objectNormal = normalize(vec3(-cos(ph) * 0.7 * position.x, 0.0, 1.0));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.z += sin(position.x * 8.0 - uTime * 6.0 + instanceMatrix[3].x) * 0.11 * position.x;
        transformed.y -= position.x * position.x * 0.12;`);
  };
  const flags = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.78, 0.52, 9, 3).translate(0.42, 2.18, 0), flagMat, 4);
  for (const m of [poles, flags]) { m.frustumCulled = false; m.count = 0; m.castShadow = true; scene.add(m); }
  flags.setColorAt(0, new THREE.Color(1, 1, 1));

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  let np = 0, ns = 0;
  return {
    worn, brass,
    begin() { np = 0; ns = 0; },
    patch(x: number, y: number, z: number, heading: number, w: number, l: number) {
      if (np >= MAX_MARKS) return;
      M.compose(V.set(x, y + 0.03, z), Q.setFromAxisAngle(UP, heading), S.set(w, 1, l));
      patches.setMatrixAt(np++, M);
    },
    standard(x: number, z: number, colour: number, lean: number) {
      M.compose(V.set(x, groundY(x, z), z), Q.setFromAxisAngle(UP, -0.12), S.set(1, 1 - lean, 1));
      poles.setMatrixAt(ns, M); flags.setMatrixAt(ns, M); flags.setColorAt(ns++, C.setHex(colour));
    },
    end(dt: number) {
      time.value += dt;
      patches.count = np; patches.visible = np > 0; patches.instanceMatrix.needsUpdate = true;
      poles.count = flags.count = ns;
      poles.visible = flags.visible = ns > 0;
      poles.instanceMatrix.needsUpdate = flags.instanceMatrix.needsUpdate = true;
      flags.instanceColor!.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- the troops
export function createSoldiers(scene: THREE.Scene, groundY: (x: number, z: number) => number,
  /** where on a plot the flames stand; `lift` lowers them onto a low or burnt-out building */
  fireSite?: (plot: string) => { x: number; z: number; lift: number } | null): Soldiers {
  const root = new THREE.Group();
  root.name = 'soldiers';
  scene.add(root);
  const figures = createFigures(root);
  const fx = createBattleFx(scene, groundY, figures.flashes);
  const marks = createMarks(root, groundY);
  root.visible = false;

  const units = new Map<string, Unit>();
  const unitList: Unit[] = [];
  const down: Casualty[] = [];
  let battle: BattleState | null = null;
  let selected: string | null = null;
  let clock = 0, frame = 0, falls = 0, companies = 0;
  const wornUsed = [false, false, false, false];

  function reset() {
    units.clear(); unitList.length = 0; down.length = 0; companies = 0;
    fx.clear();
    for (let i = 0; i < 4; i++) { marks.worn.hide(i); wornUsed[i] = false; }
    marks.brass.mesh.visible = false;
    root.visible = false;
  }

  function unitFor(d: Company | Band, town: boolean): Unit {
    let u = units.get(d.id);
    if (!u) {
      u = {
        id: d.id, town, kind: town ? 'town' : (d as Band).kind, index: town ? companies++ : -1, x: d.x, z: d.z, y: groundY(d.x, d.z), face: town ? Math.PI : 0,
        figs: [], spawned: 0, data: d, anchor: new THREE.Vector3(), melee: 0, foe: '', aimAt: '', engaged: 0, goneFor: 0, radiusX: 2, radiusZ: 1.5, seen: 0,
      };
      units.set(d.id, u); unitList.push(u);
    }
    return u;
  }

  function makeFig(u: Unit): Fig {
    const i = u.spawned++;
    const s = hash(u.id) % 997;
    const r = (k: number) => noise(i + 1 + k * 31, s + k);
    const d = DRESS[u.kind];
    // step through the cloth lists so that neighbours never match
    const at = (list: number[], step: number, k: number) => list[(s + i * step + (r(k) < 0.25 ? 1 : 0)) % list.length];
    const pal: Palette = {
      coat: at(d.coat, 3, 1), legs: at(d.legs, 1, 2), hose: at(d.hose, 3, 3), skin: d.skin[Math.floor(r(4) * d.skin.length)],
      hat: at(d.hat, 1, 5), trim: at(d.trim, 1, 6), vest: at(d.vest, 2, 7), hair: d.hair[Math.floor(r(8) * d.hair.length)],
    };
    const cycle = CYCLE[u.kind];
    let variant = cycle[(s + i) % cycle.length];
    let hold: Fig['hold'] = 'musket';
    if (u.town && i === 0) { variant = 'townCaptain'; hold = 'sword'; pal.coat = 0x2f3f5c; pal.hat = 0x17130f; }
    else if (u.town && i === 1 && u.index === 0) { variant = 'townDrum'; hold = 'drum'; }
    const pose = new Float32Array(NPOSE);
    poseTarget(pose, { action: 'ready', kneel: false, phase: 0, t: 0, load: 1, recoil: 0, speed: 0, hold });
    return {
      x: u.x, z: u.z, heading: u.face, phase: r(9) * 6.28, rnd: r(10), speed: 0, ox: 0, oz: 0, rank: 0,
      variant, pal: paletteArray(pal), hold, scale: hold === 'drum' ? 0.94 : 0.95 + r(11) * 0.1, pose,
      fireIn: -1, recoil: 9, born: 0, flee: 0,
    };
  }

  /** loose ranks for companies, open skirmish clumps for bands; the captain out on the flank */
  function formation(u: Unit) {
    const n = u.figs.length;
    if (!n) return;
    const cap = u.town && u.figs[0].hold === 'sword';
    const drum = u.town && n > 1 && u.figs.some((f) => f.hold === 'drum');
    const men = n - (cap ? 1 : 0) - (drum ? 1 : 0);
    // three deep so that three companies abreast still leave a man readable on a phone
    const ranks = men > 6 ? 3 : men > 3 ? 2 : 1;
    const cols = Math.max(1, Math.ceil(men / (u.town ? ranks : men > 8 ? 3 : 2)));
    const dx = u.town ? 0.86 : 1.05, dz = u.town ? 1.12 : 1.35;
    const jit = u.town ? 0.18 : 0.7;
    const depth = Math.max(1, Math.ceil(men / cols));
    let k = 0;
    for (let i = 0; i < n; i++) {
      const f = u.figs[i];
      if (cap && f.hold === 'sword') { f.rank = 0; f.ox = -((cols - 1) / 2) * dx - 0.8; f.oz = -(depth - 1) * dz * 0.5 - 0.2; continue; }
      if (u.town && f.hold === 'drum') { f.rank = 2; f.ox = -((cols - 1) / 2) * dx - 0.6; f.oz = (depth - 1) * dz * 0.5 + 0.55; continue; }
      const rank = Math.floor(k / cols), col = k % cols;
      const inRank = Math.min(cols, men - rank * cols);
      k++;
      f.rank = rank;
      f.ox = (col - (inRank - 1) / 2) * dx + (rank % 2) * dx * 0.5 - dx * 0.25 + (f.rnd - 0.5) * jit;
      f.oz = (rank - (depth - 1) / 2) * dz + (frac(f.rnd * 7.3) - 0.5) * jit * (u.town ? 1.5 : 1);
    }
    u.radiusX = (cols * dx) / 2 + (u.town ? 0.7 : 0.6);
    u.radiusZ = (depth * dz) / 2 + 0.5;
  }

  function resize(u: Unit, men: number, initial: boolean) {
    const want = men <= 0 ? 0 : Math.ceil(men * PER_MAN);
    if (want === u.figs.length) return;
    while (u.figs.length > want) {
      // the rank and file fall before the captain and the drummer
      let i = Math.floor(Math.random() * u.figs.length);
      for (let k = 0; k < u.figs.length && u.figs[i].hold !== 'musket'; k++) i = (i + 1) % u.figs.length;
      const f = u.figs.splice(i, 1)[0];
      f.fireIn = -1; f.speed = 0;
      falls++;
      const help = u.melee <= 0 && falls % 3 === 0 && u.figs.length > 0;
      let helper: Fig | null = null;
      if (help) {
        helper = makeFig(u);
        if (helper.hold !== 'musket') { helper.hold = 'musket'; helper.variant = CYCLE[u.kind][0]; }
        const back = u.town ? 0 : Math.PI;
        helper.x = f.x - Math.cos(back) * 0.5; helper.z = f.z + (u.town ? 2.2 : -2.2);
        helper.heading = back + Math.PI; helper.born = 0;
      }
      down.push({ f, helper, t: 0, back: u.town ? 0 : Math.PI, forward: f.rnd < 0.35, stumble: f.rnd < 0.6, y: u.y });
      fx.wound(f.x, u.y + 0.9, f.z);
    }
    const added = u.figs.length;
    while (u.figs.length < want) u.figs.push(makeFig(u));
    formation(u);
    if (initial) for (let i = added; i < u.figs.length; i++) {
      const f = u.figs[i];
      const c = Math.cos(u.face), s = Math.sin(u.face);
      f.x = u.x + f.ox * c - f.oz * s;
      f.z = u.z - f.ox * s - f.oz * c;
      f.born = 1;
    }
  }

  function events(b: BattleState) {
    for (let i = 0; i < b.events.length; i++) {
      const e = b.events[i];
      if (e.t === 'fire') {
        const u = units.get(e.from), t = units.get(e.to);
        if (!u) continue;
        u.aimAt = e.to; u.engaged = 6;
        const n = u.figs.length;
        const shooters = Math.min(n, Math.max(1, Math.round(e.volley ? n : e.shots * PER_MAN)));
        const start = Math.floor(Math.random() * n);
        for (let k = 0; k < shooters; k++) {
          const f = u.figs[(start + k) % n];
          if (f.hold === 'musket') f.fireIn = e.volley ? 0.3 + Math.random() * 0.14 : 0.25 + Math.random() * 1.1;
          else if (e.volley) f.fireIn = 0.45;
        }
        if (t) {
          const misses = Math.min(7, Math.ceil(shooters * (e.volley ? 0.5 : 0.35)));
          const toward = t.town ? -1 : 1; // the side the shot comes from
          for (let k = 0; k < misses; k++) fx.dirt(t.x + (Math.random() - 0.5) * t.radiusX * 2.2, t.z + toward * (Math.random() * 1.8 - 0.3) * t.radiusZ);
          const d = t.data as Company;
          if (t.town && d.lane === 'wall' && d.post === 'forward') {
            const wz = POSTS.wall.forward.z - 1.7;
            for (let k = 0; k < Math.min(4, misses); k++) { const x = t.x + (Math.random() - 0.5) * 4; fx.splinters(x, groundY(x, wz) + 0.5 + Math.random() * 0.3, wz); }
          }
        }
      } else if (e.t === 'fall') {
        const u = units.get(e.unit);
        if (u) for (let k = 0; k < Math.min(e.count, 4); k++) {
          const f = u.figs[Math.floor(Math.random() * u.figs.length)];
          if (f) fx.wound(f.x, u.y + 0.9, f.z);
        }
      } else if (e.t === 'melee') {
        const a = units.get(e.a), c = units.get(e.b);
        if (a && c) {
          if (a.melee <= 0) fx.clash((a.x + c.x) / 2, (a.z + c.z) / 2);
          a.melee = c.melee = 3; a.foe = c.id; c.foe = a.id;
        }
      } else if (e.t === 'burn') burn(e.plot);
    }
  }
  function burn(id: string) {
    for (let i = 0; i < PLOTS.length; i++) if (PLOTS[i].id === id) {
      const at = fireSite?.(id);
      fx.ignite(id, at?.x ?? PLOTS[i].x, at?.z ?? PLOTS[i].z, at?.lift ?? 0);
    }
  }

  // ---------------------------------------------------------------- per figure
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S = new THREE.Vector3();
  const target = new Float32Array(NPOSE);
  const inp: PoseIn = { action: 'ready', kneel: false, phase: 0, t: 0, load: 1, recoil: 0, speed: 0, hold: 'musket' };

  /** blend the man's pose towards an action */
  function act(f: Fig, action: Action, kneel: boolean, load: number, dt: number) {
    inp.action = action; inp.kneel = kneel; inp.phase = f.phase; inp.t = clock + f.rnd * 17; inp.load = load;
    inp.speed = f.speed; inp.hold = f.hold;
    inp.recoil = f.recoil < 0.45 ? Math.min(1, f.recoil * 14) * (1 - f.recoil / 0.45) : 0;
    poseTarget(target, inp);
    const slow = 1 - Math.exp(-9 * dt), fast = 1 - Math.exp(-24 * dt), kn = 1 - Math.exp(-7 * dt);
    const snap = f.recoil < 0.45 || action === 'club';
    for (let i = 0; i < NPOSE; i++) {
      const k = i === P.kneel ? kn : i === P.rod ? 1 : snap || (i >= P.flx && i <= P.frz) || i === P.py ? fast : slow;
      f.pose[i] += (target[i] - f.pose[i]) * k;
    }
  }

  function place(f: Fig, y: number, tilt: number, roll: number, fade: number) {
    const s = SIZE * f.scale;
    M.compose(V.set(f.x, y, f.z), Q.setFromEuler(E.set(tilt, f.heading, roll)), S.set(s * GIRTH, s, s * GIRTH));
    figures.put(f.variant, M, f.pose, f.pal, fade);
  }

  function draw(f: Fig, y: number, fade: number) {
    place(f, y, 0, 0, fade);
    marks.patch(f.x + 0.12, y, f.z - 0.05, f.heading, 0.95 * fade, 0.8 * fade);
  }

  function step(u: Unit, dt: number) {
    const d = u.data!;
    const status = d.status;
    const home = u.town ? Math.PI : 0;
    const broken = status === 'broken';
    const retreat = broken || status === 'withdrawing' || status === 'gone';
    const running = retreat || status === 'charging' || status === 'assault';
    const k = 1 - Math.exp(-6 * dt);
    u.x += (d.x - u.x) * k; u.z += (d.z - u.z) * k;
    u.y = groundY(u.x, u.z);
    u.melee = Math.max(0, u.melee - dt);
    u.engaged = Math.max(0, u.engaged - dt);

    let face = home;
    const foe = units.get(u.melee > 0 ? u.foe : u.aimAt);
    if (foe && (u.melee > 0 || u.engaged > 0) && foe.figs.length) face = Math.atan2(foe.x - u.x, foe.z - u.z);
    if (retreat) face = home + Math.PI;
    u.face = turn(u.face, face, 1 - Math.exp(-4 * dt));
    const c = Math.cos(u.face), s = Math.sin(u.face);
    const rear = u.town && (d as Company).post === 'rear';
    const n = u.figs.length;

    for (let i = 0; i < n; i++) {
      const f = u.figs[i];
      f.born = Math.min(1, f.born + dt * 2.5);
      let ox = f.ox, oz = f.oz;
      if (retreat) {
        f.flee = Math.min(1, f.flee + dt * 0.6);
        ox *= 1 + f.flee * (broken ? 0.8 : 0.25);
        oz += f.flee * (f.rnd - 0.3) * (broken ? 4 : 1.6);
      } else f.flee = Math.max(0, f.flee - dt);
      let tx = u.x + ox * c - oz * s;
      let tz = u.z - ox * s - oz * c;
      let fighting = false;
      if (u.melee > 0 && foe) { // pair off along the line where the two bodies met
        const mx = (u.x + foe.x) / 2, mz = (u.z + foe.z) / 2;
        const side = (i - (n - 1) / 2) * 0.82 + (frac(f.rnd * 3.7) - 0.5) * 0.6;
        const depth = 0.36 + frac(f.rnd * 5.1) * 1.1 - (i % 3 === 0 ? 0.6 : 0) + Math.sin(clock * 3 + f.rnd * 40) * 0.2;
        tx = mx + side * c - depth * s; tz = mz - side * s - depth * c;
        fighting = true;
      }
      const dx = tx - f.x, dz = tz - f.z;
      const dist = Math.hypot(dx, dz);
      const max = (running || fighting ? 7 : 3) * (0.82 + f.rnd * 0.36);
      const move = Math.min(dist, Math.min(max, dist * 4.5) * dt);
      if (dist > 1e-4) { f.x += (dx / dist) * move; f.z += (dz / dist) * move; }
      const v = dt > 0 ? move / dt : f.speed;
      f.speed += (v - f.speed) * (1 - Math.exp(-10 * dt));
      const walking = f.speed > 0.45;
      const fast = f.speed > 2.8 || retreat;
      if (walking) f.phase += dt * (fast ? 7 + f.speed : 3.4 + f.speed * 2.6);
      const want = fighting && dist < 1.2 ? face + (f.rnd - 0.5) * 0.9 : walking ? Math.atan2(dx, dz) : face + (f.rnd - 0.5) * (u.town ? 0.1 : 0.35);
      f.heading = turn(f.heading, want, 1 - Math.exp(-8 * dt));

      f.recoil += dt;
      if (f.fireIn >= 0) {
        f.fireIn -= dt;
        if (f.fireIn < 0) { // the piece has been level for a moment: fire
          f.recoil = 0;
          if (f.hold === 'musket') {
            const hx = Math.sin(f.heading), hz = Math.cos(f.heading), sc = SIZE * f.scale;
            fx.muzzle(f.x + (hx * 0.93 - hz * 0.085) * sc, u.y + (1.14 - f.pose[P.kneel] * 0.29) * sc, f.z + (hz * 0.93 + hx * 0.085) * sc, hx, hz);
          }
        }
      }
      if (running && walking && Math.random() < dt * 0.9) fx.dust(f.x, f.z);
      if (fighting && Math.random() < dt * 1.6) fx.dust(f.x, f.z);

      const load = clamp01(d.loaded + (f.rnd - 0.5) * 0.3);
      const loaded = d.loaded >= 0.99;
      let action: Action, kneel = false;
      if (broken && !walking) { action = 'bowed'; kneel = true; }
      else if (retreat) action = 'flee';
      else if (fighting && dist < 1.4) action = 'club';
      else if (status === 'charging' || (fighting && walking)) action = fast ? 'run' : 'club';
      else if (f.fireIn >= 0 || f.recoil < 0.8) { action = 'aim'; kneel = u.town ? f.rank === 0 : status === 'cover' && f.rnd < 0.7; }
      else if (walking) action = status === 'assault' || fast ? 'run' : 'march';
      else if (u.town) {
        const h = (d as Company).holding;
        action = loaded ? (h ? 'aim' : u.engaged > 0 || f.rnd > 0.3 ? 'ready' : 'stand') : 'load';
        kneel = (h && f.rank === 0) || (rear && f.rank === 0) || (!loaded && f.rank === 0 && f.rnd < 0.4);
      } else {
        const inCover = status === 'cover';
        action = loaded ? (inCover && f.rnd < 0.45 ? 'aim' : f.rnd > 0.8 ? 'stand' : 'ready') : 'load';
        kneel = inCover && frac(f.rnd * 9.1) < 0.65;
      }
      act(f, action, kneel, load, dt);
    }
  }

  /** the fallen and those who carry them off; returns false when done with */
  function casualty(c: Casualty, dt: number): boolean {
    const f = c.f;
    c.t += dt;
    const y = groundY(f.x, f.z);
    if (c.helper) {
      const h = c.helper;
      h.born = Math.min(1, h.born + dt * 2);
      const rx = -Math.cos(c.back), rz = Math.sin(c.back); // the hurt man's right hand side
      const fade = 1 - clamp01((c.t - 7.2) / 0.5);
      if (c.t < 1.3) { // he sinks to a knee while his friend comes up
        f.speed = 0;
        act(f, 'bowed', true, 0, dt);
        const tx = f.x + rx * 0.5, tz = f.z + rz * 0.5;
        const dx = tx - h.x, dz = tz - h.z, dist = Math.hypot(dx, dz), m = Math.min(dist, 2.6 * dt);
        if (dist > 1e-3) { h.x += (dx / dist) * m; h.z += (dz / dist) * m; h.heading = turn(h.heading, dist > 0.3 ? Math.atan2(dx, dz) : c.back, 1 - Math.exp(-8 * dt)); }
        h.speed = dist > 0.05 ? 2 : 0; h.phase += dt * 9;
        act(h, h.speed ? 'march' : 'ready', false, 1, dt);
      } else {
        const v = 0.85;
        f.speed = h.speed = v;
        f.phase += dt * 4.6; h.phase = f.phase;
        f.heading = turn(f.heading, c.back, 1 - Math.exp(-5 * dt)); h.heading = f.heading;
        f.x += Math.sin(c.back) * v * dt; f.z += Math.cos(c.back) * v * dt;
        h.x += (f.x + rx * 0.45 - h.x) * Math.min(1, dt * 7); h.z += (f.z + rz * 0.45 - h.z) * Math.min(1, dt * 7);
        act(f, 'carried', false, 0, dt);
        act(h, 'helper', false, 0, dt);
        f.pose[P.dx] = f.pose[P.dy] = f.pose[P.dz] = 0; h.pose[P.dx] = h.pose[P.dy] = h.pose[P.dz] = 0;
      }
      draw(f, y, fade);
      draw(h, groundY(h.x, h.z), fade * h.born);
      return c.t < 7.7;
    }
    // falls: the knees give, then over he goes
    const buckle = c.stumble ? 0.45 : 0.12;
    let tilt = 0;
    if (c.t < buckle) {
      act(f, 'down', false, 0, dt);
      f.pose[P.py] = 0.7 - 0.3 * (c.t / buckle); f.pose[P.tp] = c.forward ? 0.5 : -0.35;
      f.pose[P.flz] = 0.16; f.pose[P.frz] = -0.2;
    } else {
      act(f, 'down', false, 0, dt);
      const fall = clamp01((c.t - buckle) / 0.5);
      tilt = (Math.PI / 2) * fall * fall * (c.forward ? 1 : -1);
      if (fall >= 1 && c.t - buckle < 0.56) fx.dust(f.x, f.z);
    }
    const sink = clamp01((c.t - LIE) / SINK);
    place(f, y + Math.abs(tilt) / (Math.PI / 2) * 0.13 - sink * 0.2, tilt, (f.rnd - 0.5) * 0.3 * Math.abs(tilt), 1 - sink);
    const lie = Math.abs(tilt) / (Math.PI / 2), off = (c.forward ? 0.7 : -0.7) * lie;
    marks.patch(f.x + Math.sin(f.heading) * off, y, f.z + Math.cos(f.heading) * off, f.heading, 1.0 * (1 - sink), (0.85 + lie * 0.9) * (1 - sink));
    return c.t < LIE + SINK;
  }

  const hitBox = new THREE.Box3(), hit = new THREE.Vector3();

  return {
    sync(b, dt) {
      if (b !== battle) { reset(); battle = b; }
      if (!b) return;
      root.visible = true;
      clock += dt; frame++;
      for (let pass = 0; pass < 2; pass++) {
        const arr: (Company | Band)[] = pass === 0 ? b.companies : b.bands;
        for (let i = 0; i < arr.length; i++) {
          const d = arr[i];
          if (pass === 1 && d.status === 'waiting') continue;
          const fresh = !units.has(d.id);
          const u = unitFor(d, pass === 0);
          u.data = d; u.seen = frame;
          if (d.status === 'gone') { u.goneFor += dt; if (fresh) u.goneFor = 9; }
          if (u.goneFor < 3) resize(u, d.men, fresh);
        }
      }
      events(b);
      for (let i = 0; i < b.burned.length; i++) burn(b.burned[i]);

      figures.begin();
      marks.begin();
      let ringed = false;
      for (let i = 0; i < unitList.length; i++) {
        const u = unitList[i];
        const live = u.seen === frame && u.goneFor < 3;
        if (live) {
          step(u, dt);
          const fade = Math.max(0, 1 - Math.max(0, u.goneFor - 1.5) / 1.5);
          for (let j = 0; j < u.figs.length; j++) draw(u.figs[j], u.y, u.figs[j].born * fade);
        }
        if (!u.town || u.index > 3) continue;
        const status = u.data!.status;
        const show = live && u.figs.length > 0 && status !== 'gone';
        if (!show) { if (wornUsed[u.index]) { marks.worn.hide(u.index); wornUsed[u.index] = false; } continue; }
        const angle = u.face - Math.PI, c = Math.cos(angle), s = Math.sin(angle);
        const weak = status === 'broken' ? 0.7 : 1;
        marks.worn.set(u.index, u.x, u.z, (u.radiusX + 0.35) * weak, (u.radiusZ + 0.35) * weak, angle, 0.035);
        wornUsed[u.index] = true;
        const ox = u.radiusX - 0.35, oz = u.radiusZ * 0.55;
        marks.standard(u.x + ox * c + oz * s, u.z - ox * s + oz * c, FLAGS[u.index], status === 'broken' ? 0.3 : 0);
        if (u.id === selected) {
          marks.brass.set(0, u.x, u.z, u.radiusX + 0.45, u.radiusZ + 0.55, angle, 0.07);
          ringed = true;
        }
      }
      marks.brass.mesh.visible = ringed;
      for (let i = down.length - 1; i >= 0; i--) {
        if (!casualty(down[i], dt)) { down[i] = down[down.length - 1]; down.pop(); }
      }
      figures.end();
      marks.end(dt);
      fx.update(dt);
    },

    select(id) { selected = id; },

    extents(out) {
      out.length = 0;
      for (let i = 0; i < unitList.length; i++) {
        const u = unitList[i], st = u.data?.status;
        if (!u.figs.length || st === 'gone' || st === 'broken' || st === 'withdrawing' || st === 'waiting') continue;
        out.push(u.x - u.radiusX - 0.25, u.z, u.x + u.radiusX + 0.25, u.z);
      }
    },

    anchor(id) {
      const u = units.get(id);
      if (!u || !u.figs.length || u.data?.status === 'gone') return null;
      return u.anchor.set(u.x, u.y + 3.1, u.z); // reused per unit: copy it to keep it
    },

    pick(ray) {
      let best: string | null = null, bestD = Infinity;
      for (let i = 0; i < unitList.length; i++) {
        const u = unitList[i];
        if (!u.town || !u.figs.length) continue;
        const rx = Math.max(u.radiusX + 0.8, 3), rz = Math.max(u.radiusZ + 1.2, 2.6);
        hitBox.min.set(u.x - rx, u.y - 0.5, u.z - rz);
        hitBox.max.set(u.x + rx, u.y + 3, u.z + rz);
        if (!ray.ray.intersectBox(hitBox, hit)) continue;
        const dist = ray.ray.distanceSqToPoint(hit.set(u.x, u.y + 1, u.z));
        if (dist < bestD) { bestD = dist; best = u.id; }
      }
      return best;
    },
  };
}
