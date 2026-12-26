// The flat half of the country: furrows and flower meadows painted into the ground.
import type { Field } from './field';
import { hash, wx, wy } from './math';
import { CELL, plot } from './scenery';

export function meadows(g: CanvasRenderingContext2D, field: Field, x0: number, y0: number, size: number, busy: (x: number, y: number) => boolean): void {
  const span = (x: number, y: number) => ({ x: (x / 48 + y / 24) / 2, y: (y / 24 - x / 48) / 2 });
  const pts = [span(x0, y0), span(x0 + size, y0), span(x0, y0 + size), span(x0 + size, y0 + size)];
  const from = (k: 'x' | 'y') => Math.max(0, Math.floor(Math.min(...pts.map((p) => p[k])) / CELL) - 1);
  const to = (k: 'x' | 'y') => Math.floor(Math.max(...pts.map((p) => p[k])) / CELL) + 1;
  for (let cy = from('y'); cy <= to('y'); cy++) for (let cx = from('x'); cx <= to('x'); cx++) {
    const p = plot(field, cx, cy);
    if (!p || busy(p.x + p.w / 2, p.y + p.d / 2)) continue;
    const quad = (ax: number, ay: number, bx: number, by: number) => {
      g.beginPath();
      for (const [x, y] of [[ax, ay], [bx, ay], [bx, by], [ax, by]] as const) {
        const u = x + (hash(x * 7, y * 7, 251) - 0.5) * 0.3, v = y + (hash(x * 7, y * 7, 252) - 0.5) * 0.3;
        g.lineTo(wx(u, v), wy(u, v));
      }
      g.closePath();
    };
    if (p.kind === 'plough') {
      quad(p.x + 0.15, p.y + 0.15, p.x + p.w - 0.15, p.y + p.d - 0.15);
      g.fillStyle = 'rgba(132,92,50,0.82)'; g.fill();
      for (let v = p.y + 0.4; v < p.y + p.d - 0.2; v += 0.36) {
        for (const [dy, tone, w] of [[0, 'rgba(70,44,20,0.7)', 7], [0.13, 'rgba(204,160,96,0.55)', 4]] as const) {
          g.strokeStyle = tone; g.lineWidth = w; g.beginPath();
          g.moveTo(wx(p.x + 0.3, v + dy), wy(p.x + 0.3, v + dy)); g.lineTo(wx(p.x + p.w - 0.3, v + dy), wy(p.x + p.w - 0.3, v + dy)); g.stroke();
        }
      }
    } else if (p.kind === 'meadow') {
      const tones = [['#f4f0dc', '#f0d34a'], ['#f0d34a', '#e9a23a'], ['#c9a6e0', '#f4f0dc'], ['#d9584a', '#f4f0dc']][Math.floor(hash(cx, cy, 253) * 4)]!;
      for (let i = 0; i < p.w * p.d * 16; i++) {
        const x = p.x + hash(cx, i, 254) * p.w, y = p.y + hash(cy, i, 255) * p.d, X = wx(x, y), Y = wy(x, y);
        g.fillStyle = 'rgba(62,92,24,0.55)'; g.fillRect(X - 1, Y - 4, 2, 6);
        g.fillStyle = tones[i % 2]!; g.beginPath(); g.arc(X, Y - 4, 1.8 + hash(i, cx, 256) * 1.4, 0, 7); g.fill();
      }
    }
  }
}
