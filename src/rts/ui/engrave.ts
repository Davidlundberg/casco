/** Engraver's work for the chart: a small mark for each kind of place, and lettering with a pale halo. */
import type { Place } from '../types';

export const HOLDER: Record<Place['holder'], string> = { town: 'Yours', french: 'French', british: 'British', nation: 'Its own people', none: 'Nobody' };
const TINT: Record<Place['holder'], string> = { town: '#2f5ca8', french: '#f6f1de', british: '#a82d1c', nation: '#4d7a3a', none: '#9a855f' };
export const INK = '#2c1b0a';
export type MarkKind = Place['kind'] | 'home';

/** drawn about (x, y), some 14 css px across at scale 1 */
export function mark(c: CanvasRenderingContext2D, kind: MarkKind, holder: Place['holder'], x: number, y: number, s: number) {
  c.save();
  c.translate(x, y); c.scale(s, s);
  c.fillStyle = TINT[holder]; c.strokeStyle = INK; c.lineWidth = 1.2; c.lineJoin = 'round'; c.lineCap = 'round';
  const shape = (points: number[][]) => { c.beginPath(); points.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); c.fill(); c.stroke(); };
  const ring = (r: number, fill: boolean) => { c.beginPath(); c.arc(0, 0, r, 0, 7); if (fill) c.fill(); c.stroke(); };
  const dot = (r: number) => { c.fillStyle = INK; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); };
  if (kind === 'fort') shape([[-7, -7], [-2, -4], [2, -4], [7, -7], [4, -2], [4, 2], [7, 7], [2, 4], [-2, 4], [-7, 7], [-4, 2], [-4, -2]]);
  else if (kind === 'home') { ring(7, true); ring(3.6, false); dot(1.6); }
  else if (kind === 'town') { ring(5, true); dot(1.6); }
  else if (kind === 'nation') { c.beginPath(); c.arc(0, 4, 7, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-1.8, 4); c.lineTo(-1.8, 1); c.lineTo(1.8, 1); c.lineTo(1.8, 4); c.stroke(); }
  else if (kind === 'camp') shape([[0, -7], [7, 6], [-7, 6]]);
  else if (kind === 'hill') {
    shape([[-8, 5], [-3, -3], [0, -5], [3, -3], [8, 5]]);
    c.beginPath(); c.moveTo(1, -3); c.lineTo(3, 3); c.moveTo(3.5, -1); c.lineTo(5.5, 3.5); c.stroke();
  } else {
    c.strokeStyle = holder === 'none' ? INK : TINT[holder]; c.lineWidth = 1.6;
    for (const dy of [-3, 3]) { c.beginPath(); c.moveTo(-8, dy); c.quadraticCurveTo(-4, dy - 4, 0, dy); c.quadraticCurveTo(4, dy + 4, 8, dy); c.stroke(); }
  }
  c.restore();
}

export const face = (px: number, home: boolean) => `italic ${home ? 700 : 400} ${home ? px + 1 : px}px 'Libre Caslon Text', Georgia, serif`;

export function letter(c: CanvasRenderingContext2D, text: string, x: number, y: number) {
  c.lineJoin = 'round'; c.lineWidth = 3.5; c.strokeStyle = 'rgba(243, 229, 190, .95)';
  c.strokeText(text, x, y);
  c.fillStyle = INK; c.fillText(text, x, y);
}
