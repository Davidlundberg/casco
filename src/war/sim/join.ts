/** A turn is told in a dozen beats at most: plain words and town changes are joined first. */
import type { Beat } from '../types';

export const TURN_BEATS = 12;

function pair(a: Beat, b: Beat): Beat | null {
  const text = `${a.text} ${b.text}`;
  if (a.kind === 'word' && b.kind === 'word') return { ...a, text };
  if (a.kind === 'town' && b.kind === 'town' && a.town === b.town) return { ...b, from: a.from, text };
  if (a.kind === 'stores' && b.kind === 'stores') {
    return { kind: 'stores', coin: a.coin + b.coin, powder: a.powder + b.powder, influence: a.influence + b.influence, men: a.men + b.men, text };
  }
  if (b.kind === 'word' && a.kind !== 'meter') return { ...a, text };
  return null;
}

export function join(beats: Beat[]): Beat[] {
  const out = beats.slice();
  while (out.length > TURN_BEATS) {
    let best = -1, cost = Infinity, merged: Beat | null = null;
    for (let i = 0; i + 1 < out.length; i++) {
      const m = pair(out[i]!, out[i + 1]!);
      if (m && m.text.length < cost) { best = i; cost = m.text.length; merged = m; }
    }
    if (best < 0) break;
    out.splice(best, 2, merged!);
  }
  return out;
}
