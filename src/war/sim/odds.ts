/** How an assault on Boston stands, in the terms the choice shows and the battle uses. */
import type { Army, War } from '../types';
import { armiesAt, garrison } from './lib';

export const lines = (w: War): Army[] => armiesAt(w, 'cambridge').concat(armiesAt(w, 'charlestown'));

export interface Odds { men: number; them: number; prepared: boolean; words: string }

export function odds(w: War): Odds {
  const a = lines(w), men = a.reduce((n, x) => n + x.men, 0), them = garrison(w)?.men ?? 0;
  const drill = a.reduce((n, x) => n + x.drill * x.men, 0) / Math.max(1, men);
  const ratio = men / Math.max(1, them);
  const lack = [
    ratio < 1.6 && 'too few men', drill < 45 && 'men undrilled', w.stores.powder < 6 && 'little powder',
    w.season.name !== 'Winter' && a.reduce((n, x) => n + x.guns, 0) < 6 && 'no ice or guns',
  ].filter((x): x is string => !!x);
  const words = !lack.length ? 'A fair chance' : ratio >= 1.25 && lack.length < 3 ? `A hard fight: ${lack[0]}` : `Against the odds: ${lack[0]}`;
  return { men, them, prepared: !lack.length, words };
}
