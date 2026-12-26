/**
 * Path finding for a 160 x 160 map. The map is cut into 16 x 16 chunks; each chunk's connected pieces ("regions") make
 * a small graph. A long walk is first found on that graph, then tile by tile only through the next few chunks.
 * A grid holds one weight per tile: 0 = blocked, 10 = plain ground, more = slower.
 */
import { MAP } from '../types';
import type { P } from '../types';

export const SIZE = 16;
export const ACROSS = MAP / SIZE;
const CHUNKS = ACROSS * ACROSS;
const PER = 128;
const N = MAP * MAP;
const AHEAD = 3;

export const chunkOf = (x: number, y: number) => ((y / SIZE) | 0) * ACROSS + ((x / SIZE) | 0);

/** inclusive tile rectangle to arrive in */
export interface Rect { x0: number; y0: number; x1: number; y1: number }
export const inRect = (r: Rect, x: number, y: number) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

/** binary heap of (item, priority), shared by both searches */
class Heap {
  private i: number[] = [];
  private f: number[] = [];
  get length() { return this.i.length; }
  clear() { this.i.length = 0; this.f.length = 0; }
  push(item: number, f: number) {
    let n = this.i.length;
    this.i.push(item); this.f.push(f);
    while (n > 0) {
      const p = (n - 1) >> 1;
      if (this.f[p] <= f) break;
      this.i[n] = this.i[p]; this.f[n] = this.f[p]; n = p;
    }
    this.i[n] = item; this.f[n] = f;
  }
  pop(): number {
    const top = this.i[0];
    const i = this.i.pop()!, f = this.f.pop()!;
    const len = this.i.length;
    if (len) {
      let n = 0;
      for (;;) {
        let c = 2 * n + 1;
        if (c >= len) break;
        if (c + 1 < len && this.f[c + 1] < this.f[c]) c++;
        if (this.f[c] >= f) break;
        this.i[n] = this.i[c]; this.f[n] = this.f[c]; n = c;
      }
      this.i[n] = i; this.f[n] = f;
    }
    return top;
  }
}

const SIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const STEPS = [...SIDE, [1, 1], [-1, 1], [1, -1], [-1, -1]];

export class Nav {
  readonly weight = new Uint8Array(N);
  /** region of each tile, -1 if blocked */
  readonly region = new Int32Array(N).fill(-1);
  /** joined-up land: regions with the same number can reach one another */
  private comp = new Int32Array(CHUNKS * PER).fill(-1);
  private parts = new Int32Array(CHUNKS);
  private adj: number[][] = Array.from({ length: CHUNKS * PER }, () => []);
  private cx = new Float32Array(CHUNKS * PER);
  private cy = new Float32Array(CHUNKS * PER);
  private heavy = new Float32Array(CHUNKS * PER);
  private heap = new Heap();
  private cost = new Float64Array(N);
  private came = new Int32Array(N);
  private stamp = new Uint32Array(N);
  private shut = new Uint32Array(N);
  private run = 0;
  private open = new Uint8Array(CHUNKS);
  private rCost = new Float64Array(CHUNKS * PER);
  private rCame = new Int32Array(CHUNKS * PER);
  private rSeen = new Uint32Array(CHUNKS * PER);
  private rRun = 0;

  /** take a new grid; only chunks that changed are worked over again */
  update(next: Uint8Array): void {
    const dirty = new Set<number>();
    for (let i = 0; i < N; i++) {
      if (this.weight[i] === next[i] && (next[i] === 0 || this.region[i] >= 0)) continue;
      this.weight[i] = next[i];
      dirty.add(chunkOf(i % MAP, (i / MAP) | 0));
    }
    if (!dirty.size) return;
    const touched = new Set(dirty);
    for (const c of dirty) {
      this.label(c);
      const x = c % ACROSS, y = (c / ACROSS) | 0;
      for (const [dx, dy] of SIDE) if (x + dx >= 0 && x + dx < ACROSS && y + dy >= 0 && y + dy < ACROSS) touched.add(c + dx + dy * ACROSS);
    }
    for (const c of touched) this.link(c);
    this.join();
  }

