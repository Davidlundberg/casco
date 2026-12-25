// Dev page for the troops: a meadow and a scripted fight, no sim.
// ?t=seconds jumps ahead &freeze stops there &cx &cz &zoom frame it &kinds lines up every kind
// &sel=id rings a company &bare hides the scenery (for counting) &nohud
import * as THREE from 'three';
import { COVER, PLOTS, POSTS, ROAD } from '../layout';
import type { Band, BandKind, BattleState, Company, Lane } from '../types';
import { lightScene, makeRenderer } from './light';
import { createSoldiers } from './soldiers';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => Number(q.get(k) ?? d);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const hud = document.getElementById('hud')!;
if (q.has('nohud')) hud.hidden = true;
const renderer = makeRenderer(canvas, true);
const scene = new THREE.Scene();

// ---------------------------------------------------------------- meadow
let seed = 41;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const height = (x: number, z: number) => Math.sin(x * 0.21 + 1) * 0.16 + Math.sin(z * 0.17) * 0.2 + Math.sin((x + z) * 0.53) * 0.05;
const roadX = (z: number) => {
  for (let i = 1; i < ROAD.length; i++) if (z <= ROAD[i][1]) return ROAD[i - 1][0] + ((z - ROAD[i - 1][1]) / (ROAD[i][1] - ROAD[i - 1][1])) * (ROAD[i][0] - ROAD[i - 1][0]);
  return ROAD[ROAD.length - 1][0];
};

