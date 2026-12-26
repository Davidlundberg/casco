import type { Art } from './atlas';
import type { Camera } from './camera';
import type { Field } from './field';
import { MAP, canvas, context, wx, wy } from './math';
import { CHUNK, Painter, type Tread } from './paint';

interface Chunk { c: HTMLCanvasElement; version: number; used: number; sig: string; bytes: number }

/** Resolutions of stored ground, device px per art px: close work, and a quarter the memory for the far view. */
const LEVELS = [1.25, 0.625] as const;
/** well inside what iOS allows for canvases */
const BUDGET = 90 * 1048576;
/** ms a frame may spend painting squares that are not there yet */
const PAINT = 12;
const FLAT: Record<string, string> = { grass: '#6b7434', dirt: '#8d7446', forest: '#2e4222', shore: '#857a60', bridge: '#7d5f3c', hill: '#857a44', marsh: '#4c5a34', ford: '#7d8668' };

/** Ground squares painted when first seen, kept least-recently-used under a memory cap. */
export class Ground {
  private painters: Painter[];
  private chunks = new Map<string, Chunk>();
  private bytes = 0;
  private version = 1;
  private sig = '';
  private treads: Tread[] = [];
  private frame = 0;
  private rough: HTMLCanvasElement | null = null;

  constructor(art: Art, private field: Field) { this.painters = LEVELS.map((r) => new Painter(art, field, r)); }

  private cold = false;
  /** the season turned: every square is to be painted afresh */
  winter(on: boolean): void {
    if (on === this.cold) return;
    this.cold = on;
    for (const p of this.painters) p.winter = on;
    this.dispose(); this.rough = null;
  }

  /** what stands on the ground changed: repaint a little at a time, keeping the old picture meanwhile */
  setWorld(sig: string, treads: () => Tread[], terrainChanged: boolean): void {
    if (terrainChanged) { this.rough = null; this.sig = ''; for (const c of this.chunks.values()) c.sig = '?'; }
    if (sig === this.sig) return;
    this.sig = sig; this.treads = treads(); this.version++;
  }

  /** the paths that cross a square: a square is only repainted when these change */
  private local(cx: number, cy: number): string {
    const x0 = cx * CHUNK - 200, y0 = cy * CHUNK - 200;
    let s = '';
    for (const t of this.treads) {
      const X = wx(t.x1, t.y1), Y = wy(t.x1, t.y1), X2 = wx(t.x2, t.y2), Y2 = wy(t.x2, t.y2);
      if (Math.max(X, X2) > x0 && Math.min(X, X2) < x0 + CHUNK + 400 && Math.max(Y, Y2) > y0 && Math.min(Y, Y2) < y0 + CHUNK + 400) s += `${t.x1},${t.y1},${t.x2},${t.y2},${t.s},${t.c ?? 0};`;
    }
    return s;
  }

  private make(level: number, cx: number, cy: number, sig: string, old?: Chunk): Chunk {
    const res = LEVELS[level]!, c = old?.c ?? canvas(CHUNK * res, CHUNK * res), g = context(c);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    this.painters[level]!.paint(c, cx, cy, this.treads);
    const chunk = { c, version: this.version, used: this.frame, sig, bytes: c.width * c.height * 4 };
    if (!old) this.bytes += chunk.bytes;
    this.chunks.set(level + ':' + cx + ',' + cy, chunk);
    return chunk;
  }

  /** the land in flat colours, a pixel to a tile: what shows for the moment a square is missing */
  private sketch(): HTMLCanvasElement {
    if (this.rough) return this.rough;
    const c = (this.rough = canvas(MAP, MAP)), g = context(c);
    for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
      const tone = FLAT[this.field.at(x + 0.5, y + 0.5)] && (this.cold ? '#c9d2de' : FLAT[this.field.at(x + 0.5, y + 0.5)]);
      if (tone) { g.fillStyle = tone; g.fillRect(x, y, 1, 1); }
    }
    return c;
  }

  draw(g: CanvasRenderingContext2D, cam: Camera): void {
    this.frame++;
    const v = cam.view(), s = cam.scale, dpr = cam.dpr;
    const level = s * dpr < 0.7 ? 1 : 0;
    const ax = Math.floor(v.x0 / CHUNK), bx = Math.floor(v.x1 / CHUNK), ay = Math.floor(v.y0 / CHUNK), by = Math.floor(v.y1 / CHUNK);
    let repaints = 2;
    const from = performance.now(), opening = this.chunks.size === 0;
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (let cy = ay; cy <= by; cy++) for (let cx = ax; cx <= bx; cx++) {
      const key = level + ':' + cx + ',' + cy;
      let chunk = this.chunks.get(key);
      if (!chunk) {
        if (opening || performance.now() - from < PAINT) chunk = this.make(level, cx, cy, this.local(cx, cy));
        else chunk = this.chunks.get((1 - level) + ':' + cx + ',' + cy);
      } else if (chunk.version !== this.version) {
        const sig = this.local(cx, cy);
        if (sig === chunk.sig) chunk.version = this.version;
        else if (repaints > 0) { repaints--; chunk = this.make(level, cx, cy, sig, chunk); }
      }
      // whole device pixels, or hairlines of sea show between squares
      const x = Math.round((cx * CHUNK * s + cam.ox) * dpr), y = Math.round((cy * CHUNK * s + cam.oy) * dpr);
      const x2 = Math.round(((cx + 1) * CHUNK * s + cam.ox) * dpr), y2 = Math.round(((cy + 1) * CHUNK * s + cam.oy) * dpr);
      if (chunk) { chunk.used = this.frame; g.drawImage(chunk.c, x, y, x2 - x, y2 - y); continue; }
      g.save(); g.beginPath(); g.rect(x, y, x2 - x, y2 - y); g.clip();
      const k = s * dpr;
      g.setTransform(48 * k, 24 * k, -48 * k, 24 * k, cam.ox * dpr, cam.oy * dpr);
      g.drawImage(this.sketch(), 0, 0);
      g.restore();
    }
    // one square of the surroundings ahead of the finger
    if (performance.now() - from < 4 && this.bytes < BUDGET * 0.8) {
      outer: for (let cy = ay - 1; cy <= by + 1; cy++) for (let cx = ax - 1; cx <= bx + 1; cx++) {
        if (!this.chunks.has(level + ':' + cx + ',' + cy)) { this.make(level, cx, cy, this.local(cx, cy)); break outer; }
      }
    }
    while (this.bytes > BUDGET) {
      let oldest = '', t = Infinity;
      for (const [k, c] of this.chunks) if (c.used < t) { t = c.used; oldest = k; }
      const c = this.chunks.get(oldest)!;
      if (c.used === this.frame) break;
      this.bytes -= c.bytes; c.c.width = 0; this.chunks.delete(oldest);
    }
  }

  dispose(): void { for (const c of this.chunks.values()) c.c.width = 0; this.chunks.clear(); this.bytes = 0; }
}
