/** A season is told in nine beats at most: linked ones are joined, the first and last kept whole where they can be. */
import type { Beat, TownId } from '../types';

export const SEASON_BEATS = 9;
const RANK = { move: 5, ride: 4, built: 3, town: 2, stores: 1, word: 0 } as const;
const place = (b: Beat): TownId | undefined => (b.kind === 'move' || b.kind === 'ride' ? b.to : b.kind === 'stores' ? undefined : b.town);

function pair(a: Beat, b: Beat): Beat {
  const text = `${a.text} ${b.text}`;
  if (a.kind === 'stores' && b.kind === 'stores') return { kind: 'stores', coin: a.coin + b.coin, powder: a.powder + b.powder, men: a.men + b.men, text };
  if (a.kind === 'town' && b.kind === 'town' && a.town === b.town) return { ...b, from: a.from, text };
  return { ...(RANK[a.kind] >= RANK[b.kind] ? a : b), text };
}

export function join(beats: Beat[], cap: number): Beat[] {
  const out = beats.slice();
  while (out.length > Math.max(1, cap)) {
    let best = 0, cost = Infinity;
    for (let i = 0; i + 1 < out.length; i++) {
      const a = out[i]!, b = out[i + 1]!;
      const linked = place(a) !== undefined && place(a) === place(b);
      const c = a.text.length + b.text.length + (linked ? 0 : i === 0 || i + 2 === out.length ? 5000 : 1000);
      if (c < cost) { cost = c; best = i; }
    }
    out.splice(best, 2, pair(out[best]!, out[best + 1]!));
  }
  return out;
}
