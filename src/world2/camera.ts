// Long-lens camera: a village view that holds every plot, with a little drag and pinch; a battle view fitted between the
// interface bars; a low title shot across the bay; and framing of one plot above the build tray.
import * as THREE from 'three';
import { PLOTS, STREAM } from '../layout';
import { ringPoint } from './land';

export type ViewName = 'title' | 'village' | 'battle';
interface Pose { x: number; y: number; z: number; dist: number; pitch: number; yaw: number; fov: number; shift: number }

/** css px the interface bars take from the top, bottom and each side of the village view */
const BARS = { top: 122, bottom: 112, side: 6 };
/** how high what may be built on each kind of plot stands */
const TALL = { green: 5.5, stream: 4.5, shore: 3.8, field: 2.6 };

function ringPoints() {
  const out: [number, number, number][] = [];
  for (let i = 0; i < 16; i++) { const [x, z] = ringPoint((i / 16) * Math.PI * 2); out.push([x, 0, z], [x, 1.4, z]); }
  return out;
}
/** every yard, every roof and the stockade line: what the village view must hold */
function villagePoints() {
  const out: [number, number, number][] = [];
  for (const p of PLOTS) {
    const c = Math.cos(p.rot), s = Math.sin(p.rot);
    for (const [dx, dz] of [[-2.6, -2], [2.6, -2], [2.6, 2], [-2.6, 2]]) out.push([p.x + dx * c + dz * s, 0, p.z - dx * s + dz * c]);
    out.push([p.x, TALL[p.kind], p.z - 0.5]);
  }
  out.push(...ringPoints());
  // and the near bank of the stream where it passes the mill
  const mill = PLOTS.find((p) => p.kind === 'stream')!;
  out.push([Math.min(...STREAM.filter(([, z]) => Math.abs(z - mill.z) < 5).map(([x]) => x)) + 0.3, 0, mill.z]);
  return out;
}
/** css px per world unit at the heart of the fight on a 390 wide phone: a man stands 32 px there */
const BATTLE_PPU = 19;
const rad = THREE.MathUtils.degToRad;

export class Rig {
  camera = new THREE.PerspectiveCamera(22, 1, 2, 700);
  view: ViewName = 'village';
  w = 390; h = 844;
  private pan = new THREE.Vector2();
  private zoom = 1;
  private bpan = new THREE.Vector2();
  private bzoom = 1;
  private vel = new THREE.Vector2();
  private home: { key: string; pose: Pose } | null = null;
  private framed: { x: number; y: number; z: number; r: number; h: number; cover: number } | null = null;
  /** the whole stockade line, held above a tray this many px high */
  private wall: { cover: number; key: string; pose: Pose } | null = null;
  private cur: Pose = { x: 0, y: 0, z: 6, dist: 90, pitch: 38, yaw: 0, fov: 22, shift: 0 };
  private from: Pose = { ...this.cur };
  private t = 1;
  private time = 0;
  dragging = false;
  /** where the companies stand along z, and both flanks of every unit, so that none is cropped */
  private followZ = -21;
  private followGoal = -21;
  private flanks: number[] = [];
  private fitK = 1;
  private need = 1;
  private probe = new THREE.PerspectiveCamera();
  follow(z: number, flanks: number[]) { this.followGoal = THREE.MathUtils.clamp(z, -22, -6); this.flanks = flanks; }

  get distance() { return this.cur.dist; }
  get focusPoint() { return this.cur; }

  private ease() { this.from = { ...this.cur }; this.t = 0; this.vel.set(0, 0); }
  setView(v: ViewName) {
    if (v === this.view) return;
    this.ease();
    this.view = v;
    this.framed = null;
    this.bpan.set(0, 0); this.bzoom = 1;
  }
  jump() { this.t = 1; this.followZ = this.followGoal; this.goal(); this.fitK = this.need; this.cur = this.goal(); this.apply(); }
  focusOn(f: { x: number; y: number; z: number; r: number; h: number; cover: number } | null) {
    this.ease();
    this.framed = f; this.wall = null;
    if (!f) { this.pan.set(0, 0); this.zoom = 1; }
  }
  frameWall(cover: number) {
    this.focusOn(null);
    this.wall = { cover, key: '', pose: this.cur };
  }
  resize(w: number, h: number) { this.w = w; this.h = h; this.camera.aspect = w / h; this.apply(); }

