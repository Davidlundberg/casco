import type { P } from '../types';
import { MAP, clamp, untile, wx, wy } from './math';

/** Art pixels to css pixels at zoom 1: about nine and a half tiles across a phone, a person some 27 px high. */
const BASE = 0.43;
export const ZOOM_MIN = 0.47, ZOOM_MAX = 3.2;

export class Camera {
  W = 1; H = 1; dpr = 1;
  top = 0; bottom = 0;
  x = wx(MAP / 2, MAP / 2); y = wy(MAP / 2, MAP / 2);
  // the game opens wide, so that the harbour and the country round it are in sight
  zoom = 0.6;
  private ease = 7;
  private goal: { x: number; y: number; zoom: number } | null = null;

  get base() { return BASE * clamp(Math.min(this.W, this.H) / 393, 1, 1.5); }
  get scale() { return this.base * this.zoom; }
  /** css position of the middle of the part the interface leaves free */
  get midY() { return (this.top + this.H - this.bottom) / 2; }
  /** css = world * scale + offset */
  get ox() { return this.W / 2 - this.x * this.scale; }
  get oy() { return this.midY - this.y * this.scale; }

  toScreen(p: P) { const s = this.scale; return { x: wx(p.x, p.y) * s + this.ox, y: wy(p.x, p.y) * s + this.oy }; }
  toTile(cx: number, cy: number): P { const s = this.scale; return untile((cx - this.ox) / s, (cy - this.oy) / s); }
  /** visible world rect in art pixels */
  view() { const s = this.scale; return { x0: -this.ox / s, y0: -this.oy / s, x1: (this.W - this.ox) / s, y1: (this.H - this.oy) / s }; }

  private clampCentre() {
    const t = untile(this.x, this.y);
    const x = clamp(t.x, 2, MAP - 2), y = clamp(t.y, 2, MAP - 2);
    this.x = wx(x, y); this.y = wy(x, y);
  }
  look(p: P, zoom?: number, now?: boolean, ease = 7) {
    this.ease = ease;
    this.goal = { x: wx(p.x, p.y), y: wy(p.x, p.y), zoom: clamp(zoom ?? this.zoom, ZOOM_MIN, ZOOM_MAX) };
    if (now) this.step(100);
  }
  pan(dx: number, dy: number) {
    this.goal = null;
    this.x -= dx / this.scale; this.y -= dy / this.scale;
    this.clampCentre();
  }
  zoomAt(f: number, cx: number, cy: number) {
    this.goal = null;
    const X = (cx - this.ox) / this.scale, Y = (cy - this.oy) / this.scale;
    this.zoom = clamp(this.zoom * f, ZOOM_MIN, ZOOM_MAX);
    // keep what was under the fingers under them
    this.x = X - (cx - this.W / 2) / this.scale;
    this.y = Y - (cy - this.midY) / this.scale;
    this.clampCentre();
  }
  step(dt: number) {
    const g = this.goal;
    if (!g) return;
    const k = 1 - Math.exp(-dt * this.ease);
    this.x += (g.x - this.x) * k; this.y += (g.y - this.y) * k; this.zoom += (g.zoom - this.zoom) * k;
    this.clampCentre();
    if (k > 0.999 || Math.abs(g.x - this.x) + Math.abs(g.y - this.y) < 0.5) this.goal = null;
  }
}
