import type { Company, Game, P } from '../types';

/** shooting, closing, or charging: a company that stands and fires is still 'hold' to the rules */
export const fighting = (c: Company): boolean => c.men >= 1 && (c.doing === 'fight' || c.doing === 'charge' || c.sinceShot < 9);

/** The middle of the biggest fight the town has a hand in, or null when all is quiet. */
export function fightAt(game: Game): P | null {
  const ours = game.companies.filter((c) => c.side === 'town' && fighting(c));
  if (!ours.length) return null;
  const near = (a: P) => game.companies.filter((c) => c.men >= 1 && Math.hypot(c.x - a.x, c.y - a.y) < 9);
  const best = ours.map((c) => near(c)).sort((a, b) => b.length - a.length)[0]!;
  return { x: best.reduce((n, c) => n + c.x, 0) / best.length, y: best.reduce((n, c) => n + c.y, 0) / best.length };
}
