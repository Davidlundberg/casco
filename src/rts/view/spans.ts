// Bridges: the painted plank section laid end to end along the road, across whatever water it spans.
import { put, type Art } from './atlas';
import type { Field } from './field';
import { wx, wy } from './math';

export function spans(g: CanvasRenderingContext2D, art: Art, field: Field, tiles: [number, number][]): void {
  const is = (x: number, y: number) => field.at(x + 0.5, y + 0.5) === 'bridge';
  const dry = (x: number, y: number) => { const t = field.at(x + 0.5, y + 0.5); return t !== 'water' && t !== 'stream'; };
  const done = new Set<string>(), section = art.get('pier');
  for (const start of tiles) {
    if (done.has(start.join())) continue;
    let [x0, y0] = start, x1 = x0, y1 = y0;
    const open: [number, number][] = [start];
    done.add(start.join());
    for (let i = 0; i < open.length && i < 60; i++) {
      const [x, y] = open[i]!;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]] as const) {
        const n: [number, number] = [x + dx, y + dy];
        if (!done.has(n.join()) && is(n[0], n[1])) { done.add(n.join()); open.push(n); }
      }
    }
    // the road runs the way both ends come to land
    const mx = (x0 + x1) >> 1, my = (y0 + y1) >> 1;
    const alongX = dry(x0 - 1, my) && dry(x1 + 1, my) ? !(dry(mx, y0 - 1) && dry(mx, y1 + 1)) || x1 - x0 >= y1 - y0 : false;
    const from = (alongX ? x0 : y0) - 0.6, to = (alongX ? x1 : y1) + 1.6, across = alongX ? (y0 + y1 + 1) / 2 : (x0 + x1 + 1) / 2;
    const n = Math.max(1, Math.ceil((to - from) / 2.1)), step = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const a = from + step * (i + 0.5), x = alongX ? a : across, y = alongX ? across : a;
      put(g, section, wx(x, y), wy(x, y) + 20, 0.94, !alongX);
    }
  }
}