  /** the fitted village pose, worked out once for each size of screen */
  private village(): Pose {
    const key = `${this.w}x${this.h}`;
    if (this.home?.key !== key) this.home = { key, pose: this.fit(villagePoints(), 38, 22, BARS.top, BARS.bottom, BARS.side) };
    return this.home.pose;
  }
  private free(): Pose {
    const home = this.village();
    return { ...home, x: home.x + this.pan.x, z: home.z + this.pan.y, dist: home.dist / this.zoom };
  }
  /** take over from wherever a framed plot left the camera, within the limits of the village view */
  private unframe() {
    const home = this.village();
    this.zoom = THREE.MathUtils.clamp(home.dist / this.cur.dist, 0.95, 1.8);
    this.pan.set(this.cur.x - home.x, this.cur.z - home.z);
    this.framed = null; this.wall = null;
    this.move(0, 0);
    this.ease();
  }

  /** find target and distance so the points fill the screen between the two bars */
  private fit(points: [number, number, number][], pitch: number, fov: number, top: number, bottom: number, side: number): Pose {
    const cam = new THREE.PerspectiveCamera(fov, this.w / this.h, 1, 900);
    const tan = Math.tan(rad(fov / 2));
    const pose: Pose = { x: 0, y: 0, z: -20, dist: 90, pitch, yaw: 0, fov, shift: 0 };
    const v = new THREE.Vector3();
    const rw = this.w - side * 2, rh = Math.max(80, this.h - top - bottom);
    for (let it = 0; it < 24; it++) {
      place(cam, pose);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of points) {
        v.set(...p).project(cam);
        const sx = (v.x * 0.5 + 0.5) * this.w, sy = (-v.y * 0.5 + 0.5) * this.h;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      const perUnit = this.h / (2 * pose.dist * tan);
      pose.x += ((x0 + x1) / 2 - this.w / 2) / perUnit;
      pose.z += ((y0 + y1) / 2 - (top + rh / 2)) / (perUnit * Math.sin(rad(pitch)));
      pose.dist *= 1 + (Math.max((x1 - x0) / rw, (y1 - y0) / rh) - 1) * 0.7;
    }
    return pose;
  }

  private goal(): Pose {
    if (this.view === 'title') {
      const d = Math.sin(this.time * 0.07);
      // out over the water, looking north-west up the bay into the evening
      const narrow = this.w < this.h;
      return { x: -4 + d * 0.8, y: narrow ? 5.5 : 3, z: 9, dist: narrow ? 88 : 62, pitch: 9, yaw: 39 + d * 1.5, fov: narrow ? 36 : 32, shift: 0 };
    }
    if (this.view === 'battle') {
      const ppu = this.w <= this.h ? BATTLE_PPU * Math.min(1.15, this.w / 390) : Math.min(this.w / 26, (this.h - 270) / 14);
      const fov = 20, pitch = 32, tan = Math.tan(rad(fov / 2));
      // the posts sit 62% of the way down the screen: the foot of it is under the interface
      const pose = (k: number): Pose => {
        const scale = ppu / k;
        return { x: this.bpan.x, y: 0.6, z: this.followZ - (0.12 * this.h) / (scale * Math.sin(rad(pitch))) + this.bpan.y, dist: this.h / (2 * tan * scale), pitch, yaw: 0, fov, shift: 0 };
      };
      // draw back until the widest rank is ten pixels inside the edges
      this.probe.fov = fov; this.probe.aspect = this.w / this.h; this.probe.near = 2; this.probe.far = 900;
      let k = 1;
      const v = new THREE.Vector3();
      for (let it = 0; it < 4; it++) {
        const p = pose(k);
        place(this.probe, { ...p, x: 0, z: p.z - this.bpan.y });
        let widest = 0;
        for (let i = 0; i < this.flanks.length; i += 2) {
          v.set(this.flanks[i], 1, this.flanks[i + 1]).project(this.probe);
          if (Math.abs(v.y) < 1) widest = Math.max(widest, Math.abs(v.x) * this.w * 0.5);
        }
        if (widest) k = Math.max(1, k * (widest / (this.w / 2 - 10)));
      }
      this.need = k;
      const p = pose(this.fitK);
      return { ...p, dist: p.dist / this.bzoom };
    }
    if (this.wall) {
      const key = `${this.w}x${this.h}`;
      if (this.wall.key !== key) this.wall = { cover: this.wall.cover, key, pose: this.fit(ringPoints(), 38, 22, 64, this.wall.cover + 8, 6) };
      return this.wall.pose;
    }
    if (this.framed) {
      const f = this.framed, r = f.r;
      const pts: [number, number, number][] = [[f.x - r, 0, f.z], [f.x + r, 0, f.z], [f.x, 0, f.z + r * 0.75], [f.x, 0, f.z - r * 0.75], [f.x, f.h, f.z - 0.8]];
      return this.fit(pts, 34, 22, 64, f.cover + 8, 8);
    }
    return this.free();
  }

