/// <reference types="vite/client" />
// The village and battlefield in the painted style: a drop-in for src/world.
import * as THREE from 'three';
import { PLOTS, POSTS, ROAD, STOCKADE, COVER } from '../layout';
import type { BattleState, BuildingType, CreateWorld, Lane, Level, PlotState, Season, TownState, World } from '../types';
import { textureSteps, setAnisotropy, type Textures } from './textures';
import { grass, flowers, wind, type Tuft } from './foliage';
import { scatter, terrainMesh, type Blot, type Field, type Ground } from './terrain';
import { waterMesh, waterTime, sunPath } from './water';
import { lightScene, makeRenderer, SUN_DIR } from './light';
import { season, shrink, surfaceArrays, surfaceMaterial, foliageMaterial } from './mat';
import { bushGeometry, fernGeometry, cropGeometry, instanced, makeSpecies, treeAtlas, Woods, type Plant as TreePlant, type Species } from './trees';
import { BOUNDS, LANES, buildStockade, buildStumps, wallSample, distLine, farLand, fieldOf, groundPlan, plantWoods, ringAngle, ringPoint, shore } from './land';
import { build, buildEmpty, buildStretch, type Made } from './yards';
import { makeFlag, makeFolk, makeGulls, makeRing, makeSloop, makeSmoke } from './life';
import { Rig } from './camera';
import { EVENING, Year, makeSky, type Outputs } from './atmosphere';
import { makeImpostor } from './impostor';
import { createSoldiers, type Soldiers } from './soldiers';
import { rng, clamp } from './noise';

type Hit = { kind: 'plot' | 'company' | 'stockade' | 'lane'; id: string } | null;
interface PlotView { key: string; mesh: THREE.Mesh; crops: THREE.InstancedMesh[]; made: Made; type: BuildingType | null; damaged: boolean }

export interface WorldDebug {
  ready: boolean; loadMs: number; longestStepMs: number; textureMB: number; quality: number; frameMs: number;
  peakCalls: number; peakTriangles: number; steps: number[]; firstFrameMs: number;
  /** for tests: where a spot in the world is on screen */
  probe?: (x: number, y: number, z: number) => { x: number; y: number };
}

