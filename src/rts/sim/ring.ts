/** The palisade's pieces. */
import type { RingPiece } from '../types';
import { RING_DEF } from './balance';
import { isGate, onRing, RING } from './world';

export function ringPieces(): RingPiece[] {
  const out: RingPiece[] = [];
  for (let y = RING.y0; y <= RING.y1; y++) {
    for (let x = RING.x0; x <= RING.x1; x++) {
      if (!onRing(x, y)) continue;
      const corner = (x === RING.x0 || x === RING.x1) && (y === RING.y0 || y === RING.y1);
      const kind = isGate(x, y) ? 'gate' : corner ? 'corner' : 'wall';
      const max = kind === 'gate' ? RING_DEF.gateHp : RING_DEF.wallHp;
      // the west gate sits in a wall that runs along y
      const along = y === RING.y0 || y === RING.y1 ? 'x' : 'y';
      out.push({ x: x + 0.5, y: y + 0.5, along, kind, hp: 0, maxHp: max });
      if (!corner) continue;
      // the picture draws a corner as a post, so each gets an arm along both sides to close the gap to its neighbours
      const inX = x === RING.x0 ? 0.125 : -0.125, inY = y === RING.y0 ? 0.125 : -0.125;
      out.push({ x: x + 0.5 + inX, y: y + 0.5, along: 'x', kind: 'wall', hp: 0, maxHp: max });
      out.push({ x: x + 0.5, y: y + 0.5 + inY, along: 'y', kind: 'wall', hp: 0, maxHp: max });
    }
  }
  return out;
}
