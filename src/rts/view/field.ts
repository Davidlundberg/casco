import type { Terrain } from '../types';
import { MAP, clamp } from './math';

/** Terrain continued past the map edge, so there is never a void: sea on the sea side, forest elsewhere. */
export const PAD = 20;

export class Field {
  private side = 0;
  kind: Terrain[] = [];
  wet = new Float32Array(0);
  shore = new Float32Array(0);
  forest = new Float32Array(0);
  dirt = new Float32Array(0);
  hill = new Float32Array(0);
  marsh = new Float32Array(0);
  ford = new Float32Array(0);
  /** tiles from the nearest dry land, up to 6 */
  depth = new Float32Array(0);
  private sig = '';
  /** small pieces of land standing alone in the sea: their tiles */
  isles: [number, number][][] = [];

  /** returns true when the terrain changed */
  update(terrain: Terrain[]): boolean {
    let h = 0;
    // two letters: grass and ford, or forest and ford, must not look alike
    for (let i = 0; i < terrain.length; i++) h = (Math.imul(h, 31) + terrain[i]!.charCodeAt(0) * 131 + terrain[i]!.charCodeAt(1)) | 0;
    if (this.sig === MAP + ':' + h) return false;
    this.sig = MAP + ':' + h;
    const SIDE = (this.side = MAP + PAD * 2), cells = SIDE * SIDE;
    this.kind = new Array<Terrain>(cells);
    this.wet = new Float32Array(cells); this.shore = new Float32Array(cells); this.forest = new Float32Array(cells);
    this.dirt = new Float32Array(cells); this.hill = new Float32Array(cells); this.marsh = new Float32Array(cells); this.ford = new Float32Array(cells); this.depth = new Float32Array(cells);
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
      const x = i - PAD, y = j - PAD, cx = clamp(x, 0, MAP - 1), cy = clamp(y, 0, MAP - 1);
      let t = terrain[cy * MAP + cx]!;
      if (x !== cx || y !== cy) t = t === 'water' || t === 'shore' ? 'water' : t === 'stream' ? 'stream' : t === 'hill' ? 'hill' : 'forest';
      const n = j * SIDE + i;
      this.kind[n] = t;
      this.wet[n] = t === 'water' || t === 'stream' || t === 'bridge' || t === 'ford' ? 1 : 0;
      this.hill[n] = t === 'hill' ? 1 : 0;
      this.marsh[n] = t === 'marsh' ? 1 : 0;
      this.ford[n] = t === 'ford' ? 1 : 0;
      this.shore[n] = t === 'shore' ? 1 : 0;
      this.forest[n] = t === 'forest' ? 1 : 0;
      this.dirt[n] = t === 'dirt' ? 1 : 0;
      this.depth[n] = this.wet[n] && t !== 'ford' ? 6 : 0;
    }
    this.turf(terrain);
    for (let pass = 0; pass < 6; pass++) for (let j = 1; j < SIDE - 1; j++) for (let i = 1; i < SIDE - 1; i++) {
      const n = j * SIDE + i;
      if (!this.wet[n]) continue;
      this.depth[n] = Math.min(this.depth[n]!, this.depth[n - 1]! + 1, this.depth[n + 1]! + 1, this.depth[n - SIDE]! + 1, this.depth[n + SIDE]! + 1);
    }
    return true;
  }
  /** an island small enough to be one gravel bank is turfed over; the shingle at its water's edge remains */
  private turf(terrain: Terrain[]): void {
    this.isles = [];
    const dry = (t: Terrain | undefined) => t === 'shore' || t === 'grass' || t === 'dirt' || t === 'forest' || t === 'hill';
    const done = new Uint8Array(MAP * MAP), SIDE = this.side;
    for (let start = 0; start < MAP * MAP; start++) {
      if (done[start] || !dry(terrain[start])) continue;
      const tiles: [number, number][] = [], queue = [start];
      let mainland = false;
      done[start] = 1;
      while (queue.length) {
        const n = queue.pop()!, x = n % MAP, y = Math.floor(n / MAP);
        tiles.push([x, y]);
        if (x === 0 || y === 0 || x === MAP - 1 || y === MAP - 1) mainland = true;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const i = x + dx, j = y + dy, q = j * MAP + i;
          if (i < 0 || j < 0 || i >= MAP || j >= MAP || done[q]) continue;
          const t = terrain[q];
          if (t === 'water') continue;
          // joined by anything but open water, it is no island
          if (!dry(t)) { mainland = true; continue; }
          done[q] = 1; queue.push(q);
        }
      }
      if (mainland || tiles.length > 160) continue;
      this.isles.push(tiles);
      for (const [x, y] of tiles) {
        const n = (y + PAD) * SIDE + x + PAD;
        if (this.kind[n] !== 'shore') continue;
        this.kind[n] = 'grass'; this.shore[n] = 0;
      }
    }
  }
  at(x: number, y: number): Terrain {
    const SIDE = this.side;
    return this.kind[clamp(Math.floor(y) + PAD, 0, SIDE - 1) * SIDE + clamp(Math.floor(x) + PAD, 0, SIDE - 1)]!;
  }
  /** bilinear between tile centres */
  sample(a: Float32Array, x: number, y: number): number {
    const SIDE = this.side;
    const u = clamp(x + PAD - 0.5, 0, SIDE - 1.001), v = clamp(y + PAD - 0.5, 0, SIDE - 1.001);
    const i = u | 0, j = v | 0, fx = u - i, fy = v - j, n = j * SIDE + i;
    const top = a[n]! + (a[n + 1]! - a[n]!) * fx, low = a[n + SIDE]! + (a[n + SIDE + 1]! - a[n + SIDE]!) * fx;
    return top + (low - top) * fy;
  }
}
