/** The painted pieces of the older game's sheets (public/iso), used on the map and the battlefields. */
import { loadArt, put, type Art } from '../../rts/view/atlas';

let art: Art | null = null;
let asked: Promise<void> | null = null;
export function loadPaint(): Promise<void> {
  return (asked ??= loadArt(() => {}).then((a) => { art = a; }, (e) => console.warn('painted sheets not loaded', e)));
}

/** null until the sheet that holds it has arrived (some follow the first ones) */
export function sprite(name: string) {
  if (!art) return null;
  try { const s = art.get(name); return s.w > 1 ? s : null; } catch { return null; }
}
export { put };

/** sheet row and mirroring for a soldier heading (dx, dy) on the screen */
export function heading(dx: number, dy: number): { row: number; mirror: boolean } {
  if (!dx && !dy) return { row: 1, mirror: false };
  const oct = (Math.round((Math.atan2(dy, dx) - Math.PI / 2) / (Math.PI / 4)) + 8) % 8;
  return { row: [0, 1, 2, 3, 4, 3, 2, 1][oct]!, mirror: oct >= 5 };
}

export type Coat = 'militia' | 'minuteman' | 'continental' | 'regular';

/** a soft shadow under anything that stands */
export function shade(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  g.fillStyle = 'rgba(16,10,4,.34)';
  g.beginPath(); g.ellipse(x + rx * .25, y, rx, ry, 0, 0, 7); g.fill();
}

/** a canvas of a CSS size, drawn at the screen's own sharpness */
export function sheet(w: number, h: number, res = Math.min(2, devicePixelRatio || 1)) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * res); c.height = Math.round(h * res);
  const g = c.getContext('2d')!;
  g.scale(res, res);
  return { c, g };
}