function meadowTexture() {
  const W = 1024, H = 1536, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const X = (x: number) => ((x + 32) / 64) * W, Z = (z: number) => ((z + 68) / 96) * H;
  g.fillStyle = '#5f6e2c'; g.fillRect(0, 0, W, H);
  const dab = (x: number, y: number, r: number, col: string, a: number) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const greens = ['126,138,52', '74,92,32', '150,140,62', '92,116,44', '118,100,50', '56,74,28'];
  for (let i = 0; i < 2600; i++) dab(rand() * W, rand() * H, 8 + rand() ** 3 * 70, greens[i % greens.length], 0.3 + rand() * 0.25);
  for (let z = -68; z < 28; z += 0.3) { // the trodden road
    const x = roadX(z);
    for (let k = 0; k < 4; k++) dab(X(x + (rand() - 0.5) * 2.1), Z(z + rand() * 0.3), 7 + rand() * 13, rand() < 0.5 ? '148,116,74' : '122,94,60', 0.45);
    for (const s of [-0.6, 0.6]) dab(X(x + s + (rand() - 0.5) * 0.15), Z(z), 5, '74,54,34', 0.55);
  }
  for (let i = 0; i < 70; i++) { const x = rand() * W, y = rand() * H; for (let k = 0; k < 10; k++) dab(x + (rand() - 0.5) * 50, y + (rand() - 0.5) * 34, 6 + rand() * 14, '132,104,62', 0.22); }
  for (let i = 0; i < 26000; i++) { // blade flecks and litter
    const x = rand() * W, y = rand() * H;
    g.strokeStyle = ['rgba(170,168,80,0.28)', 'rgba(46,62,20,0.42)', 'rgba(120,138,52,0.35)', 'rgba(140,112,68,0.25)'][i % 4];
    g.lineWidth = 1 + rand();
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rand() - 0.5) * 6, y - 2 - rand() * 6); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const scenery = new THREE.Group();
function buildScenery() {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.5, ...o });
  const gg = new THREE.PlaneGeometry(64, 96, 128, 192).rotateX(-Math.PI / 2).translate(0, 0, -20);
  const p = gg.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  gg.computeVertexNormals();
  const ground = new THREE.Mesh(gg, std({ map: meadowTexture() }));
  ground.receiveShadow = true;
  scene.add(ground);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  const scatter = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, place: (i: number) => [number, number, number, number, number, number, number] | null, shadow: boolean) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const at = place(i);
      if (!at) continue;
      const [x, y, z, ry, sx, sy, col] = at;
      M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), S.set(sx, sy, sx));
      m.setMatrixAt(k, M); m.setColorAt(k++, C.setHex(col));
    }
    m.count = k; m.castShadow = shadow; m.receiveShadow = true;
    scenery.add(m);
    return m;
  };

  // grass tufts: five bent blades
  const blades: number[] = [], bn: number[] = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3, r = 0.07, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.16 + (i % 3) * 0.05;
    blades.push(x - 0.022, 0, z, x + 0.022, 0, z, x * 2.4, h, z * 2.4);
    for (let k = 0; k < 3; k++) bn.push(0, 1, 0);
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
  tuft.setAttribute('normal', new THREE.Float32BufferAttribute(bn, 3));
  const tones = [0x93a440, 0x829838, 0xaaa04c, 0x728a30];
  scatter(tuft, std({ side: THREE.DoubleSide, emissive: 0x222c0a }), 7000, (i) => {
    const x = (rand() - 0.5) * 42, z = -50 + rand() * 54;
    return Math.abs(x - roadX(z)) < 1.2 ? null : [x, height(x, z), z, rand() * 6, 0.6 + rand() * 0.6, 0.6 + rand() * 0.7, tones[i % 4]];
  }, false);
  scatter(new THREE.OctahedronGeometry(0.035), std({}), 450, (i) => {
    const x = (rand() - 0.5) * 36, z = -48 + rand() * 50;
    return [x, height(x, z) + 0.12, z, 0, 1, 0.7, [0xf1e8c8, 0xe0b83c, 0xb8a0d0][i % 3]];
  }, false);

  // the rough field wall of piled stone and rails
  const wz = POSTS.wall.forward.z - 1.7;
  const stone = new THREE.DodecahedronGeometry(0.27, 0);
  const sp = stone.attributes.position;
  for (let i = 0; i < sp.count; i++) sp.setXYZ(i, sp.getX(i) * 1.25, sp.getY(i) * 0.8, sp.getZ(i));
  stone.computeVertexNormals();
  scatter(stone, std({ flatShading: true }), 90, (i) => {
    const x = -18.5 + (i % 45) * 0.23 + rand() * 0.1, top = i >= 45;
    return [x, height(x, wz) + (top ? 0.34 : 0.12), wz + (rand() - 0.5) * 0.25, rand() * 6, (top ? 0.7 : 1) * (0.8 + rand() * 0.4), 0.8 + rand() * 0.4, [0x8d877a, 0x77736a, 0x9c9480][i % 3]];
  }, true);
  scatter(new THREE.BoxGeometry(2.1, 0.07, 0.07), std({}), 10, (i) => {
    const x = -17.5 + (i % 5) * 2.05;
    return [x, height(x, wz) + 0.55 + (i >= 5 ? 0.22 : 0), wz, (rand() - 0.5) * 0.12, 1, 1, 0x7a5c3a];
  }, true);
  scatter(new THREE.CylinderGeometry(0.06, 0.08, 1, 6).translate(0, 0.5, 0), std({}), 6, (i) => {
    const x = -18.5 + i * 2.05;
    return [x, height(x, wz), wz, 0, 1, 0.95, 0x5e4630];
  }, true);

  // woods: trunks with clusters of leaf cards
  const leaf = document.createElement('canvas');
  leaf.width = leaf.height = 128;
  const g = leaf.getContext('2d')!;
  for (let i = 0; i < 420; i++) {
    const a = rand() * 6.283, d = Math.sqrt(rand()) * 54, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
    const l = 120 + (64 - y) * 1.1 + rand() * 60;
    g.fillStyle = `rgb(${l * 0.72},${l * 0.9},${l * 0.34})`;
    g.beginPath(); g.ellipse(x, y, 7, 3.4, rand() * 3, 0, 6.283); g.fill();
  }
  const leafTex = new THREE.CanvasTexture(leaf);
  leafTex.colorSpace = THREE.SRGBColorSpace;
  const trees: [number, number][] = [];
  for (let i = 0; i < 70; i++) {
    const side = i % 2 ? 1 : -1;
    trees.push(i < 50 ? [side * (17.5 + rand() * 7), -52 + rand() * 54] : [(rand() - 0.5) * 46, -58 - rand() * 6]);
  }
  for (let i = 0; i < 9; i++) trees.push([17.2 + rand() * 1.5 - (i % 3) * 1.4, -42 + i * 1.8]);
  scatter(new THREE.CylinderGeometry(0.14, 0.26, 3, 7).translate(0, 1.5, 0), std({}), trees.length, (i) => [trees[i][0], height(...trees[i]) - 0.1, trees[i][1], 0, 1, 0.9, 0x55402c], true);
  const card = new THREE.PlaneGeometry(1.7, 1.7);
  const cn = card.attributes.normal;
  for (let i = 0; i < cn.count; i++) cn.setXYZ(i, 0, 0.8, 0.6);
  scatter(card, std({ map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide }), trees.length * 14, (i) => {
    const [x, z] = trees[i % trees.length];
    const h = 2 + rand() * 2.4, r = 1.3 * (1 - (h - 2) / 3.4);
    return [x + (rand() - 0.5) * r * 2, h, z + (rand() - 0.5) * r * 2, (rand() - 0.5) * 1.2, 0.7 + rand() * 0.6, 0.7 + rand() * 0.6, [0x9ab84c, 0x6e9638, 0xc0b450, 0x58822e][i % 4]];
  }, true);

  // a log house for the raiders to set alight
  const g5 = PLOTS.find((o) => o.id === 'g5')!;
  const house = new THREE.Group();
  const wood = std({ color: 0x6d4a2e }), dark = std({ color: 0x35231a });
  for (let i = 0; i < 7; i++) {
    for (const [w, d, x, z] of [[3, 0.22, 0, 1.1], [3, 0.22, 0, -1.1], [0.22, 2.3, 1.45, 0], [0.22, 2.3, -1.45, 0]]) {
      const log = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), wood);
      log.position.set(x, 0.12 + i * 0.22, z);
      house.add(log);
    }
  }
  for (const s of [-1, 1]) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 1.7), std({ color: 0x7a5a3a }));
    roof.position.set(0, 2.03, s * 0.62); roof.rotation.x = s * 0.66;
    house.add(roof);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.1, 0.05), dark);
  door.position.set(-0.4, 0.58, 1.23);
  house.add(door);
  house.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  house.position.set(g5.x, height(g5.x, g5.z), g5.z);
  scenery.add(house);
  scene.add(scenery);
}
buildScenery();
if (q.has('bare')) scenery.visible = false;