  /** drag by screen pixels */
  drag(dx: number, dy: number, dt: number) {
    if (this.view === 'title') return;
    if (this.framed || this.wall) { this.unframe(); this.t = 1; }
    const perUnit = this.h / (2 * this.cur.dist * Math.tan(rad(this.cur.fov / 2)));
    const mx = -dx / perUnit, mz = -dy / (perUnit * Math.sin(rad(this.cur.pitch)));
    this.move(mx, mz);
    if (dt > 0) this.vel.set(mx / dt, mz / dt).multiplyScalar(0.6).add(this.vel.clone().multiplyScalar(0.4));
  }
  stop() { this.vel.set(0, 0); }
  private move(mx: number, mz: number) {
    if (this.view === 'battle') {
      this.bpan.x = THREE.MathUtils.clamp(this.bpan.x + mx, -6, 6);
      this.bpan.y = THREE.MathUtils.clamp(this.bpan.y + mz, -16, 14);
    } else {
      // a little play when zoomed out, more when close; never enough to lose the village
      const x = Math.min(6, 1.5 + (this.zoom - 1) * 8), z = Math.min(6, 2 + (this.zoom - 1) * 10);
      this.pan.x = THREE.MathUtils.clamp(this.pan.x + mx, -x, x);
      this.pan.y = THREE.MathUtils.clamp(this.pan.y + mz, -z, z);
    }
  }
  pinch(ratio: number) {
    if (this.view === 'battle') this.bzoom = THREE.MathUtils.clamp(this.bzoom * ratio, 0.85, 2);
    else if (this.view === 'village') {
      if (this.framed || this.wall) this.unframe();
      this.zoom = THREE.MathUtils.clamp(this.zoom * ratio, 0.95, 1.8);
      this.move(0, 0);
      this.t = 1;
    }
  }

  update(dt: number) {
    this.time += dt;
    this.followZ += (this.followGoal - this.followZ) * Math.min(1, dt * 0.6);
    this.fitK += (this.need - this.fitK) * Math.min(1, dt * (this.need > this.fitK ? 2.5 : 0.5));
    if (!this.dragging && this.vel.lengthSq() > 0.04) {
      this.move(this.vel.x * dt, this.vel.y * dt);
      this.vel.multiplyScalar(Math.exp(-dt * 5));
    }
    const g = this.goal();
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / 1.2);
      const k = this.t * this.t * (3 - 2 * this.t);
      for (const key of Object.keys(g) as (keyof Pose)[]) this.cur[key] = this.from[key] + (g[key] - this.from[key]) * k;
    } else this.cur = g;
    this.apply();
  }
  private apply() { place(this.camera, this.cur); }
}

function place(cam: THREE.PerspectiveCamera, p: Pose) {
  const pitch = rad(p.pitch), yaw = rad(p.yaw);
  cam.fov = p.fov;
  cam.position.set(p.x + Math.sin(yaw) * Math.cos(pitch) * p.dist, p.y + Math.sin(pitch) * p.dist, p.z + Math.cos(yaw) * Math.cos(pitch) * p.dist);
  cam.lookAt(p.x, p.y, p.z);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}
