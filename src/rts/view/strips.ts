import { box, type Sprite } from './atlas';
import type { Frame } from './frame';

const COLUMN = 36;

/**
 * A wide thing cut into upright slices, each sorted by the depth of the ground under it,
 * so a person can stand in front of one end of a building or wall and behind the other.
 */
export function strips(f: Frame, s: Sprite, x: number, y: number, k: number, mirror: boolean, depth: (col: number) => number, o: { from?: number; alpha?: number } = {}): void {
  const b = box(s, x, y, k, mirror);
  if (!f.seen(b.x, b.y, b.x + b.w, b.y + b.h)) return;
  const cut = o.from ?? 0, sy = s.y + s.h * cut, sh = s.h * (1 - cut), dy = b.y + b.h * cut, dh = b.h * (1 - cut);
  if (sh < 1) return;
  const n = Math.max(1, Math.ceil(b.w / COLUMN)), w = b.w / n;
  for (let i = 0; i < n; i++) {
    const a = b.x + i * w, u = (mirror ? n - 1 - i : i) / n, sx = s.x + u * s.w, sw = s.w / n;
    // a hair of overlap hides the joins at fractional zoom
    const bleed = i < n - 1 ? 0.6 : 0, sb = bleed * (s.w / b.w);
    f.items.push({ y: depth(a + w / 2), draw: () => {
      const g = f.g;
      if (o.alpha !== undefined) g.globalAlpha = o.alpha;
      if (!mirror) g.drawImage(s.img, sx, sy, sw + sb, sh, a, dy, w + bleed, dh);
      else { g.save(); g.translate(a + w, dy); g.scale(-1, 1); g.drawImage(s.img, sx - sb, sy, sw + sb, sh, -bleed, 0, w + bleed, dh); g.restore(); }
      g.globalAlpha = 1;
    } });
  }
}
