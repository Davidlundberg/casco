/** How an assault on Boston stands, in the terms the choice shows and the battle uses. */
import type { Army, War } from '../types';
import { armiesAt, colonyWith, fmt, garrison, oddsSays } from './lib';

export const lines = (w: War): Army[] => armiesAt(w, 'cambridge').concat(armiesAt(w, 'charlestown'));

export interface Odds { men: number; them: number; guns: number; need: number; prepared: boolean; words: string; good: boolean; why: string }

export function odds(w: War): Odds {
  const a = lines(w), men = a.reduce((n, x) => n + x.men, 0), them = (garrison(w)?.men ?? 0) + (w.armies.find((x) => x.id === 'column')?.men ?? 0);
  const drill = a.reduce((n, x) => n + x.drill * x.men, 0) / Math.max(1, men);
  const ratio = men / Math.max(1, them);
  const lack = [ratio < 1.5 && 'too few men', drill < 40 && 'men undrilled', w.stores.powder < 4 && 'little powder', colonyWith(w) < 6 && 'fewer than 6 colonies behind you'].filter((x): x is string => !!x);
  const need = Math.ceil((them * 1.5) / 100) * 100, guns = a.reduce((n, x) => n + x.guns, 0), prepared = !lack.length;
  // three to one carries the works whatever else is lacking
  const good = prepared || ratio >= 3;
  const words = good ? 'A fair chance' : ratio >= 1.2 && lack.length < 2 ? `A hard fight: ${lack[0]}` : `Against the odds: ${lack[0]}`;
  const wall = garrison(w)?.dug ? 'They are dug in behind works.' : 'They hold the town.';
  const why = good ? oddsSays(men, them)
    : men < need ? `${wall} You need about ${fmt(need)} men or 8 guns. You have ${fmt(men)} and ${guns}.`
    : `${wall} ${drill < 40 ? `Your men are drilled to ${Math.round(drill)}; they need 40.` : w.stores.powder < 4 ? `You need 4 powder. You have ${w.stores.powder}.` : `You need 6 colonies with you. You have ${colonyWith(w)}.`}`;
  return { men, them, guns, need, prepared, words, good, why };
}
