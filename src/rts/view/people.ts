import type { Villager } from '../types';
import { put } from './atlas';
import { seenAt, type Frame } from './frame';
import { hash, wx, wyl as wy } from './math';

/** Sheet row and mirroring for a direction given in tiles. */
export function facing(fx: number, fy: number): { row: number; mirror: boolean; sx: number; sy: number } {
  const sx = fx - fy, sy = (fx + fy) / 2;
  if (!sx && !sy) return { row: 0, mirror: false, sx: 0, sy: 1 };
  const oct = (Math.round((Math.atan2(sy, sx) - Math.PI / 2) / (Math.PI / 4)) + 8) % 8;
  return { row: [0, 1, 2, 3, 4, 3, 2, 1][oct]!, mirror: oct >= 5, sx, sy };
}

export const WALK = [1, 2, 3, 2];

export function shadow(g: CanvasRenderingContext2D, x: number, y: number, k = 1): void {
  g.fillStyle = 'rgba(12,16,6,0.26)';
  g.beginPath(); g.ellipse(x + 9 * k, y + 2 * k, 17 * k, 6 * k, 0.12, 0, 7); g.fill();
  g.fillStyle = 'rgba(12,16,6,0.24)';
  g.beginPath(); g.ellipse(x + 1, y, 10 * k, 4.5 * k, 0, 0, 7); g.fill();
}

export function villagers(f: Frame): void {
  for (const v of f.game.villagers) {
    const m = f.motion.at(v.id, v.x, v.y, f.dt);
    if (v.pose === 'inside') continue;
    const X = wx(m.x, m.y), Y = wy(m.x, m.y);
    if (!f.seen(X - 60, Y - 90, X + 60, Y + 20)) continue;
    f.folk.push({ x: X, y: Y });
    shadow(f.g, X, Y);
    f.items.push({ y: Y, draw: () => villager(f, v, X, Y, m.moving > 0, m.travelled) });
  }
}

function villager(f: Frame, v: Villager, X: number, Y: number, moving: boolean, travelled: number): void {
  const who = v.woman ? 'woman' : f.game.age === 1 ? 'settler' : 'man', dir = facing(v.fx, v.fy), t = f.time + hash(v.id) * 7;
  let col = 0, bob = 0;
  const step = WALK[Math.floor(travelled * 5.5 + hash(v.id) * 4) % 4]!;
  if (moving || v.pose === 'walk' || v.pose === 'carry') {
    col = moving ? step : 0;
    // the carrying picture shows logs on a man's shoulder and a basket in a woman's arms
    if (v.carry > 0 && (v.carryKind === 'timber' && !v.woman || v.carryKind === 'food' && v.woman)) {
      col = 7; bob = moving ? Math.abs(Math.sin(travelled * 9)) * 2.5 : 0;
    }
  } else if (v.pose === 'chop') col = t % 1 < 0.55 ? 4 : 5;
  else if (v.pose === 'hammer') col = t % 0.7 < 0.4 ? 4 : 5;
  else if (v.pose === 'pick') col = t % 2.4 < 1.7 ? 6 : 0;
  let s = f.art.get(`${who}_${dir.row}_${col}`), mirror = dir.mirror;
  if (v.pose === 'hunt' && !moving && !v.woman) {
    const row = dir.sy < -0.45 * Math.abs(dir.sx) ? 3 : 2;
    mirror = (dir.sx > 0) !== (f.art.aim.militia![row] === 'R');
    s = f.art.get(`militia_${row}_${t % 3 < 2 ? 4 : 5}`);
  }
  put(f.g, s, X, Y - bob, 1, mirror);
  if (v.carry > 0 && col !== 7 && (moving || v.pose === 'carry') && v.carryKind) {
    const hx = X + (dir.mirror ? -9 : 9), hy = Y - 25;
    f.g.fillStyle = v.carryKind === 'coin' ? '#c79a3b' : v.carryKind === 'timber' ? '#8b6238' : '#a98f62';
    f.g.strokeStyle = '#2d1f10'; f.g.lineWidth = 1.5;
    f.g.beginPath(); f.g.ellipse(hx, hy, 7, 8, 0, 0, 7); f.g.fill(); f.g.stroke();
  }
}

/** Is a point in sight now (foes are only drawn then). */
export const inSight = (f: Frame, x: number, y: number) => seenAt(f.game, x, y) === 2;