  private label(c: number): void {
    const ox = (c % ACROSS) * SIZE, oy = ((c / ACROSS) | 0) * SIZE;
    for (let y = oy; y < oy + SIZE; y++) for (let x = ox; x < ox + SIZE; x++) this.region[y * MAP + x] = -1;
    let n = 0;
    const q: number[] = [];
    for (let y = oy; y < oy + SIZE; y++) {
      for (let x = ox; x < ox + SIZE; x++) {
        const at = y * MAP + x;
        if (!this.weight[at] || this.region[at] >= 0) continue;
        const id = c * PER + n++;
        let sx = 0, sy = 0, sw = 0, count = 0;
        this.region[at] = id;
        q.push(at);
        while (q.length) {
          const i = q.pop()!;
          const px = i % MAP, py = (i / MAP) | 0;
          sx += px; sy += py; sw += this.weight[i]; count++;
          for (const [dx, dy] of SIDE) {
            const nx = px + dx, ny = py + dy;
            if (nx < ox || ny < oy || nx >= ox + SIZE || ny >= oy + SIZE) continue;
            const j = ny * MAP + nx;
            if (this.weight[j] && this.region[j] < 0) { this.region[j] = id; q.push(j); }
          }
        }
        this.cx[id] = sx / count; this.cy[id] = sy / count; this.heavy[id] = sw / count / 10;
      }
    }
    this.parts[c] = n;
  }

  private link(c: number): void {
    for (let k = 0; k < PER; k++) this.adj[c * PER + k].length = 0;
    const ox = (c % ACROSS) * SIZE, oy = ((c / ACROSS) | 0) * SIZE;
    const look = (x: number, y: number, nx: number, ny: number) => {
      if (nx < 0 || ny < 0 || nx >= MAP || ny >= MAP) return;
      const a = this.region[y * MAP + x], b = this.region[ny * MAP + nx];
      if (a >= 0 && b >= 0 && !this.adj[a].includes(b)) this.adj[a].push(b);
    };
    for (let k = 0; k < SIZE; k++) {
      look(ox, oy + k, ox - 1, oy + k);
      look(ox + SIZE - 1, oy + k, ox + SIZE, oy + k);
      look(ox + k, oy, ox + k, oy - 1);
      look(ox + k, oy + SIZE - 1, ox + k, oy + SIZE);
    }
  }

  private join(): void {
    this.comp.fill(-1);
    for (let c = 0; c < CHUNKS; c++) {
      for (let k = 0; k < this.parts[c]; k++) {
        const start = c * PER + k;
        if (this.comp[start] >= 0) continue;
        const q = [start];
        this.comp[start] = start;
        while (q.length) {
          const r = q.pop()!;
          for (const n of this.adj[r]) if (this.comp[n] < 0) { this.comp[n] = start; q.push(n); }
        }
      }
    }
  }

  /** which joined-up land a tile is on, -1 if blocked */
  land(i: number): number {
    const r = this.region[i];
    return r < 0 ? -1 : this.comp[r];
  }

