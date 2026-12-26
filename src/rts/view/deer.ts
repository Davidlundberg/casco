import type { Res } from '../types';
import { put } from './atlas';
import type { Frame } from './frame';
import { hash, mid, wx, wyl as wy } from './math';
import { shadow } from './people';

/** A small herd at each deer resource: grazing, lifting their heads, bounding away when the herd moves. */
export function herds(f: Frame, list: Res[]): void {
  // deer stand well apart, and never among soldiers or camps; neighbouring herds share the room between them
  const stood: [number, number][] = [];
  const wary = [...f.game.companies.filter((c) => c.men >= 1).map((c) => ({ x: c.x, y: c.y, r: 6 })), ...(f.game.places ?? []).filter((p) => p.holder !== 'none').map((p) => ({ x: p.x, y: p.y, r: 6 })), ...f.game.buildings.map((b) => ({ x: b.x + b.size / 2, y: b.y + b.size / 2, r: 4 }))];
  for (const r of list) {
    if (r.left <= 0) continue;
    const m = f.motion.at(r.id, r.x, r.y, f.dt);
    const home = wx(mid(m.x), mid(m.y)), base = wy(mid(m.x), mid(m.y));
    if (wary.some((w) => Math.hypot(w.x - m.x, w.y - m.y) < w.r)) continue;
    const seen = f.seen(home - 320, base - 220, home + 320, base + 160);
    const n = Math.max(1, Math.ceil(3 * Math.min(1, r.left / Math.max(1, r.full)))), running = m.moving > 0;
    for (let i = 0; i < n; i++) {
      // each wanders a little on its own round the herd's place
      const a = hash(r.id, i, 1) * 6.3 + (f.still ? 0 : f.time * (0.05 + hash(r.id, i, 2) * 0.05));
      const X = home + Math.cos(a) * (20 + i * 105), Y = base + Math.sin(a) * (10 + i * 52);
      if (stood.some(([x, y]) => Math.hypot(x - X, (y - Y) * 2) < 190)) continue;
      stood.push([X, Y]);
      if (!seen) continue;
      const phase = (f.time * 0.17 + hash(r.id, i, 3)) % 1, grazing = phase < 0.6;
      const name = running ? 'leap' : i === 0 && !grazing ? 'buck' : grazing ? 'doe' : 'buck';
      const s = f.art.get(name), mirror = running ? m.tx - m.fx - (m.ty - m.fy) > 0 : -Math.sin(a) > 0;
      const hop = running && !f.still ? Math.abs(Math.sin(f.time * 9 + i)) * 26 : 0;
      shadow(f.g, X, Y, 1.3);
      f.items.push({ y: Y, draw: () => put(f.g, s, X, Y - hop, i ? 0.86 : 1, mirror) });
    }
    if (seen && hash(r.id, 9) < 0.35) {
      const X = home - 90, Y = base + 40, s = f.art.get('turkey');
      f.items.push({ y: Y, draw: () => put(f.g, s, X, Y) });
    }
  }
}
