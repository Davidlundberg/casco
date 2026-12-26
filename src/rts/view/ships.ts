import type { Ship } from '../types';
import { box, put } from './atlas';
import type { Frame } from './frame';
import { tileAt, wx, wy } from './math';

/** sprite, size, and whether it is painted heading down to the left rather than the right */
export const HULLS: Record<Ship['kind'], [string, number, boolean]> = {
  sloopofwar: ['sloopofwar', 1, false], frigate: ['frigate', 1.05, true], privateer: ['sloop', 1, false], boat: ['longboat', 1, false], fisher: ['fisher', 1, false], brig: ['brig', 1, true],
};

export function ships(f: Frame): void {
  const g = f.g;
  for (const s of f.game.ships) {
    const m = f.motion.at(-s.id, s.x, s.y, f.dt);
    if (s.side === 'foe' && (tileAt(f.game.seen, s.x, s.y) ?? 0) < 2) continue;
    // in the war the town's boats are whaleboats
    const war = s.side === 'town' && (s.kind === 'boat' || (s.kind === 'fisher' && f.game.age >= 4));
    const [name, size, leftward] = war ? ['whaleboat', 1, false] as const : HULLS[s.kind];
    const X = wx(m.x, m.y), Y = wy(m.x, m.y), sprite = f.art.get(name);
    if (!f.seen(X - 300, Y - 460, X + 300, Y + 110)) continue;
    const mirror = (s.fx - s.fy < 0) !== leftward, b = box(sprite, X, Y, size, mirror);
    const bob = f.still ? 0 : Math.sin(f.time * 1.6 + s.id) * 3, lean = (s.fx - s.fy < 0 ? -0.46 : 0.46);
    const w = b.w * 0.36;
    g.fillStyle = 'rgba(5,14,24,0.4)';
    g.beginPath(); g.ellipse(X, Y + 4, w, w * 0.3, lean, 0, 7); g.fill();
    g.strokeStyle = 'rgba(226,238,236,0.45)'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(X, Y + 2 + bob * 0.3, w * 1.06, w * 0.33, lean, 0.2, 2.9); g.stroke();
    if (m.moving > 0) {
      const len = Math.hypot(s.fx - s.fy, (s.fx + s.fy) / 2) || 1, dx = (s.fx - s.fy) / len, dy = (s.fx + s.fy) / 2 / len;
      for (let i = 1; i < 6; i++) {
        const t = i * w * 0.34 + w * 0.6, spread = i * 7 + Math.sin(f.time * 5 + i) * 3;
        g.fillStyle = `rgba(226,238,236,${0.3 - i * 0.045})`;
        for (const side of [-1, 1]) { g.beginPath(); g.ellipse(X - dx * t - dy * spread * side, Y - dy * t + dx * spread * side * 0.6, 14, 4, Math.atan2(dy, dx), 0, 7); g.fill(); }
      }
    }
    f.items.push({ y: Y + 10, draw: () => put(g, sprite, X, Y + bob, size, mirror) });
  }
}
