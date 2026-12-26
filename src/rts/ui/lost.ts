/** After a lost fight: why, as far as the last moments of it showed, and what to do. */
import type { Game } from '../types';
import { hostile } from './words';

export function createLost() {
  let last: { ours: number; theirs: number; powder: number; dug: boolean } | null = null;
  let why = '';
  return {
    /** remember how the fight stood while it was going on */
    watch(g: Game) {
      const ours = g.companies.filter((c) => c.side === 'town' && c.men > 0 && (c.doing === 'fight' || c.doing === 'charge'));
      if (!ours.length) return;
      const near = g.companies.filter((c) => hostile(c) && c.men > 0 && ours.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < 14));
      if (!near.length) return;
      const sum = (l: { men: number }[]) => Math.ceil(l.reduce((n, c) => n + c.men, 0));
      // the fullest sight of the fight is the telling one
      if (!last || sum(near) + sum(ours) >= last.theirs + last.ours) last = { ours: sum(ours), theirs: sum(near), powder: g.stores.powder, dug: ours.some((c) => g.buildings.some((b) => b.type === 'breastwork' && Math.hypot(b.x - c.x, b.y - c.y) < 4)) };
    },
    /** the words for a fight just lost */
    say(g: Game, reason: string): string {
      const f = last;
      last = null;
      const advice = !f || reason.startsWith('They got through') ? 'Have a company waiting where they come.'
        : g.stores.powder < 1 || f.powder < 1 ? 'Your powder ran out. Get more before you fight again.'
          : f.theirs > f.ours ? `They had more men, ${f.theirs} against your ${f.ours}. Bring a second company.`
            : !f.dug ? 'Your men fought in the open. Press Dig in before they arrive, then Volley.'
              : 'Press Volley as soon as it is ready, and Fall back before the men break.';
      why = `${reason} ${advice}`.trim();
      return why;
    },
    get why() { return why; },
    reset() { last = null; why = ''; },
  };
}
