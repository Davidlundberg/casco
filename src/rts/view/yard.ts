import type { Building } from '../types';
import type { Frame } from './frame';
import { hash, tileAt, wx, wy } from './math';
import { covers } from './buildings';

const open = (f: Frame, x: number, y: number) => {
  const t = tileAt(f.game.terrain, x, y);
  return (t === 'grass' || t === 'dirt') && !covers(f.game.buildings, x, y);
};

/** A fenced kitchen garden beside a house and a few hens: the lived-in look, none of it in the rules. */
export function yard(f: Frame, b: Building): void {
  const h = hash(b.id, 41), side = h < 0.5, g = f.g;
  // the plot lies along the lower right wall, or the lower left one
  const x0 = side ? b.x + b.size + 0.12 : b.x + 0.15, y0 = side ? b.y + 0.2 : b.y + b.size + 0.12;
  const w = side ? 0.85 : b.size - 0.3, d = side ? b.size - 0.3 : 0.85;
  const corners = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]] as const;
  if (!f.seen(wx(x0, y0) - 200, wy(x0, y0) - 80, wx(x0, y0) + 200, wy(x0, y0) + 200) || !corners.every(([x, y]) => open(f, x, y))) return;
  g.fillStyle = 'rgba(84,58,34,0.72)';
  g.beginPath(); corners.forEach(([x, y], i) => (i ? g.lineTo(wx(x, y), wy(x, y)) : g.moveTo(wx(x, y), wy(x, y)))); g.closePath(); g.fill();
  for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) {
    const u = (i + 0.5) / 4, v = (j + 0.5) / 7, x = x0 + w * (side ? u : v), y = y0 + d * (side ? v : u);
    g.fillStyle = ['#6f8a2e', '#8c9c38', '#55752a'][(i + j + b.id) % 3]!;
    g.beginPath(); g.ellipse(wx(x, y), wy(x, y) - 2, 4.5 + hash(b.id, i, j) * 2.5, 3.5, 0, 0, 7); g.fill();
  }
  const rail = (ax: number, ay: number, bx: number, by: number) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 0.45));
    for (let i = 0; i < n; i++) {
      const p = (t: number) => [wx(ax + (bx - ax) * t, ay + (by - ay) * t), wy(ax + (bx - ax) * t, ay + (by - ay) * t)] as const;
      const [px, py] = p(i / n), [qx, qy] = p((i + 1) / n);
      f.items.push({ y: (py + qy) / 2, draw: () => {
        const rail = f.art.get('rail'), post = f.art.get('fpost');
        // laid left to right, so the light stays on the upper edge
        const [lx, ly, rx, ry] = px <= qx ? [px, py, qx, qy] : [qx, qy, px, py];
        for (const lift of [15, 8]) {
          g.save(); g.transform((rx - lx) / rail.w, (ry - ly) / rail.w, 0, 4.6 / rail.h, lx, ly - lift);
          g.drawImage(rail.img, rail.x, rail.y, rail.w, rail.h, 0, 0, rail.w, rail.h); g.restore();
        }
        for (const [x, y] of [[px, py], [qx, qy]] as const) g.drawImage(post.img, post.x, post.y, post.w, post.h, x - 3.2, y - 19, 6.4, 20);
      } });
    }
  };
  const [a, c1, c2, c3] = corners;
  rail(a[0], a[1], c1[0], c1[1]); rail(c1[0], c1[1], c2[0], c2[1]); rail(c2[0], c2[1], c3[0], c3[1]); rail(c3[0], c3[1], a[0], a[1]);
  if (h % 0.5 < 0.32) hens(f, side ? b.x + 0.3 : b.x + b.size + 0.35, side ? b.y + b.size + 0.45 : b.y + 0.6, b.id);
}

function hens(f: Frame, x: number, y: number, seed: number): void {
  if (!open(f, x, y)) return;
  for (let i = 0; i < 3; i++) {
    const t = f.still ? 0 : f.time * 0.25 + i * 2.3, hx = x + Math.sin(t + seed) * 0.22 + (i - 1) * 0.24, hy = y + Math.cos(t * 1.3 + i) * 0.16;
    const X = wx(hx, hy), Y = wy(hx, hy), face = Math.cos(t + seed) > 0 ? 1 : -1, peck = Math.sin(f.time * 4 + i * 7 + seed) > 0.6 ? 4 : 0;
    f.items.push({ y: Y, draw: () => {
      const g = f.g, body = i === 1 ? '#a8713c' : '#d9cfb8';
      g.save(); g.translate(X, Y); g.scale(0.78, 0.78); g.translate(-X, -Y);
      g.fillStyle = 'rgba(10,14,4,0.3)'; g.beginPath(); g.ellipse(X + 3, Y, 8, 3, 0, 0, 7); g.fill();
      g.fillStyle = body; g.beginPath(); g.ellipse(X, Y - 6, 7, 5, -0.2 * face, 0, 7); g.fill();
      g.beginPath(); g.ellipse(X + 6 * face, Y - 11 + peck * 1.6, 3.2, 3.2, 0, 0, 7); g.fill();
      g.beginPath(); g.moveTo(X - 5 * face, Y - 8); g.lineTo(X - 11 * face, Y - 13); g.lineTo(X - 6 * face, Y - 4); g.fill();
      g.fillStyle = '#c23b28'; g.fillRect(X + 5 * face, Y - 15.5 + peck * 1.6, 3, 2.5);
      g.restore();
    } });
  }
}
