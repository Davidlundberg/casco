// Everything that moves: townsfolk and their blob shadows, the sloop, gulls, chimney smoke,
// the colours on their pole and the selection ring.
import * as THREE from 'three';
import { Builder, tube } from './geo';
import { TILES } from './models';
import { personGeometry, type PersonSpec } from './people';
import { SURF } from './mat';
import { rng } from './noise';
import { shore } from './land';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();

function softDisc(inner: string) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, inner); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

export function makeFolk(y: (x: number, z: number) => number) {
  const looks: Partial<PersonSpec>[] = [
    { coat: 0x6d4a2a, legs: 0x4a3b2c, hat: 'felt' },
    { coat: 0x34506c, legs: 0x333333, hat: 'tricorn', tool: 'sack', lean: 0.18, left: [-0.13, 0.36, 0.02], right: [0.13, 0.36, 0.02] },
    { coat: 0x7f3b30, legs: 0x333333, skirt: 0x3b4a5c, apron: 0xd9d0ba, hat: 'mobcap', tool: 'basket', left: [-0.12, 0.08, 0.2], right: [0.12, 0.08, 0.2] },
    { coat: 0x55603a, legs: 0x333333, skirt: 0x6e3f34, apron: 0xcfc2a4, hat: 'mobcap' },
  ];
  const MAX = 4;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.6, side: THREE.DoubleSide });
  const meshes = looks.map((l) => {
    const g = personGeometry({ x: 0, y: 0, z: 0, ry: 0, coat: 0x6d4a2a, legs: 0x4a3b2c, hat: 'felt', left: [-0.04, -0.05, 0.05], right: [0.04, -0.05, 0.05], ...l });
    const m = new THREE.InstancedMesh(g, mat, MAX);
    m.frustumCulled = false;
    return m;
  });
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.85, 0.85).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softDisc('rgba(15,10,20,0.6)'), transparent: true, depthWrite: false }), MAX * 4);
  blobs.frustumCulled = false; blobs.renderOrder = 2;
  const group = new THREE.Group();
  group.add(...meshes, blobs);
  const r = rng(12);
  let stops: [number, number][] = [];
  interface Walker { x: number; z: number; to: number; wait: number; speed: number; ry: number; phase: number }
  let walkers: Walker[] = [];
  return {
    group,
    set(doors: [number, number][]) {
      stops = doors.length >= 2 ? doors : [[-2, 0], [-2, 22]];
      // never more walkers than half the places they can stand, so they do not bunch
      const n = Math.min(MAX * 4, 2 + Math.floor(doors.length / 3), Math.floor(stops.length / 2));
      while (walkers.length < n) {
        const s = stops[walkers.length % stops.length];
        walkers.push({ x: s[0] + r() - 0.5, z: s[1] + r() - 0.5, to: (walkers.length * 2 + 1) % stops.length, wait: r() * 3, speed: 0.75 + r() * 0.4, ry: r() * 6, phase: r() * 6 });
      }
      walkers.length = n;
      for (const w of walkers) w.to %= stops.length;
    },
    update(dt: number) {
      const used = [0, 0, 0, 0];
      walkers.forEach((w, i) => {
        let moving = 0;
        if (w.wait > 0) w.wait -= dt;
        else {
          const [tx, tz] = stops[w.to], dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz);
          if (d < 0.15) {
            w.wait = 1 + r() * 4;
            let to = (w.to + 1 + ((r() * (stops.length - 1)) | 0)) % stops.length;
            for (let k = 0; k < stops.length && walkers.some((o) => o !== w && o.to === to); k++) to = (to + 1) % stops.length;
            w.to = to;
          }
          else { w.x += (dx / d) * w.speed * dt; w.z += (dz / d) * w.speed * dt; w.ry = Math.atan2(dx, dz); w.phase += dt * 8; moving = 1; }
        }
        const k = i % 4, gy = y(w.x, w.z);
        E.set(moving * 0.08, w.ry, Math.sin(w.phase) * 0.07 * moving, 'YXZ');
        meshes[k].setMatrixAt(used[k]++, M.compose(P.set(w.x, gy + Math.abs(Math.sin(w.phase)) * 0.06 * moving, w.z), Q.setFromEuler(E), S.setScalar(1.22)));
        blobs.setMatrixAt(i, M.compose(P.set(w.x, gy + 0.03, w.z), Q.identity(), S.setScalar(1)));
      });
      meshes.forEach((m, k) => { m.count = used[k]; m.instanceMatrix.needsUpdate = true; });
      blobs.count = walkers.length; blobs.instanceMatrix.needsUpdate = true;
    },
  };
}

