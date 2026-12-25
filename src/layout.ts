// The map. x east, z south (towards the camera and the sea), y up. 1 unit = about 1.5 m.
// Portrait phone: sea at the bottom, village in the middle, battlefield at the top.
import type { Lane, PlotKind, Post } from './types';

export const PLOTS: { id: string; kind: PlotKind; x: number; z: number; rot: number }[] = [
  { id: 'g1', kind: 'green', x: -8, z: 15, rot: 0.5 },
  { id: 'g2', kind: 'green', x: 1, z: 9, rot: 0 },
  { id: 'g3', kind: 'green', x: 6, z: 17, rot: -0.4 },
  { id: 'g4', kind: 'green', x: -10, z: 4, rot: 0.6 },
  { id: 'g5', kind: 'green', x: 5, z: -1, rot: -0.3 },
  { id: 'f1', kind: 'field', x: -11, z: -10, rot: 0.1 },
  { id: 'f2', kind: 'field', x: 7, z: -11, rot: -0.1 },
  { id: 's1', kind: 'stream', x: 14.5, z: 8, rot: -1.2 },
  { id: 'w1', kind: 'shore', x: -9, z: 27, rot: 0 },
  { id: 'w2', kind: 'shore', x: 5, z: 28, rot: 0 },
];
export const SHORE_Z = 31;
/** centreline of the stream, north to south, ends in the sea */
export const STREAM: [number, number][] = [[24, -60], [21, -40], [19, -20], [18, -4], [17, 8], [15, 20], [14, 33]];
export const ROAD: [number, number][] = [[1, -60], [0, -44], [1, -30], [0, -20], [-1, -9], [-2, 2], [-3, 10], [-2, 20], [-2, 30]];
export const STOCKADE = { cx: -1.5, cz: 8.5, rx: 14.5, rz: 15, gate: Math.PI * 1.5 /* north, on the road */ };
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
