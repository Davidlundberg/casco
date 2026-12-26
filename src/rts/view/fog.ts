import type { Game } from '../types';
import type { Camera } from './camera';
import type { Field } from './field';
import { contourOf } from './survey';
import { MAP, canvas, clamp, context, hash, noise, smooth, wx, wy } from './math';

/** mask pixels per tile, tiles of margin beyond the map, tiles in a block that is redrawn as one */
const PER = 2, PAD = 36, BLOCK = 16;
/** the ink of the chart is drawn in squares of this many art px, at a quarter size */
const SHEET = 1024, INK = 0.25, KEEP = 40;

/**
 * Unexplored land is an old chart: parchment with the coast and the woods sketched in ink.
 * What was seen before is only a little dimmed.
 */
export class Fog {
  private side = 0;
  private dark = canvas(1, 1);
  private dim = canvas(1, 1);
  private sigs = new Int32Array(0);
  /** blocks that still hide something */
  private hidden = new Uint8Array(0);
  private greyed = new Uint8Array(0);
  private seed = NaN;
  private wait = 0;
  private off = canvas(1, 1);
  private sheets = new Map<string, HTMLCanvasElement>();

  private reset(seed: number): void {
    this.seed = seed;
    this.side = (MAP + PAD * 2) * PER;
    this.dark = canvas(this.side, this.side); this.dim = canvas(this.side, this.side);
    const n = Math.ceil((MAP + PAD * 2) / BLOCK) ** 2;
    this.sigs = new Int32Array(n).fill(-1); this.hidden = new Uint8Array(n); this.greyed = new Uint8Array(n);
    this.sheets.clear();
    this.wait = 0;
  }

  update(game: Game, dt: number): void {
    if (game.seed !== this.seed || this.side !== (MAP + PAD * 2) * PER) this.reset(game.seed);
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.2;
    const seen = game.seen, n = Math.ceil((MAP + PAD * 2) / BLOCK);
    const at = (x: number, y: number) => seen[clamp(y, 0, MAP - 1) * MAP + clamp(x, 0, MAP - 1)]!;
    for (let b = 0; b < n * n; b++) {
      const tx = (b % n) * BLOCK - PAD, ty = Math.floor(b / n) * BLOCK - PAD;
      // a margin, because the ragged edge reaches into the next block
      let sig = 7, hid = 0, grey = 0;
      for (let y = ty - 2; y < ty + BLOCK + 2; y++) for (let x = tx - 2; x < tx + BLOCK + 2; x++) {
        const v = at(x, y);
        sig = (Math.imul(sig, 33) + v) | 0;
        if (v === 0) hid = 1; else if (v === 1) grey = 1;
      }
      if (sig === this.sigs[b]) continue;
      this.sigs[b] = sig; this.hidden[b] = hid; this.greyed[b] = grey;
      this.block((b % n) * BLOCK * PER, Math.floor(b / n) * BLOCK * PER, at);
    }
  }