export function makeSloop(mat: THREE.Material) {
  const b = new Builder(TILES);
  b.add('planks', tube([V(-2.3, 0.55, 0), V(-1.6, 0.22, 0), V(-0.3, 0.12, 0), V(1.0, 0.2, 0), V(2.2, 0.5, 0), V(2.6, 0.72, 0)], [0.22, 0.6, 0.72, 0.62, 0.3, 0.03], 14, 1.6), { color: [0.55, 0.4, 0.3] });
  b.box('planks', 3.5, 0.08, 1.0, { x: -0.1, y: 0.66, color: [0.9, 0.75, 0.55], turn: false });
  for (const z of [-0.6, 0.6]) b.box('planks', 3.3, 0.1, 0.09, { x: -0.1, y: 0.75, z, color: [0.3, 0.22, 0.18] });
  b.box('planks', 0.9, 0.35, 0.8, { x: -1.5, y: 0.85, color: [0.7, 0.55, 0.42] });
  b.beam('planks', V(0.35, 0.5, 0), V(0.35, 5.1, 0), 0.085, 0.045, 8, [0.6, 0.48, 0.34]);
  b.beam('planks', V(0.35, 1.45, 0), V(-2.3, 1.55, 0), 0.05, 0.035, 6, [0.6, 0.48, 0.34]);
  b.beam('planks', V(2.3, 0.6, 0), V(3.5, 1.15, 0), 0.05, 0.025, 6, [0.6, 0.48, 0.34]);
  const sail = (pts: THREE.Vector3[], belly: number) => {
    const N = 8, pos: number[] = [], idx: number[] = [];
    const [a, bb, c, d] = pts;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = i / N, v = j / N;
      const p = a.clone().lerp(bb, u).lerp(d.clone().lerp(c, u), v);
      p.z += Math.sin(Math.PI * u) * Math.sin(Math.PI * v * 0.85 + 0.2) * belly;
      pos.push(p.x, p.y, p.z);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; idx.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    b.add('cloth', g, { color: 0xd8cbaa });
  };
  sail([V(0.3, 1.6, 0), V(-2.2, 1.65, 0), V(-1.5, 4.0, 0), V(0.3, 4.7, 0)], 0.4);
  sail([V(0.45, 1.0, 0), V(3.3, 1.15, 0), V(0.5, 4.3, 0), V(0.45, 4.3, 0)], 0.3);
  b.add('cloth', new THREE.PlaneGeometry(0.6, 0.14), { x: 0.68, y: 5.02, color: 0x9c2a1c });
  const mesh = new THREE.Mesh(b.bakeOne(SURF)!, mat);
  mesh.castShadow = false;
  let t = 0, bx = 0, bz = 0;
  return {
    mesh,
    moor(x: number) { bx = x; bz = Math.max(shore(x), 32) + 5.5; },
    update(dt: number) {
      t += dt;
      mesh.position.set(bx + Math.sin(t * 0.13) * 0.5, -0.32 + Math.sin(t * 0.9) * 0.05, bz);
      mesh.rotation.set(Math.sin(t * 0.7) * 0.025, 0.12 + Math.sin(t * 0.11) * 0.08, Math.sin(t * 0.55) * 0.015);
    },
  };
}