  /** nearest free tile by square rings, on `land` when given; -1 if none within `max` */
  nearest(x: number, y: number, land = -1, max = MAP): number {
    for (let r = 0; r <= max; r++) {
      let best = -1, bd = 1e9;
      for (let dy = -r; dy <= r; dy++) {
        const edge = Math.abs(dy) === r;
        for (let dx = -r; dx <= r; dx += edge || r === 0 ? 1 : 2 * r) {
          const px = x + dx, py = y + dy;
          if (px < 0 || py < 0 || px >= MAP || py >= MAP) continue;
          const i = py * MAP + px;
          if (!this.weight[i] || (land >= 0 && this.land(i) !== land)) continue;
          const d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = i; }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  /** shortest chain of regions from a to b */
  private chain(a: number, b: number): number[] {
    const h = this.heap, run = ++this.rRun;
    h.clear();
    this.rSeen[a] = run; this.rCost[a] = 0; this.rCame[a] = -1;
    h.push(a, 0);
    while (h.length) {
      const r = h.pop();
      if (r === b) break;
      for (const n of this.adj[r]) {
        const c = this.rCost[r] + (Math.hypot(this.cx[n] - this.cx[r], this.cy[n] - this.cy[r]) * (this.heavy[n] + this.heavy[r])) / 2;
        if (this.rSeen[n] === run && c >= this.rCost[n]) continue;
        this.rSeen[n] = run; this.rCost[n] = c; this.rCame[n] = r;
        h.push(n, c + Math.hypot(this.cx[b] - this.cx[n], this.cy[b] - this.cy[n]) * 0.9);
      }
    }
    if (this.rSeen[b] !== run) return [];
    const out: number[] = [];
    for (let r = b; r >= 0; r = this.rCame[r]) out.push(r);
    return out.reverse();
  }

  /**
   * The next stretch of the way from (sx, sy) to the rectangle: corner points, tile centres. A far goal gets a stretch
   * into the next chunks only. Empty if already at the nearest tile to it that can be reached.
   */
  path(sx: number, sy: number, rect: Rect): P[] {
    const start = sy * MAP + sx;
    const land = this.land(start);
    if (land < 0) return [];
    // the tile to aim for: the first of the rectangle on our land, else the closest to it that is
    let goal = -1, gd = 1e9;
    for (let y = Math.max(0, rect.y0); y <= Math.min(MAP - 1, rect.y1); y++) {
      for (let x = Math.max(0, rect.x0); x <= Math.min(MAP - 1, rect.x1); x++) {
        const i = y * MAP + x, d = (x - sx) ** 2 + (y - sy) ** 2;
        if (d < gd && this.land(i) === land) { gd = d; goal = i; }
      }
    }
    let target: Rect = rect;
    if (goal < 0) {
      goal = this.nearest(Math.max(0, Math.min(MAP - 1, (rect.x0 + rect.x1) >> 1)), Math.max(0, Math.min(MAP - 1, (rect.y0 + rect.y1) >> 1)), land);
      if (goal < 0 || goal === start) return [];
      target = { x0: goal % MAP, y0: (goal / MAP) | 0, x1: goal % MAP, y1: (goal / MAP) | 0 };
    }
    const chain = this.chain(this.region[start], this.region[goal]);
    if (!chain.length) return [];
    this.open.fill(0);
    const far = chain.length > AHEAD + 1;
    const last = far ? AHEAD : chain.length - 1;
    for (let k = 0; k <= last; k++) this.open[(chain[k] / PER) | 0] = 1;
    const want = far ? chain[AHEAD] : -1;
    const tx = far ? this.cx[want] : -1, ty = far ? this.cy[want] : -1;
    const heur = (x: number, y: number) => {
      const dx = far ? Math.abs(x - tx) : Math.max(target.x0 - x, 0, x - target.x1);
      const dy = far ? Math.abs(y - ty) : Math.max(target.y0 - y, 0, y - target.y1);
      return (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)) * 0.9;
    };
    const h = this.heap, run = ++this.run, w = this.weight;
    h.clear();
    this.stamp[start] = run; this.cost[start] = 0; this.came[start] = -1;
    h.push(start, heur(sx, sy));
    let best = start, bh = heur(sx, sy);
    while (h.length) {
      const i = h.pop();
      if (this.shut[i] === run) continue;
      this.shut[i] = run;
      const x = i % MAP, y = (i / MAP) | 0;
      const hh = heur(x, y);
      if (hh < bh) { bh = hh; best = i; }
      if (far ? this.region[i] === want : inRect(target, x, y)) { best = i; break; }
      for (let k = 0; k < 8; k++) {
        const dx = STEPS[k][0], dy = STEPS[k][1];
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= MAP || ny >= MAP || !this.open[chunkOf(nx, ny)]) continue;
        const j = ny * MAP + nx;
        if (!w[j] || this.shut[j] === run) continue;
        // no cutting corners, so a walker is never inside a wall
        if (k >= 4 && (!w[y * MAP + nx] || !w[ny * MAP + x])) continue;
        const c = this.cost[i] + ((k >= 4 ? 1.414 : 1) * (w[i] + w[j])) / 20;
        if (this.stamp[j] === run && c >= this.cost[j]) continue;
        this.stamp[j] = run; this.cost[j] = c; this.came[j] = i;
        h.push(j, c + heur(nx, ny));
      }
    }
    const tiles: number[] = [];
    for (let i = best; i !== start && i >= 0; i = this.came[i]) tiles.push(i);
    tiles.reverse();
    // keep only the turns (and the last step), so a saved path is short
    const out: P[] = [];
    for (let k = 0; k < tiles.length; k++) {
      const i = tiles[k], prev = k ? tiles[k - 1] : start;
      if (k >= tiles.length - 2 || tiles[k + 1] - i !== i - prev) out.push({ x: (i % MAP) + 0.5, y: ((i / MAP) | 0) + 0.5 });
    }
    return out;
  }
}
