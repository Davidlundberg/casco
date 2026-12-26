import { MAP as DECLARED, type P } from '../types';

/** Tiles along a side. Taken from the game in play, and the only place the view learns it. */
export let MAP: number = DECLARED;
export const setMap = (n: number) => { MAP = n; };
export const tileAt = <T>(a: ArrayLike<T>, x: number, y: number): T | undefined => (x >= 0 && y >= 0 && x < MAP && y < MAP ? a[Math.floor(y) * MAP + Math.floor(x)] : undefined);

export const HW = 48, HH = 24;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Tile point to world art pixels, and back. */
export const wx = (x: number, y: number) => (x - y) * HW;
export const wy = (x: number, y: number) => (x + y) * HH;
export const untile = (X: number, Y: number): P => ({ x: (X / HW + Y / HH) / 2, y: (Y / HH - X / HW) / 2 });

/** Deterministic 0..1 from whole numbers: decoration must not move between frames or loads. */
export function hash(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647 - 56);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Value noise in -1..1, continuous, so neighbouring ground chunks agree. */
export function noise(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}
/** Trees, bushes and shoals are given by their tile; stand them in the middle of it. */
export const mid = (v: number) => (Number.isInteger(v) ? v + 0.5 : v);
export const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP && y < MAP;

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}
/** Swap a small painted canvas for a bitmap once it is ready: Chromium uploads a small canvas again on every draw. */
export function fix(c: HTMLCanvasElement, use: (b: ImageBitmap) => void): void { void createImageBitmap(c).then(use); }
let lift: (x: number, y: number) => number = () => 0;
export const setLift = (f: (x: number, y: number) => number): void => { lift = f; };
/** where something standing on a tile is drawn: raised if the tile is on a hill */
export const wyl = (x: number, y: number): number => wy(x, y) - lift(x, y);
export function context(c: HTMLCanvasElement, opts?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D {
  const g = c.getContext('2d', opts);
  if (!g) throw new Error('2d canvas unavailable');
  return g;
}