export const createWorld: CreateWorld = (canvas) => {
  const t0 = performance.now();
  const debug: WorldDebug = { ready: false, loadMs: 0, longestStepMs: 0, textureMB: 0, quality: 0, frameMs: 16, peakCalls: 0, peakTriangles: 0, steps: [], firstFrameMs: 0 };
  const shot = new URLSearchParams(location.search).has('shot');
  const renderer = makeRenderer(canvas, shot);
  renderer.shadowMap.autoUpdate = false;
  setAnisotropy(renderer.capabilities.getMaxAnisotropy());
  canvas.style.touchAction = 'none';

  const scene = new THREE.Scene();
  const rig = new Rig();
  const sun = lightScene(renderer, scene, new THREE.Box3(new THREE.Vector3(-20, -0.5, -20), new THREE.Vector3(20, 6, 34)), 70);
  sun.shadow.intensity = 0.82;
  sun.shadow.radius = 4;
  const hemi = scene.children.find((o): o is THREE.HemisphereLight => o instanceof THREE.HemisphereLight)!;
  const sky = makeSky();
  scene.add(sky.mesh);
  const year = new Year();
  year.set('spring', 0.2);
  const outputs: Outputs = {
    sun, hemi, fog: scene.fog as THREE.Fog, background: scene.background as THREE.Color, sky: sky.mat,
    far: new THREE.Color(), blades: new THREE.Color(1, 1, 1), winterness: 0, bare: 0,
  };
  const ring = makeRing();
  scene.add(ring);

  // things that exist once loading is done
  let tex: Textures, cfg: Ground, field: Field;
  let surfMat: THREE.MeshStandardMaterial, leaves: ReturnType<typeof foliageMaterial>;
  let species: Species[], cropShapes: Record<'corn' | 'low', THREE.BufferGeometry>;
  let ground: ReturnType<typeof terrainMesh>, woods: Woods;
  let farColor: THREE.Color;
  const grassMeshes: THREE.InstancedMesh[] = [], flowerMeshes: THREE.InstancedMesh[] = [], farMeshes: THREE.Object3D[] = [];
  let folk: ReturnType<typeof makeFolk>, sloop: ReturnType<typeof makeSloop>, gulls: ReturnType<typeof makeGulls>;
  let smoke: ReturnType<typeof makeSmoke>, dark: ReturnType<typeof makeSmoke>;
  const flag = makeFlag();
  flag.mesh.visible = false;
  let soldiers: Soldiers | null = null;

  const plots = new Map<string, PlotView>();
  const stockade = new THREE.Group();
  let stockadeKey = '';
  let town: TownState | null = null;
  let battle: BattleState | null = null, burnedSeen = 0, wasBattle: BattleState | null = null;
  let selected: string | null = null;
  const flanks: number[] = [];
  let tapCb: ((h: Hit) => void) | null = null;
  let shadowDirty = true, snowSeen = -1, bareSeen = -1, shadowView = '';
  const dirtyPlots = new Set<string>();
  let shadeStale = false;

  const h = (x: number, z: number) => (field ? field.height(x, z) : 0);

  // ------------------------------------------------------------ loading, a slice at a time
  function* load(): Generator<void> {
    const steps = textureSteps();
    let next = steps.next();
    while (!next.done) { yield; next = steps.next(); }
    tex = next.value;
    yield;
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    surfMat = surfaceMaterial(surfaceArrays(tex, aniso), tex.noise);
    yield;
    for (const s of [tex.meadow, tex.dirt, tex.soil, tex.sand]) { shrink(s.normalMap, 256); s.roughnessMap.dispose(); }
    const atlas = treeAtlas();
    leaves = foliageMaterial(atlas);
    yield;
    species = makeSpecies();
    const bush = (seed: number, hue: number) => { const g = bushGeometry(seed, hue); return { near: g, far: g, height: 1.1, radius: 0.8, pine: false }; };
    species.push(bush(71, 0), bush(72, 2));
    const fern = fernGeometry(83);
    species.push({ near: fern, far: fern, height: 0.6, radius: 0.6, pine: true });
    yield;
    // conifers far off are pictures of the near ones; broad crowns only beyond the painted ground
    const pictures = [0, 3, 4].map((k) => makeImpostor(renderer, species[k].near, atlas, species[k].pine));
    for (const [i, k] of [[1, 3], [2, 4]]) { species[k].far = pictures[i].geo; species[k].farMat = pictures[i].mat; }
    cropShapes = { corn: cropGeometry(true, 5), low: cropGeometry(false, 9) };
    yield;
    cfg = groundPlan();
    field = fieldOf(cfg, tex);
    const trees = plantWoods(species, field.height, cfg.contact);
    for (const p of PLOTS) cfg.contact.push({ x: p.x, z: p.z - 0.7, w: 4.4, d: 2.8, rot: p.rot, k: 0.65 });
    yield;
    for (const p of PLOTS) setYard(p.id, plots.get(p.id)?.type ?? null, false);
    yield;
    ground = terrainMesh(cfg, field, tex, { step: 0.73, res: 8, chunks: [4, 5], deferShade: true });
    scene.add(ground.group);
    yield;
    ground.shade();
    yield;
    const stream = waterMesh(cfg, field, tex, [], { x0: -420, x1: BOUNDS.x1, z0: BOUNDS.z0, z1: 420 });
    scene.add(stream);
    // the low sun's road on the water, seen from the title shot
    sunPath.uPathO.value.set(-2, 40);
    sunPath.uCalm.value = 1;
    sunPath.uPathD.value.set(EVENING.x, EVENING.z).normalize();
    yield;
    woods = new Woods(species, trees, leaves.material, leaves.depth, 34);
    scene.add(woods.group);
    yield;
    const far = farLand(field.height);
    farColor = far.color;
    scene.add(far.mesh);
    for (const [i, kind] of [0, 3, 4].entries()) {
      const mine = far.trees.filter((p) => p.kind === kind);
      if (!mine.length) continue;
      const m = instanced(pictures[i].geo, pictures[i].mat, leaves.depth, mine, false);
      m.receiveShadow = false;
      farMeshes.push(m);
      scene.add(m);
    }
    yield;
    yield* meadows();
    // cover on the road lane is stacked beside the road, but for the barricade at the last halt
    const roadX = (z: number) => {
      for (let i = 0; i < ROAD.length - 1; i++) { const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1]; if (z >= az && z <= bz) return ax + ((bx - ax) * (z - az)) / (bz - az || 1); }
      return 0;
    };
    const battleGround = (l: Lane, i: number) => buildStretch(
      [...COVER[l].map((c, k) => {
        if (l === 'road') return k === COVER.road.length - 1 ? { x: roadX(c.z), z: c.z, kind: 'brush' as const } : { x: roadX(c.z) + (k % 2 ? 2.9 : -2.9), z: c.z, kind: (k % 2 ? 'brush' : 'rocks') as 'brush' | 'rocks' };
        return { x: c.x + (l === 'wall' ? -1 : 1) * (k % 2 ? 1 : -0.4), z: c.z, kind: (l === 'woods' ? (k % 2 ? 'wind' : 'brush') : (k % 2 ? 'rocks' : 'brush')) as 'wind' | 'brush' | 'rocks' };
      }),
        ...(l === 'wall' ? [{ x: POSTS.wall.forward.x, z: POSTS.wall.forward.z - 1.5, kind: 'wall' as const }] : [])],
      field.height, 300 + i);
    for (const [i, l] of (['wall', 'road', 'woods'] as const).entries()) {
      const g = battleGround(l, i);
      if (g) scene.add(still(g));
      yield;
    }
    for (const g of buildStumps(field.height)) scene.add(still(g));
    scene.add(stockade);
    folk = makeFolk(field.height);
    sloop = makeSloop(surfMat);
    sloop.mesh.visible = false;
    gulls = makeGulls();
    smoke = makeSmoke(70, 0xcfc6bc, 0.4, 0.26, 2.3);
    dark = makeSmoke(70, 0x40362f, 0.6, 0.45, 4.2);
    scene.add(folk.group, sloop.mesh, gulls.mesh, smoke.mesh, dark.mesh, flag.mesh);
    yield;
    soldiers = createSoldiers(scene, field.height, (id) => {
      const p = PLOTS.find((q) => q.id === id)!, type = town?.plots.find((q) => q.id === id)?.building?.type ?? null;
      const open = !type || type === 'corn' || type === 'cattle' || type === 'muster' || type === 'flakes';
      // the ruins stand waist to head high, a little behind the middle of the plot
      return { x: p.x, z: p.z - 1.3, lift: open ? -1.6 : -0.8 };
    });
    yield;
  }

  const still = (g: THREE.BufferGeometry) => {
    const m = new THREE.Mesh(g, surfMat);
    m.castShadow = m.receiveShadow = true;
    const n = g.userData.shadowCount as number | undefined;
    if (n) {
      m.onBeforeShadow = () => g.setDrawRange(0, n);
      m.onAfterShadow = () => g.setDrawRange(0, Infinity);
    }
    return m;
  };

  function* meadows(): Generator<void> {
    const r = rng(808);
    const all: { tufts: Tuft[]; heads: Tuft[] } = { tufts: [], heads: [] };
    for (const [area, spacing] of [[{ x0: -23, x1: 22, z0: -12, z1: 31 }, 0.53], [{ x0: -21, x1: 21, z0: -52, z1: -12 }, 0.82]] as const) {
      const s = scatter(cfg, field, tex, area, spacing, true);
      all.tufts.push(...s.tufts); all.heads.push(...s.heads);
      yield;
    }
    // reeds along the water, small and grey-green
    for (let i = 0; i < 200; i++) {
      const k = 2 + ((r() * (cfg.stream.length - 3)) | 0), a = cfg.stream[k], b = cfg.stream[k + 1], t = r();
      const x = a[0] + (b[0] - a[0]) * t + (r() < 0.5 ? -1 : 1) * (0.85 + r() * 0.3), z = a[1] + (b[1] - a[1]) * t;
      if (z > shore(x) - 1) continue;
      all.tufts.push({ x, y: Math.max(field.height(x, z), -0.22), z, s: 0.95 + r() * 0.45, color: new THREE.Color(0x66763e) });
    }
    const bins = new Map<string, { tufts: Tuft[]; heads: Tuft[] }>();
    const bin = (t: Tuft) => {
      const k = `${Math.floor(t.x / 19)},${Math.floor(t.z / 19)}`;
      let v = bins.get(k); if (!v) bins.set(k, (v = { tufts: [], heads: [] }));
      return v;
    };
    for (const t of all.tufts) bin(t).tufts.push(t);
    for (const t of all.heads) bin(t).heads.push(t);
    for (const v of bins.values()) {
      for (let i = v.tufts.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [v.tufts[i], v.tufts[j]] = [v.tufts[j], v.tufts[i]]; }
      if (v.tufts.length) { const m = grass(v.tufts); m.computeBoundingSphere(); grassMeshes.push(m); scene.add(m); }
      if (v.heads.length) { const m = flowers(v.heads); m.computeBoundingSphere(); flowerMeshes.push(m); scene.add(m); }
    }
    yield;
  }

  const loader = load();
  const step = () => {
    const a = performance.now();
    const done = loader.next().done;
    const took = Math.round(performance.now() - a);
    debug.steps.push(took);
    debug.longestStepMs = Math.max(debug.longestStepMs, took);
    if (done) debug.ready = true;
  };
  const pump = () => { if (debug.ready) return; step(); if (!debug.ready) setTimeout(pump, 0); };
  setTimeout(pump, 0);
  /** for callers that cannot wait (thumbnails) */
  const finishLoading = () => { while (!debug.ready) step(); };

  // ------------------------------------------------------------ town
  /** worn earth and soil under what stands on a plot */
  function setYard(id: string, type: BuildingType | null, repaint = true) {
    const p = PLOTS.find((q) => q.id === id)!;
    cfg.yards = cfg.yards.filter((b) => (b as Blot & { id?: string }).id !== id);
    cfg.soil = cfg.soil.filter((b) => (b as Blot & { id?: string }).id !== id);
    const at = (dx: number, dz: number, w: number, d: number, k: number) => ({ id, x: p.x + dx * Math.cos(p.rot) + dz * Math.sin(p.rot), z: p.z - dx * Math.sin(p.rot) + dz * Math.cos(p.rot), w, d, rot: p.rot, k });
    if (type === 'corn') cfg.soil.push(at(-0.2, -0.3, 7.0, 5.4, 1));
    else if (type === null) {
      if (p.kind === 'field') cfg.soil.push(at(0, 0, 3.6, 2.6, 1));
      else cfg.yards.push(at(0, 0.2, 3.4, 2.4, 0.5));
    } else if (type === 'cattle') cfg.yards.push(at(0, 0.2, 5.4, 3.6, 0.55));
    else { cfg.yards.push(at(0, 1.5, 5.4, 2.8, 0.82), at(-0.3, -0.6, 4.8, 3.2, 0.7), at(0, 2.2, 1.9, 1.7, 1)); }
    if (repaint && ground) ground.repaint(p.x, p.z, 6.5);
  }

  const heading = (p: (typeof PLOTS)[number], type: BuildingType | null) => (type === 'sawmill' ? -0.22 : type === 'wharf' ? 0 : p.rot);

  function plotKey(s: PlotState, burned: boolean) {
    const b = s.building;
    if (!b) return 'empty';
    return `${b.type}:${b.level}:${b.progress >= 1 ? 5 : Math.floor(b.progress * 5)}:${b.damaged || burned ? 1 : 0}`;
  }

  function buildPlot(id: string, s: PlotState, key: string) {
    const p = PLOTS.find((q) => q.id === id)!;
    const old = plots.get(id);
    const parts = key.split(':');
    const made = key === 'empty' ? buildEmpty(p.kind, PLOTS.indexOf(p)) : build({ type: s.building!.type, level: s.building!.level, stage: Number(parts[2]), damaged: parts[3] === '1' });
    if (old) { scene.remove(old.mesh); old.mesh.geometry.dispose(); for (const c of old.crops) { scene.remove(c); c.dispose(); } }
    const mesh = still(made.geo);
    const type = s.building?.type ?? null;
    const ry = heading(p, type);
    mesh.position.set(p.x, 0, p.z);
    mesh.rotation.y = ry;
    mesh.updateMatrixWorld();
    const crops: THREE.InstancedMesh[] = [];
    for (const kind of ['corn', 'low'] as const) {
      const mine = made.plants.filter((q) => q.kind === kind);
      if (!mine.length) continue;
      const list: TreePlant[] = mine.map((q, i) => {
        const w = new THREE.Vector3(q.x, 0, q.z).applyMatrix4(mesh.matrixWorld);
        return { x: w.x, y: w.y, z: w.z, s: q.s, r: i * 2.4, kind: 0, shade: q.shade };
      });
      const m = instanced(cropShapes[kind], leaves.material, leaves.depth, list, true);
      crops.push(m);
      scene.add(m);
    }
    scene.add(mesh);
    plots.set(id, { key, mesh, crops, made, type, damaged: parts[3] === '1' });
    if ((old?.type ?? null) !== type) { setYard(id, type); shadeStale = true; }
    shadowDirty = true;
  }

  function refreshEffects() {
    const smokes: THREE.Vector3[] = [], fires: THREE.Vector3[] = [];
    const doors: [number, number][] = [];
    let flagAt: THREE.Vector3 | null = null, wharfX: number | null = null;
    for (const [id, v] of plots) {
      const p = PLOTS.find((q) => q.id === id)!;
      if (!(v.damaged && battle?.burned.includes(id))) for (const s of v.made.smoke) (v.damaged ? fires : smokes).push(new THREE.Vector3(s.x, s.y, s.z).applyMatrix4(v.mesh.matrixWorld));
      if (v.made.flag) flagAt = new THREE.Vector3(v.made.flag.x, v.made.flag.y, v.made.flag.z).applyMatrix4(v.mesh.matrixWorld);
      // errands end part-way to the road, not on the doorstep among those already at work
      if (v.type && !v.damaged) doors.push([(p.x + Math.sin(p.rot) * 3.3) * 0.55 + (ROAD[6][0] + p.x * 0.15) * 0.45, p.z + Math.cos(p.rot) * 3.3 + 0.9]);
      if (v.type === 'wharf' && !v.key.startsWith('wharf:1:0') && v.key.split(':')[2] === '5') wharfX = p.x;
    }
    smoke.set(smokes); dark.set(fires);
    folk.set([...doors, [ROAD[4][0] + 1.5, ROAD[4][1] + 3], [ROAD[5][0], ROAD[5][1]], [ROAD[6][0] - 1, ROAD[6][1] + 4], [ROAD[7][0], ROAD[7][1]], [ROAD[8][0] - 3, ROAD[8][1] - 4.5], [2.2, 2.2], [-2.2, 9.6]]);
    flag.mesh.visible = !!flagAt;
    if (flagAt) flag.mesh.position.copy(flagAt);
    sloop.mesh.visible = wharfX !== null;
    if (wharfX !== null) sloop.moor(wharfX + 6.5);
  }

  /** at most `budget` plots rebuilt per call so that a frame never stalls for long */
  function syncTown(budget: number) {
    if (!debug.ready) return;
    const burned = battle?.burned ?? [];
    const list: PlotState[] = town ? town.plots : PLOTS.map((p) => ({ id: p.id, building: null }));
    let changed = false;
    for (const s of list) {
      const key = plotKey(s, burned.includes(s.id));
      if (plots.get(s.id)?.key === key) continue;
      if (budget-- <= 0) break;
      buildPlot(s.id, s, key);
      dirtyPlots.add(s.id);
      changed = true;
    }
    const st = town?.stockade ?? { level: 0 as const, progress: 1 };
    const sk = `${st.level}:${st.progress >= 1 ? 20 : Math.floor(st.progress * 19)}`;
    if (sk !== stockadeKey) {
      stockadeKey = sk;
      for (const m of [...stockade.children] as THREE.Mesh[]) { stockade.remove(m); m.geometry.dispose(); }
      for (const g of buildStockade(st.level, st.progress >= 1 ? 1 : Math.floor(st.progress * 19) / 19, field.height)) stockade.add(still(g));
      shadowDirty = true;
    }
    if (changed) refreshEffects();
    if (shadeStale && budget > 0) { shadeStale = false; ground.shade(); }
  }

  // ------------------------------------------------------------ pointer
  const pointers = new Map<number, { x: number; y: number }>();
  let downAt = 0, moved = false, multi = false, startX = 0, startY = 0, lastMove = 0, pinchD = 0;
  const rect = () => canvas.getBoundingClientRect();
  canvas.addEventListener('pointerdown', (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic event */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    rig.stop(); rig.dragging = true;
    if (pointers.size === 1) { downAt = lastMove = performance.now(); moved = multi = false; startX = e.clientX; startY = e.clientY; }
    else { multi = true; const [a, b] = [...pointers.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    const now = performance.now();
    if (Math.hypot(e.clientX - startX, e.clientY - startY) > 9) moved = true;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchD > 0 && d > 0) rig.pinch(d / pinchD);
      pinchD = d;
      rig.drag(dx / 2, dy / 2, 0);
    } else if (moved) rig.drag(dx, dy, Math.max(0.008, (now - lastMove) / 1000));
    lastMove = now;
  });
  const end = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId) || pointers.size) return;
    rig.dragging = false;
    const now = performance.now();
    if (now - lastMove > 80) rig.stop();
    if (e.type === 'pointerup' && !moved && !multi && now - downAt < 600) { rig.stop(); tapCb?.(hitAt(e.clientX, e.clientY)); }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); rig.pinch(Math.exp(-e.deltaY * 0.0012)); }, { passive: false });

  const ray = new THREE.Raycaster();
  function hitAt(cx: number, cy: number): Hit {
    const r = rect();
    ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), rig.camera);
    const g = new THREE.Vector3();
    const onGround = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), g);
    if (rig.view === 'battle') {
      const c = soldiers?.pick(ray);
      if (c) return { kind: 'company', id: c };
      if (!onGround || g.z < -58 || g.z > 2) return null;
      let best = 7, lane: string | null = null;
      (['wall', 'road', 'woods'] as const).forEach((l, i) => { const d = distLine(g.x, g.z, LANES[i]); if (d < best) { best = d; lane = l; } });
      return lane ? { kind: 'lane', id: lane } : null;
    }
    let near: string | null = null, nd = 1e9, low = false, tall = false;
    for (const [id, v] of plots) {
      const hit = ray.intersectObject(v.mesh, false)[0];
      if (hit && hit.distance < nd) { nd = hit.distance; near = id; low = hit.point.y < 1.2; tall = hit.point.y > 1.2 && hit.point.y < 4; }
    }
    const wall = ray.intersectObject(stockade, true)[0];
    const STOCK: Hit = { kind: 'stockade', id: 'stockade' };
    if (wall && wall.distance < nd) return STOCK;
    // how far the tap is from the line on the ground (logs stand up, so look a little above it too)
    let off = 1e9;
    for (const y of [0, 0.6]) {
      if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), g)) continue;
      const [x, z] = ringPoint(ringAngle(g.x, g.z));
      off = Math.min(off, Math.hypot(g.x - x, g.z - z));
    }
    const lot = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), g) ? plotAt(g.x, g.z) : null;
    // the middle of a yard is that plot's, unless the walls or roof of another house fill the spot (a ridge tip does not count)
    if (lot && lot.d < 1.3 && (!tall || near === lot.p.id)) return { kind: 'plot', id: lot.p.id };
    // a yard fence or a woodpile standing against the line does not take the tap from it
    if (off < 0.7 && (!near || low)) return STOCK;
    // between the rafters and the chimney of a house is still that house, not the one seen past it
    const roofed = underRoof(nd);
    if (roofed) return { kind: 'plot', id: roofed };
    if (near) return { kind: 'plot', id: near };
    if (lot && lot.inYard) return { kind: 'plot', id: lot.p.id };
    if (off < 1.2) return STOCK;
    return lot && lot.d < 4.4 ? { kind: 'plot', id: lot.p.id } : null;
  }
  /** the built plot whose airspace the tap goes through, the nearest first */
  function underRoof(nearer: number) {
    const box = new THREE.Box3(), hit = new THREE.Vector3();
    let best = nearer, id: string | null = null;
    for (const p of PLOTS) {
      const v = plots.get(p.id);
      if (!v?.type || v.made.height < 2) continue;
      box.min.set(p.x - 1.5, 1, p.z - 1.5); box.max.set(p.x + 1.5, Math.min(5.5, v.made.height + 0.6), p.z + 0.5);
      const d = ray.ray.intersectBox(box, hit) ? hit.distanceTo(ray.ray.origin) : 1e9;
      if (d < best) { best = d; id = p.id; }
    }
    return id;
  }
  /** the nearest plot to a spot on the ground, and whether the spot is inside its yard */
  function plotAt(x: number, z: number) {
    let p = PLOTS[0], d = 1e9;
    for (const q of PLOTS) { const e = Math.hypot(x - q.x, z - q.z); if (e < d) { d = e; p = q; } }
    const c = Math.cos(p.rot), s = Math.sin(p.rot), dx = x - p.x, dz = z - p.z;
    return { p, d, inYard: Math.abs(dx * c - dz * s) < 2.7 && Math.abs(dx * s + dz * c) < 2.1 };
  }

  // ------------------------------------------------------------ frame
  let w = 0, hgt = 0, clock = 0, slow = 0;
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  function resize() {
    const cw = canvas.clientWidth || window.innerWidth, ch = canvas.clientHeight || window.innerHeight;
    w = cw; hgt = ch;
    renderer.setSize(cw, ch, false);
    rig.resize(cw, ch);
  }
  resize();
  rig.jump();

  /** step down when frames stay slow */
  function watch(dt: number) {
    debug.frameMs += (Math.min(dt, 0.2) * 1000 - debug.frameMs) * 0.05;
    if (shot || !debug.ready || document.hidden) return;
    slow = debug.frameMs > 28 ? slow + dt : 0;
    if (slow < 3 || debug.quality >= 3) return;
    slow = 0;
    debug.quality++;
    renderer.setPixelRatio(Math.min(DPR, [2, 1.5, 1.25, 1][debug.quality]));
    renderer.setSize(w, hgt, false);
    if (debug.quality === 2) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; shadowDirty = true; }
  }

  function fitShadow(view: string) {
    const [x0, x1, z0, z1] = view === 'battle' ? [-22, 22, -52, 4] : view === 'title' ? [-27, 26, -24, 34] : [-21, 21, -18, 34];
    const centre = new THREE.Vector3((x0 + x1) / 2, 3, (z0 + z1) / 2);
    sun.position.copy(centre).addScaledVector(SUN_DIR, 70);
    sun.target.position.copy(centre);
    sun.target.updateMatrixWorld();
    const look = new THREE.Matrix4().lookAt(sun.position, centre, new THREE.Vector3(0, 1, 0)).setPosition(sun.position).invert();
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < 8; i++) box.expandByPoint(v.set(i & 1 ? x1 : x0, i & 2 ? 7 : -0.5, i & 4 ? z1 : z0).applyMatrix4(look));
    const c = sun.shadow.camera;
    c.left = box.min.x; c.right = box.max.x; c.bottom = box.min.y; c.top = box.max.y;
    c.near = Math.max(1, -box.max.z - 8); c.far = -box.min.z + 4;
    c.updateProjectionMatrix();
    shadowDirty = true;
  }

  function update(dt: number) {
    if (canvas.clientWidth && (canvas.clientWidth !== w || canvas.clientHeight !== hgt)) resize();
    watch(dt);
    clock += dt;
    if (battle) { // the camera holds the companies and whoever is coming at them
      soldiers?.extents(flanks);
      let z = 0, n = 0;
      for (const c of battle.companies) if (c.men > 0 && c.status !== 'broken') { z += c.z; n++; }
      rig.follow(n ? z / n : POSTS.road.forward.z, flanks);
    }
    rig.update(dt);
    year.update(dt, outputs);
    const fog = scene.fog as THREE.Fog;
    const title = rig.view === 'title';
    fog.near = title ? 55 : rig.distance + (rig.view === 'battle' ? 18 : 6);
    fog.far = title ? 330 : rig.distance + (rig.view === 'battle' ? 120 : 100);
    sky.mesh.position.copy(rig.camera.position);
    renderer.info.reset();
    if (!debug.ready) { renderer.render(scene, rig.camera); return; }
    syncTown(1);
    if (rig.view !== shadowView) { shadowView = rig.view; fitShadow(shadowView); }
    farColor.copy(outputs.far);
    if (outputs.winterness !== snowSeen || outputs.bare !== bareSeen) {
      if (outputs.bare !== bareSeen) shadowDirty = true;
      snowSeen = outputs.winterness; bareSeen = outputs.bare;
      // the sward goes under: no green blades stand in the snow
      const keep = Math.max(0, 1 - outputs.winterness * 1.6);
      sun.shadow.intensity = 0.82 - outputs.winterness * 0.2;
      (smoke.mesh.material as THREE.MeshBasicMaterial).opacity = 0.4 + outputs.winterness * 0.3;
      for (const m of grassMeshes) m.count = Math.round(m.instanceMatrix.count * keep * (debug.quality >= 2 ? 0.6 : 1));
      for (const m of flowerMeshes) m.visible = outputs.winterness < 0.2;
      woods.ferns(outputs.winterness < 0.45);
    }
    for (const m of grassMeshes) (m.material as THREE.MeshStandardMaterial).color.copy(outputs.blades);
    const p = rig.focusPoint;
    woods.lod(p.x, p.z + (title ? 18 : 2), (title ? 27 : rig.view === 'battle' ? 20 : 25) - debug.quality * 3);
    wind.value = clock; waterTime.value = clock;
    folk.update(dt);
    gulls.update(dt);
    if (sloop.mesh.visible) sloop.update(dt);
    if (flag.mesh.visible) flag.update(dt);
    smoke.update(dt, rig.camera.quaternion);
    dark.update(dt, rig.camera.quaternion);
    soldiers?.sync(battle, dt);
    if (ring.visible) {
      const c = selected ? soldiers?.anchor(selected) : null;
      if (c && !PLOTS.some((q) => q.id === selected)) ring.position.set(c.x, h(c.x, c.z) + 0.15, c.z);
      const base = ring.userData.r as number;
      ring.scale.setScalar(base * (1 + Math.sin(clock * 4) * 0.03));
    }
    renderer.shadowMap.needsUpdate = shadowDirty;
    shadowDirty = false;
    const redraw = renderer.shadowMap.needsUpdate;
    renderer.render(scene, rig.camera);
    if (!debug.firstFrameMs && plots.size) debug.firstFrameMs = Math.round(performance.now() - t0);
    const info = renderer.info.render;
    if (redraw) { debug.peakCalls = Math.max(debug.peakCalls, info.calls); debug.peakTriangles = Math.max(debug.peakTriangles, info.triangles); }
    if (!debug.loadMs && town && town.plots.every((q) => plots.has(q.id)) && !dirtyPlots.size) debug.loadMs = Math.round(performance.now() - t0);
    dirtyPlots.clear();
    if (!debug.textureMB) debug.textureMB = textureBytes() / 1048576;
  }

  function textureBytes() {
    const seen = new Set<THREE.Texture>();
    let bytes = 0;
    const add = (t: THREE.Texture | null | undefined) => {
      if (!t || seen.has(t)) return;
      seen.add(t);
      const img = t.image as { width: number; height: number; depth?: number } | undefined;
      if (!img?.width) return;
      bytes += img.width * img.height * (img.depth ?? 1) * 4 * (t.minFilter === THREE.LinearFilter ? 1 : 1.333);
    };
    const uniforms = [surfMat, ...scene.children].length; void uniforms;
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as (THREE.MeshStandardMaterial & { uniforms?: Record<string, { value: unknown }> }) | undefined;
      if (!m) return;
      add(m.map); add(m.normalMap); add(m.roughnessMap);
    });
    for (const s of [tex.meadow, tex.dirt, tex.soil, tex.sand]) { add(s.map); add(s.normalMap); }
    add(tex.noise); add(tex.waterNormal);
    const arr = surfMat.userData.arrays as THREE.Texture[];
    for (const a of arr) add(a);
    // shade painting, water depth, environment, shadow map (colour and depth)
    bytes += (BOUNDS.x1 - BOUNDS.x0) * (BOUNDS.z1 - BOUNDS.z0) * 64 * 4 * 1.333 + 282 * 346 * 4 + 768 * 1024 * 8 + sun.shadow.mapSize.x * sun.shadow.mapSize.y * 4;
    return bytes;
  }

  // ------------------------------------------------------------ thumbnails
  const thumbs = new Map<string, string>();
  function thumb(type: BuildingType | 'stockade', level: Level, sizePx: number): string {
    const key = `${type}${level}:${sizePx}`;
    const got = thumbs.get(key);
    if (got) return got;
    finishLoading();
    const made = type === 'stockade' ? wallSample(level) : build({ type, level, stage: 5, damaged: false, portrait: true });
    const s = new THREE.Scene();
    s.environment = scene.environment;
    s.environmentIntensity = 1.05;
    const key1 = new THREE.DirectionalLight(0xffb868, 6.4);
    key1.position.set(-3, 6, 7);
    s.add(key1, new THREE.HemisphereLight(0xd8d0e0, 0xa0743c, 1.35));
    const mesh = new THREE.Mesh(made.geo, surfMat);
    s.add(mesh);
    // summer in the tray, whatever the month
    const keep = [season.uSnow.value, season.uCropSize.value] as const;
    const crop = season.uCrop.value.clone();
    season.uSnow.value = 0; season.uCropSize.value = 1; season.uCrop.value.setRGB(0.4, 0.54, 0.08);
    const extras: THREE.InstancedMesh[] = [];
    for (const kind of ['corn', 'low'] as const) {
      const mine = made.plants.filter((q) => q.kind === kind && Math.abs(q.x) < 3.3 && q.z < 2.7);
      if (!mine.length) continue;
      const m = instanced(cropShapes[kind], leaves.material, leaves.depth, mine.map((q, i) => ({ x: q.x, y: 0, z: q.z, s: q.s, r: i * 2.4, kind: 0, shade: q.shade })), false);
      extras.push(m); s.add(m);
    }
    let flagMesh: THREE.Object3D | null = null;
    if (made.flag) { flagMesh = flag.mesh.clone(); flagMesh.visible = true; flagMesh.position.set(made.flag.x, made.flag.y, made.flag.z); s.add(flagMesh); }
    // earth under it
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4a3a22, transparent: true, opacity: 0.55, depthWrite: false }));
    const box = made.geo.boundingBox!.clone();
    box.min.y = Math.max(box.min.y, -0.1);
    if (type === 'wharf') box.max.z = Math.min(box.max.z, 7);
    const mid = box.getCenter(new THREE.Vector3());
    disc.scale.set((box.max.x - box.min.x) * 0.42, 1, (box.max.z - box.min.z) * 0.42);
    disc.position.set(mid.x, -0.02, mid.z);
    s.add(disc);
    const cam = new THREE.PerspectiveCamera(20, 1, 1, 200);
    const dir = new THREE.Vector3(0.62, 0.55, 0.56).normalize();
    let dist = 40;
    const aim = mid.clone();
    const v = new THREE.Vector3();
    for (let it = 0; it < 10; it++) {
      cam.position.copy(aim).addScaledVector(dir, dist); cam.lookAt(aim); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      // fit what is actually there, not the corners of its box, so the building fills the frame
      const at = made.geo.attributes.position;
      for (let i = 0; i < at.count; i += 3) {
        v.fromBufferAttribute(at, i);
        if (v.y < -0.1 || (type === 'wharf' && v.z > 7)) continue;
        v.project(cam);
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
      const half = dist * Math.tan(THREE.MathUtils.degToRad(10));
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      aim.addScaledVector(right, ((x0 + x1) / 2) * half).addScaledVector(up, ((y0 + y1) / 2) * half);
      dist *= Math.max(x1 - x0, y1 - y0) / 1.96;
    }
    // drawn at twice the size in linear light, then graded as the screen is
    const N = Math.min(1024, sizePx * 2);
    const target = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, samples: 4 });
    const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(s, cam);
    const raw = new Uint16Array(N * N * 4);
    renderer.readRenderTargetPixels(target, 0, 0, N, N, raw);
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, alpha);
    target.dispose();
    const big = document.createElement('canvas'); big.width = big.height = N;
    const g = big.getContext('2d')!;
    const img = g.createImageData(N, N);
    const half = THREE.DataUtils.fromHalfFloat;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = ((N - 1 - y) * N + x) * 4, o = (y * N + x) * 4;
      const a = Math.min(1, half(raw[i + 3]));
      if (a <= 0.003) continue;
      grade(half(raw[i]) / a, half(raw[i + 1]) / a, half(raw[i + 2]) / a, img.data, o);
      img.data[o + 3] = a * 255;
    }
    g.putImageData(img, 0, 0);
    const out = document.createElement('canvas'); out.width = out.height = sizePx;
    const o = out.getContext('2d')!;
    o.imageSmoothingQuality = 'high';
    o.drawImage(big, 0, 0, sizePx, sizePx);
    made.geo.dispose(); disc.geometry.dispose(); (disc.material as THREE.Material).dispose();
    for (const m of extras) m.dispose();
    season.uSnow.value = keep[0]; season.uCropSize.value = keep[1]; season.uCrop.value.copy(crop);
    void flagMesh;
    const url = out.toDataURL('image/png');
    thumbs.set(key, url);
    return url;
  }

  // ------------------------------------------------------------ interface
  const P = new THREE.Vector3();
  const api: World = {
    setTown(s: TownState, cal: { season: Season; t: number }) {
      town = s;
      year.set(cal.season, cal.t);
    },
    setBattle(b) {
      battle = b;
      const n = b?.burned.length ?? 0;
      if (n !== burnedSeen || !b !== !wasBattle) { burnedSeen = n; wasBattle = b; if (debug.ready) refreshEffects(); }
    },
    setView(v) {
      rig.setView(v);
      if (v !== 'village') api.select(null);
    },
    select(id) {
      selected = id;
      soldiers?.select(null);
      ring.visible = false;
      if (!id) return;
      const p = PLOTS.find((q) => q.id === id);
      if (p) { ring.position.set(p.x, 0.12, p.z); ring.userData.r = 4.3; ring.visible = true; }
      else if (id === 'stockade') return; // the staked line or the wall shows itself
      else soldiers?.select(id);
    },
    onTap(cb) { tapCb = cb; },
    anchor(id) {
      const p = PLOTS.find((q) => q.id === id);
      if (p) P.set(p.x, Math.min(5.5, (plots.get(id)?.made.height ?? 1) + 0.4), p.z);
      else if (id === 'stockade') P.set(ROAD[5][0], h(ROAD[5][0], STOCKADE.cz - STOCKADE.rz) + 3, STOCKADE.cz - STOCKADE.rz);
      else if (id === 'wall' || id === 'road' || id === 'woods') { const q = POSTS[id].forward; P.set(q.x, h(q.x, q.z) + 1, q.z); }
      else { const c = soldiers?.anchor(id); if (!c) return null; P.copy(c); }
      P.project(rig.camera);
      const x = (P.x * 0.5 + 0.5) * w, y = (-P.y * 0.5 + 0.5) * hgt;
      return P.z > 1 || x < 0 || y < 0 || x > w || y > hgt ? null : { x, y };
    },
    update,
    resize,
    thumb,
    focus(plotId, coverPx = 0) {
      const p = plotId ? PLOTS.find((q) => q.id === plotId) : null;
      if (plotId === 'stockade') rig.frameWall(coverPx);
      else rig.focusOn(p ? { x: p.x, y: 0, z: p.z, r: 4.6, h: clamp((plots.get(p.id)?.made.height ?? 3) / 8, 0, 1) * 8, cover: coverPx } : null);
      api.select(p ? p.id : plotId === 'stockade' ? plotId : null);
    },
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
  };
  debug.probe = (x, y, z) => { P.set(x, y, z).project(rig.camera); return { x: (P.x * 0.5 + 0.5) * w, y: (-P.y * 0.5 + 0.5) * hgt }; };
  Object.assign(api, { debug });
  return api;
};

/** the screen's tone curve, for thumbnails read back in linear light */
function grade(r: number, g: number, b: number, out: Uint8ClampedArray, o: number) {
  const curve = (x: number) => (x * (2.35 * x + 0.03)) / (x * (2.3 * x + 0.62) + 0.13);
  const cs = [r, g, b];
  const peak = Math.max(r, g, b, 1e-4), mp = curve(peak);
  const c = cs.map((v) => (v * (mp / peak)) * 0.35 + curve(v) * 0.65);
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const k = THREE.MathUtils.smoothstep(l, 0.02, 0.45);
  const lo = [0.95, 0.97, 1.08], hi = [1.09, 1.0, 0.86];
  for (let i = 0; i < 3; i++) {
    let v = c[i] * (lo[i] + (hi[i] - lo[i]) * k);
    v = clamp(l + (v - l) * 1.06);
    out[o + i] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  }
}
