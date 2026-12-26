/** The spots an open chapter wants something done at: a tap on one sends whoever is chosen, or says who to choose. */
import type { Mark, P } from '../types';
import type { Ctx } from './ctx';

const REACH = 34;

export function markAt(ctx: Ctx, tile: P): Mark | null {
  const at = ctx.view.toScreen(tile);
  let best: Mark | null = null, d = REACH;
  for (const m of ctx.g.marks) {
    const p = ctx.view.toScreen(m.at);
    const far = Math.hypot(p.x - at.x, p.y - at.y);
    if (far <= d) { d = far; best = m; }
  }
  return best;
}

const byBoat = (m: Mark) => m.kind === 'fish' || m.kind === 'hide' || /^(brig|quay)/.test(m.id);

const who = (m: Mark) => (m.id.startsWith('gunpos') ? 'Tap a gun, then here.' : m.id.startsWith('ship') ? 'Guns set on the Heights drive her off.'
  : m.kind === 'danger' ? 'Send a company against it.' : byBoat(m) ? 'Tap one of your boats, then here.' : 'Tap a company or a townsman, then here.');

/** what to say when nobody is chosen */
export const markWords = (m: Mark) => (m.done ? `${m.text}: done.` : `${m.text}. ${who(m)}`);