  private block(i0: number, j0: number, at: (x: number, y: number) => number): void {
    const w = Math.min(BLOCK * PER, this.side - i0), h = Math.min(BLOCK * PER, this.side - j0);
    if (w <= 0 || h <= 0) return;
    const gd = context(this.dark), gm = context(this.dim), dark = gd.createImageData(w, h), dim = gm.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = (i0 + i) / PER, v = (j0 + j) / PER;
      const x = u - PAD - 0.5 + noise(u / 1.7, v / 1.7, 31) * 0.8 + noise(u * 1.6, v * 1.6, 32) * 0.3;
      const y = v - PAD - 0.5 + noise(u / 1.7, v / 1.7, 33) * 0.8 + noise(u * 1.6, v * 1.6, 34) * 0.3;
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), e = at(xi + 1, yi + 1);
      const mix = (p: boolean, q: boolean, r: boolean, s: boolean) => (+p * (1 - fx) + +q * fx) * (1 - fy) + (+r * (1 - fx) + +s * fx) * fy;
      const unseen = smooth(0.12, 0.88, mix(!a, !b, !c, !e));
      const faded = smooth(0.05, 0.95, mix(a < 2, b < 2, c < 2, e < 2));
      // foxed, mottled parchment, a shade darker along the edge of what is known
      const tone = noise(u / 6, v / 6, 35) * 14 + noise(u / 1.6, v / 1.6, 36) * 7 + noise(u * 2.3, v * 2.3, 37) * 4 - smooth(1, 0.3, unseen) * 10;
      const n = (j * w + i) * 4;
      dark.data[n] = 216 + tone; dark.data[n + 1] = 196 + tone; dark.data[n + 2] = 152 + tone * 0.8; dark.data[n + 3] = unseen * 250;
      dim.data[n] = 26; dim.data[n + 1] = 24; dim.data[n + 2] = 30; dim.data[n + 3] = faded * (1 - unseen) * 30;
    }
    gd.putImageData(dark, i0, j0); gm.putImageData(dim, i0, j0);
  }

  /** one square of the chart: coast, streams and little drawn trees */
  private sheet(cx: number, cy: number, field: Field): HTMLCanvasElement {
    const key = cx + ',' + cy;
    let c = this.sheets.get(key);
    if (c) { this.sheets.delete(key); this.sheets.set(key, c); return c; }
    c = canvas(SHEET * INK, SHEET * INK);
    const g = context(c), x0 = cx * SHEET, y0 = cy * SHEET;
    g.setTransform(INK, 0, 0, INK, -x0 * INK, -y0 * INK);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const wet = (x: number, y: number) => { const k = field.at(x + 0.5, y + 0.5); return k === 'water' || k === 'stream' || k === 'bridge' || k === 'ford' ? 1 : 0; };
    const lo = Math.floor((y0 / 24 - (x0 + SHEET) / 48) / 2) - 3, hi = Math.ceil(((y0 + SHEET) / 24 - x0 / 48) / 2) + 3;
    const west = Math.floor((x0 / 48 + y0 / 24) / 2) - 3, east = Math.ceil(((x0 + SHEET) / 48 + (y0 + SHEET) / 24) / 2) + 3;
    // the shore as a pen stroke, with two fainter lines out in the water, all of them curves
    const soft = (reach: number) => {
      const made = new Map<number, number>();
      return (x: number, y: number) => {
        const key = y * 4096 + x;
        let v = made.get(key);
        if (v === undefined) {
          let sum = 0, all = 0;
          for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) { const w = (reach + 1 - Math.abs(i)) * (reach + 1 - Math.abs(j)); sum += wet(x + i, y + j) * w; all += w; }
          made.set(key, (v = sum / all));
        }
        return v;
      };
    };
    const near = soft(1), far = soft(3);
    g.save();
    g.transform(48, 24, -48, 24, 0, 0);
    for (const [field_, level, width, alpha] of [[near, 0.45, 0.13, 0.8], [far, 0.72, 0.07, 0.36], [far, 0.92, 0.055, 0.2]] as const) {
      g.beginPath(); contourOf(g, field_, west, lo, east, hi, level);
      g.strokeStyle = `rgba(66,42,18,${alpha})`; g.lineWidth = width; g.stroke();
    }
    g.restore();
    for (let y = lo; y <= hi; y++) {
      const from = Math.max(Math.floor(x0 / 48 + y), Math.floor(y0 / 24 - y)) - 3, to = Math.min(Math.ceil((x0 + SHEET) / 48 + y), Math.ceil((y0 + SHEET) / 24 - y)) + 3;
      for (let x = from; x <= to; x++) {
        const X = wx(x + 0.5, y + 0.5), Y = wy(x + 0.5, y + 0.5), sea = wet(x, y);
        if (field.at(x + 0.5, y + 0.5) === 'forest' && hash(x, y, 62) < 0.34) {
          const px = X + (hash(x, y, 63) - 0.5) * 50, py = Y + (hash(x, y, 64) - 0.5) * 24, h = 30 + hash(x, y, 65) * 20;
          g.strokeStyle = 'rgba(70,52,24,0.55)'; g.fillStyle = 'rgba(92,86,42,0.22)'; g.lineWidth = 3.5;
          g.beginPath(); g.moveTo(px - h * 0.34, py - 7); g.lineTo(px, py - h); g.lineTo(px + h * 0.34, py - 7); g.closePath(); g.fill(); g.stroke();
          g.beginPath(); g.moveTo(px, py - 7); g.lineTo(px, py + 3); g.stroke();
        } else if (sea && hash(x, y, 66) < 0.05) {
          g.strokeStyle = 'rgba(66,42,18,0.3)'; g.lineWidth = 3;
          g.beginPath(); g.arc(X - 14, Y, 14, Math.PI * 1.15, Math.PI * 1.85); g.arc(X + 10, Y, 14, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
        }
      }
    }
    this.sheets.set(key, c);
    if (this.sheets.size > KEEP) { const [old, oc] = this.sheets.entries().next().value!; oc.width = 0; this.sheets.delete(old); }
    return c;
  }

  /** which mask blocks a world rect touches */
  private any(flags: Uint8Array, v: { x0: number; y0: number; x1: number; y1: number }): boolean {
    const n = Math.ceil((MAP + PAD * 2) / BLOCK);
    for (let b = 0; b < flags.length; b++) {
      if (!flags[b]) continue;
      const x = (b % n) * BLOCK - PAD, y = Math.floor(b / n) * BLOCK - PAD;
      if (wx(x + BLOCK, y) > v.x0 && wx(x, y + BLOCK) < v.x1 && wy(x + BLOCK, y + BLOCK) > v.y0 && wy(x, y) < v.y1) return true;
    }
    return false;
  }

  private stamp(g: CanvasRenderingContext2D, mask: HTMLCanvasElement): void {
    g.save();
    g.transform(48 / PER, 24 / PER, -48 / PER, 24 / PER, 0, -PAD * 48);
    g.drawImage(mask, 0, 0);
    g.restore();
  }

  /** g must be in world art coordinates */
  draw(g: CanvasRenderingContext2D, cam: Camera, field: Field): void {
    const v = cam.view();
    if (this.any(this.greyed, v)) this.stamp(g, this.dim);
    if (!this.any(this.hidden, v)) return;
    // the chart is put together aside, at screen size, so that the ink lands only on the parchment
    const W = Math.ceil(cam.W), H = Math.ceil(cam.H);
    if (this.off.width !== W || this.off.height !== H) { this.off.width = W; this.off.height = H; }
    const o = context(this.off), s = cam.scale;
    o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, W, H);
    o.setTransform(s, 0, 0, s, cam.ox, cam.oy);
    this.stamp(o, this.dark);
    o.globalCompositeOperation = 'source-atop';
    let fresh = 3;
    for (let cy = Math.floor(v.y0 / SHEET); cy <= Math.floor(v.y1 / SHEET); cy++) for (let cx = Math.floor(v.x0 / SHEET); cx <= Math.floor(v.x1 / SHEET); cx++) {
      if (!this.sheets.has(cx + ',' + cy) && fresh-- <= 0) continue;
      o.drawImage(this.sheet(cx, cy, field), cx * SHEET, cy * SHEET, SHEET, SHEET);
    }
    g.save();
    g.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    g.drawImage(this.off, 0, 0, W, H);
    g.restore();
  }
}
