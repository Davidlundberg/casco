import type { Game, ViewState } from '../types';
import type { Art, Sprite } from './atlas';
import type { Camera } from './camera';
import type { Effects } from './effects';
import { tileAt } from './math';
import type { Motion } from './motion';

/** Something that stands up: drawn in order of y, the screen depth of its foot. */
export interface Item { y: number; draw(): void }

export interface Frame {
  g: CanvasRenderingContext2D;
  game: Game;
  art: Art;
  cam: Camera;
  motion: Motion;
  fx: Effects;
  /** seconds of picture time (stops when paused) and the step since the last frame */
  time: number;
  dt: number;
  ui: ViewState;
  /** the player asked for less movement */
  still: boolean;
  items: Item[];
  /** soldiers who get a moonlit edge once the night is laid over the picture */
  rims: { s: Sprite; x: number; y: number; k: number; mirror: boolean }[];
  /** where people stand, so that trees in front of them can thin */
  folk: { x: number; y: number }[];
  /** the device cannot keep up: leave out the small things */
  lite: boolean;
  /** is a world rect on screen */
  seen(x0: number, y0: number, x1: number, y1: number): boolean;
}
export const seenAt = (game: Game, x: number, y: number): number => tileAt(game.seen, x, y) ?? 0;
