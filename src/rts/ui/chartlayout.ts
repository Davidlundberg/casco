/** Where each name goes on the chart: beside its mark, on the side that is free. */
import type { P } from '../types';

export interface Box { x: number; y: number; w: number; h: number }
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
export const distance = (p: P, b: Box) => Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));
export const markBox = (p: P): Box => ({ x: p.x - 8, y: p.y - 8, w: 16, h: 16 });

/**
 * Lay one name of each given width beside its point, inside `room`, clear of other names, marks and `avoid`.
 * `clear` is false when some name had to lie on something.
 */
export function layout(points: P[], widths: number[], high: number, room: Box, avoid: Box[] = []): { boxes: Box[]; clear: boolean } {
  const taken: Box[] = [...avoid, ...points.map(markBox)];
  let clear = true;
  const boxes = points.map((p, k) => {
    const w = widths[k];
    // away from the neighbours
    let ax = 0, ay = 0;
    for (const q of points) {
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d > 0 && d < 90) { ax += (p.x - q.x) / d; ay += (p.y - q.y) / d; }
    }
    const sides: [number, number, number, number, number][] = [
      // x, y, direction, and how much the reader likes it
      [p.x + 9, p.y - high / 2, 1, 0, 0], [p.x - 9 - w, p.y - high / 2, -1, 0, 0.3],
      [p.x - w / 2, p.y + 8, 0, 1, 0.6], [p.x - w / 2, p.y - 8 - high, 0, -1, 0.7],
      [p.x + 6, p.y + 6, 0.7, 0.7, 0.9], [p.x + 6, p.y - 6 - high, 0.7, -0.7, 0.9],
      [p.x - 6 - w, p.y + 6, -0.7, 0.7, 1], [p.x - 6 - w, p.y - 6 - high, -0.7, -0.7, 1],
    ];
    let best: Box = { x: sides[0][0], y: sides[0][1], w, h: high }, score = Infinity, hit = 0;
    for (const [x, y, dx, dy, like] of sides) {
      const box = { x, y, w, h: high };
      const out = w * high - overlap(box, room);
      const on = taken.reduce((s, o) => s + overlap(box, o), 0) + out * 3;
      const s = on * 100 + like - (dx * ax + dy * ay) * 1.5;
      if (s < score) { score = s; best = box; hit = on; }
    }
    if (hit > 6) clear = false;
    taken.push(best);
    return best;
  });
  return { boxes, clear };
}