// ---------------------------------------------------------------- camera
const kinds = q.has('kinds');
const target = new THREE.Vector3(num('cx', 0), 0.6, num('cz', kinds ? -24 : -26));
const across = (kinds ? 9.6 : 30) / num('zoom', 1);
const fov = 20, pitch = THREE.MathUtils.degToRad(num('pitch', kinds ? 34 : 45)), yaw = THREE.MathUtils.degToRad(num('yaw', 14));
const cam = new THREE.PerspectiveCamera(fov, 1, 1, 600);
let camDist = 80;
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  camDist = across / cam.aspect / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
  cam.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(camDist).add(target);
  cam.lookAt(target);
  cam.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
const area = new THREE.Box3(new THREE.Vector3(-20, -0.5, -46), new THREE.Vector3(20, 4, 4));
if (num('zoom', 1) > 1.6 || kinds) area.set(new THREE.Vector3(target.x - 9, -0.5, target.z - 12), new THREE.Vector3(target.x + 9, 4, target.z + 10));
lightScene(renderer, scene, area, camDist);

// ---------------------------------------------------------------- scripted battle
const company = (id: string, lane: Lane): Company => ({
  id, name: id, lane, post: 'forward', men: 19 * 1, maxMen: 19, resolve: 100, loaded: 1, holding: false, status: 'moving',
  x: POSTS[lane].forward.x, z: POSTS[lane].forward.z + 7,
});
const band = (id: string, kind: BandKind, lane: Lane, dx: number, step: number): Band & { goal: { x: number; z: number } } => ({
  id, kind, lane, men: 20, maxMen: 20, resolve: 100, loaded: 1, status: 'advancing',
  x: COVER[lane][step - 1].x + dx, z: COVER[lane][step - 1].z - 1, goal: { x: COVER[lane][step].x + dx, z: COVER[lane][step].z },
});
const wallC = company('c-wall', 'wall'), roadC = company('c-road', 'road'), woodsC = company('c-woods', 'woods');
const b1 = band('b-wab', 'wabanaki', 'wall', 1, 3), b2 = band('b-mar', 'marine', 'road', 0, 3), b3 = band('b-can', 'canadian', 'woods', -1, 3);
const b4 = band('b-can2', 'canadian', 'wall', -1, 1), b5 = band('b-wab2', 'wabanaki', 'road', 3, 1);
const bands = [b1, b2, b3, b4, b5];
const state: BattleState = {
  time: 0, seed: 1, rng: 1, companies: [wallC, roadC, woodsC], bands, raidWill: 100, burned: [], wave: 1, waves: 3, over: null, events: [],
  mods: { accuracy: 1, reload: 1, resolve: 1, melee: 1, rearCover: 1, stockade: 1, swivel: false, raidScale: 1 },
};

