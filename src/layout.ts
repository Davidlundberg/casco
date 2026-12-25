// The map. x east, z south (towards the camera and the sea), y up. 1 unit = about 1.5 m.
// Portrait phone: sea at the bottom, village in the middle, battlefield at the top.
import type { Lane, PlotKind, Post } from './types';

/** Two columns either side of the road: all ten and the stockade line fit one phone screen.
 *  A plot's yard is about 5.2 x 4.0. */
export const PLOTS: { id: string; kind: PlotKind; x: number; z: number; rot: number }[] = [
  { id: 'g1', kind: 'green', x: -5.2, z: 6.3, rot: 0.16 },
  { id: 'g2', kind: 'green', x: 5.1, z: 5.8, rot: -0.1 },
  { id: 'g3', kind: 'green', x: -4.9, z: 13.4, rot: -0.09 },
  { id: 'g4', kind: 'green', x: -5, z: -1.1, rot: 0.1 },
  { id: 'g5', kind: 'green', x: 5.2, z: -1.6, rot: -0.15 },
  { id: 'f1', kind: 'field', x: -5.4, z: -11.2, rot: 0.07 },
  { id: 'f2', kind: 'field', x: 5.3, z: -10.8, rot: -0.06 },
  { id: 's1', kind: 'stream', x: 4.9, z: 13, rot: -0.14 },
  { id: 'w1', kind: 'shore', x: -5.3, z: 21.3, rot: 0.04 },
  { id: 'w2', kind: 'shore', x: 5.3, z: 21.7, rot: -0.05 },
];
export const SHORE_Z = 25.2;
/** centreline of the stream, north to south, passes the saw mill and ends in the sea */
export const STREAM: [number, number][] = [[24, -60], [20, -40], [16, -20], [13, -7], [11, 3], [9.5, 10], [9.5, 16], [10.2, 22], [10.2, 33]];
export const ROAD: [number, number][] = [[1, -60], [0, -44], [1, -30], [0, -20], [-0.4, -10], [0.1, -2], [-0.2, 6], [0.2, 14], [-0.2, 22]];
/** a square-cornered ring (superellipse of power n) round the house lots and the mill */
export const STOCKADE = { cx: 0, cz: 5.4, rx: 8.55, rz: 11.8, n: 7, /** how far the east side draws in at the saw mill */ mill: 0.35, gate: Math.PI * 1.5 /* north, on the road */ };
export const POSTS: Record<Lane, Record<Post, { x: number; z: number }>> = {
  wall: { forward: { x: -9, z: -21 }, rear: { x: -7.5, z: -4 } },
  road: { forward: { x: 0, z: -22 }, rear: { x: -0.5, z: -6 } },
  woods: { forward: { x: 9, z: -21 }, rear: { x: 7, z: -4 } },
};
/** places a band stops to fire from, far to near; the last is the assault jump-off.
 *  Lanes sit close together so men are big enough to read on a phone. */
export const COVER: Record<Lane, { x: number; z: number }[]> = {
  wall: [{ x: -10.5, z: -50 }, { x: -8.5, z: -42 }, { x: -10, z: -34 }, { x: -8.5, z: -28 }],
  road: [{ x: 1.5, z: -52 }, { x: -1, z: -43 }, { x: 1, z: -35 }, { x: 0, z: -29 }],
  woods: [{ x: 9.5, z: -50 }, { x: 10.5, z: -42 }, { x: 8, z: -34 }, { x: 10, z: -28 }],
};
