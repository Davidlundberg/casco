/** Difficulty changes only the foes' numbers, aim and timing. */
import type { Difficulty, Game } from '../types';
import { asG, type G } from './state';

/**
 * `burn` stretches the time a building takes to burn and `warn` the warning of an attack, `spare` is how many more bands
 * may get through before a battle is lost, and with `storm` they make for the meeting house once they have burned one.
 */
const HARD: Record<Difficulty, { men: number; aim: number; wait: number; burn: number; warn: number; spare: number; watch: number; storm: boolean }> = {
  easy: { men: 0.6, aim: 0.65, wait: 1.4, burn: 3, warn: 2, spare: 2, watch: 18, storm: false },
  fair: { men: 0.93, aim: 0.92, wait: 1, burn: 2.5, warn: 2, spare: 0, watch: 16, storm: false },
  hard: { men: 1.11, aim: 1.07, wait: 0.9, burn: 1.8, warn: 1.5, spare: 0, watch: 11, storm: true },
};
export const hardness = (g: G) => HARD[g.difficulty ?? 'fair'];
export function setDifficulty(game: Game, to: Difficulty): void { asG(game).difficulty = to; }