const fire = (from: Company | Band, to: Company | Band, volley: boolean) => {
  from.loaded = 0;
  state.events.push({ t: 'fire', side: from.id.startsWith('c') ? 'town' : 'raid', from: from.id, to: to.id, shots: volley ? from.men : 8, volley });
};
const fall = (u: Company | Band, n: number) => { u.men = Math.max(0, u.men - n); state.events.push({ t: 'fall', unit: u.id, count: n }); };
const cue: [number, () => void][] = [
  [8.0, () => { fire(b2, roadC, false); fire(b1, wallC, false); }],
  [9.2, () => { fall(roadC, 2); fire(b3, woodsC, false); }],
  [11.0, () => fire(roadC, b2, true)],
  [11.4, () => fall(b2, 6)],
  [11.9, () => fire(wallC, b1, true)],
  [12.3, () => fall(b1, 4)],
  [12.6, () => fire(woodsC, b3, true)],
  [13.0, () => fall(b3, 5)],
  [15.5, () => { fire(b1, wallC, false); fire(b4, wallC, false); fall(wallC, 2); }],
  [16.5, () => { fire(b3, woodsC, false); fall(woodsC, 4); fire(b2, roadC, false); }],
  [18.5, () => { fire(roadC, b2, true); fall(b2, 4); }],
  [19.2, () => { b2.status = 'withdrawing'; state.events.push({ t: 'break', unit: b2.id }); }],
  [20.0, () => { wallC.status = 'charging'; state.events.push({ t: 'charge', unit: wallC.id }); }],
  [21.6, () => state.events.push({ t: 'melee', a: wallC.id, b: b1.id })],
  [22.6, () => { fall(b1, 4); fall(wallC, 2); state.events.push({ t: 'melee', a: wallC.id, b: b1.id }); }],
  [24.2, () => { fall(b1, 4); fall(wallC, 2); state.events.push({ t: 'melee', a: wallC.id, b: b1.id }); }],
  [26.4, () => { b1.status = 'withdrawing'; state.events.push({ t: 'withdraw', unit: b1.id }); wallC.status = 'line'; fire(b3, woodsC, false); fall(woodsC, 6); }],
  [27.0, () => { woodsC.status = 'broken'; state.events.push({ t: 'break', unit: woodsC.id }); }],
  [28.0, () => { state.burned.push('g5'); state.events.push({ t: 'burn', plot: 'g5' }); }],
  [33.0, () => { b1.status = 'gone'; b2.status = 'gone'; }],
];
let next = 0;

const toward = (u: { x: number; z: number }, x: number, z: number, speed: number, dt: number) => {
  const dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return true;
  const m = Math.min(d, speed * dt);
  u.x += (dx / d) * m; u.z += (dz / d) * m;
  return false;
};
function tick(dt: number) {
  state.time += dt;
  if (kinds) return;
  for (const c of state.companies) {
    c.loaded = Math.min(1, c.loaded + dt / 5);
    if (c.status === 'moving' && toward(c, POSTS[c.lane].forward.x, POSTS[c.lane].forward.z, 1.6, dt)) c.status = 'line';
    if (c.status === 'charging') toward(c, b1.x, b1.z + 2.2, 4, dt);
    if (c.status === 'broken') toward(c, POSTS[c.lane].rear.x, POSTS[c.lane].rear.z + 3, 3, dt);
  }
  for (const b of bands) {
    b.loaded = Math.min(1, b.loaded + dt / 6);
    if (b.status === 'advancing' && toward(b, b.goal.x, b.goal.z, 1.2, dt)) b.status = 'cover';
    if (b.status === 'withdrawing') toward(b, b.x, b.z - 10, 2.8, dt);
  }
  while (next < cue.length && state.time >= cue[next][0]) cue[next++][1]();
}

if (kinds) { // one small group of each, close up
  const spots: [Company | Band, number, number][] = [[wallC, -2.2, -27], [b1, 2.3, -26.6], [b3, -2.2, -21], [b2, 2.3, -20.6]];
  state.companies = [wallC];
  state.bands = [b1, b3, b2];
  for (const [u, x, z] of spots) { u.x = x; u.z = z; u.men = u === wallC ? 19 : 12; u.status = u === wallC ? 'line' : 'cover'; }
}

const soldiers = createSoldiers(scene, q.has('bare') ? () => 0 : height);
soldiers.select(q.get('sel'));
const stepOnce = (dt: number) => { tick(dt); soldiers.sync(state, dt); state.events.length = 0; };
soldiers.sync(state, 0);
for (let i = 0; i < Math.round(num('t', 0) * 30); i++) stepOnce(1 / 30);
const freeze = q.has('freeze');

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let picked = '';
canvas.addEventListener('pointerdown', (e) => {
  ndc.set((e.offsetX / canvas.clientWidth) * 2 - 1, -(e.offsetY / canvas.clientHeight) * 2 + 1);
  ray.setFromCamera(ndc, cam);
  picked = soldiers.pick(ray) ?? '';
  soldiers.select(picked || null);
});

const w = window as unknown as { __ready: boolean; __stats: unknown; __pick: (id: string) => unknown };
w.__pick = (id) => {
  const a = soldiers.anchor(id);
  if (!a) return null;
  const v = a.clone().setY(1).project(cam);
  ray.setFromCamera(ndc.set(v.x, v.y), cam);
  return soldiers.pick(ray);
};
let last = performance.now();
function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!freeze) stepOnce(dt);
  renderer.info.reset();
  renderer.render(scene, cam);
  const r = renderer.info.render;
  hud.textContent = `t ${state.time.toFixed(1)}  calls ${r.calls}  tris ${r.triangles}${picked ? '  ' + picked : ''}`;
  w.__stats = { calls: r.calls, triangles: r.triangles };
  w.__ready = true;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