export function makeGulls() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, -0.5, 0.14, -0.06, 0, 0.02, -0.1, 0, 0, 0.12, 0, 0.02, -0.1, 0.5, 0.14, -0.06], 3));
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xe4ded0, side: THREE.DoubleSide }), 7);
  mesh.frustumCulled = false;
  const r = rng(5);
  const birds = Array.from({ length: 7 }, () => ({ cx: -16 + r() * 24, cz: 38 + r() * 10, rad: 2 + r() * 5, h: 2.5 + r() * 2.5, sp: 0.2 + r() * 0.25, ph: r() * 6 }));
  let t = 0;
  return {
    mesh,
    update(dt: number) {
      t += dt;
      birds.forEach((b, i) => {
        const a = t * b.sp + b.ph;
        E.set(0, -a, -0.25);
        mesh.setMatrixAt(i, M.compose(P.set(b.cx + Math.cos(a) * b.rad, b.h + Math.sin(t * 1.3 + i) * 0.2, b.cz + Math.sin(a) * b.rad * 0.6), Q.setFromEuler(E), S.set(0.45, 0.45 + Math.sin(t * 6 + i * 2) * 0.5, 0.45)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export function makeSmoke(max: number, color: number, opacity: number, size: number, rise: number) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d')!;
  const r = rng(77);
  for (let i = 0; i < 20; i++) {
    const x = 32 + (r() - 0.5) * 24, y = 32 + (r() - 0.5) * 24, s = 9 + r() * 11;
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, 'rgba(255,255,255,0.17)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
  }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, opacity }), max);
  mesh.renderOrder = 3; mesh.frustumCulled = false; mesh.count = 0;
  const N = 7;
  let sources: THREE.Vector3[] = [], t = 0;
  return {
    mesh,
    set(s: THREE.Vector3[]) { sources = s.slice(0, Math.floor(max / N)); },
    update(dt: number, q: THREE.Quaternion) {
      t += dt;
      let i = 0;
      for (let s = 0; s < sources.length; s++) for (let k = 0; k < N; k++, i++) {
        const f = ((k + t * 0.6 + s * 0.37) % N) / N, o = sources[s];
        const sc = (size + f * size * 4) * (f > 0.82 ? (1 - f) / 0.18 : 1);
        mesh.setMatrixAt(i, M.compose(P.set(o.x + f * f * rise * 0.8 + Math.sin(f * 9 + i) * 0.08, o.y + f * rise, o.z - f * 0.5), q, S.setScalar(sc)));
      }
      mesh.count = i;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** the Red Ensign of 1754: red field, Union in the canton (white saltire on blue, red cross edged white) */
export function makeFlag() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#b01c22'; g.fillRect(0, 0, 256, 160);
  const w = 128, h = 80;
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  g.fillStyle = '#1d2c68'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#f2eee2'; g.lineWidth = 15;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
  g.fillStyle = '#f2eee2'; g.fillRect(w / 2 - 14, 0, 28, h); g.fillRect(0, h / 2 - 14, w, 28);
  g.fillStyle = '#c3202a'; g.fillRect(w / 2 - 8, 0, 16, h); g.fillRect(0, h / 2 - 8, w, 16);
  g.restore();
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  const NX = 16, NY = 6, W = 2.0, H = 1.25;
  const geo = new THREE.PlaneGeometry(W, H, NX, NY).translate(W / 2, -H / 2, 0);
  const base = (geo.attributes.position.array as Float32Array).slice();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8, emissive: 0x333333, emissiveMap: map }));
  mesh.frustumCulled = false;
  let t = 0;
  return {
    mesh,
    update(dt: number) {
      t += dt;
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3], f = x / W;
        p.setXYZ(i, x * (1 - 0.02 * f), base[i * 3 + 1] - f * f * 0.16 + Math.sin(x * 3 - t * 4.2) * 0.04 * f, Math.sin(x * 3.4 - t * 5 + base[i * 3 + 1]) * 0.15 * f);
      }
      p.needsUpdate = true;
      geo.computeVertexNormals();
    },
  };
}

export function makeRing() {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.945, 1, 56).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffd873, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  ring.add(new THREE.Mesh(new THREE.CircleGeometry(0.9, 56).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffd873, transparent: true, opacity: 0.1, depthWrite: false, fog: false, toneMapped: false })));
  ring.visible = false;
  ring.renderOrder = 10;
  return ring;
}
