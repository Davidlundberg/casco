/** Four endings, each pointing on to the next part of the war. */
import type { Ending, War } from '../types';
import { nameOf, garrison, hid, LAST, ourMen, ourTowns } from './lib';

export function ending(w: War): Ending | null {
  const towns = ourTowns(w).length, men = ourMen(w), h = hid(w);
  const last = w.season.n >= LAST;
  const free = !garrison(w);
  const numbers = `${towns} towns stand with you, with ${men} men under arms. ${h.lost} men were lost on the way.`;
  const make = (id: Ending['id'], title: string, text: string, next: string): Ending => ({ id, title, text, next });
  const broken = w.war && w.season.n >= 3 && (towns <= 3 || men < 700 || (last && !free && (towns <= 5 || men < 1500)));
  if (broken) return make('broken', 'The cause is broken', `The companies scatter and the towns make their peace. ${numbers}`, 'Others must carry it on, from New York and the south.');
  if (!last) return null;
  if (!free) return make('siege', 'The siege goes on', `Boston is still shut, and still theirs. ${numbers}`, 'Another summer before Boston, with the whole continent watching.');
  const port = w.armies.find((a) => a.id === 'landing');
  const why = [
    port && `${nameOf(port.at)} is in their hands`,
    towns < 8 && `only ${towns} towns stand with you`,
    men < 2500 && `the army is down to ${men} men`,
    h.lost > 900 && 'it cost many lives',
  ].filter((x): x is string => !!x);
  const next = h.freed === 'storm' ? 'Howe is at sea with an army still whole. The war follows him.' : 'New York is next, and the army must be ready.';
  if (!why.length) return make('free', 'Boston is free', `The town is yours and the cause is strong. ${numbers}`, next);
  return make('dear', 'Boston, at a price', `The town is yours, but it is a hard peace: ${why.join(', and ')}. ${numbers}`, next);
}
