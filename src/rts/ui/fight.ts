/**
 * A battle that starts. The map glides to it only if it is already in sight, or the player's last tap sent that
 * company there; otherwise it stays put and a line offers to go. Never while a panel is open or a building is placed.
 */
import type { Company, Game, P, Target } from '../types';
import { btn, h, setAttr, setText } from '../../ui/dom';
import { hostile } from './words';
import type { Ctx } from './ctx';

const fighting = (g: Game) => g.companies.filter((c) => c.side === 'town' && c.men > 0 && (c.doing === 'fight' || c.doing === 'charge'));

export function createFight(ctx: Ctx, busy: () => boolean, home: () => P) {
  let at: P | null = null;
  let glided = false;
  let quiet = 0;
  /** the company the last tap sent, until another tap */
  let sent: number | null = null;
  const words = h('span', {});
  const el = btn([words, h('span', { class: 'key brass r-look', 'aria-hidden': 'true' }, 'Look')], () => { if (at) ctx.show(at); el.hidden = true; }, { class: 'r-fight r-warn wood nails', hidden: true });

  function where(g: Game, p: P): string {
    const near = [...g.places.filter((q) => q.known), ...(g.posts ?? [])]
      .map((q) => ({ name: q.name, d: Math.hypot(q.x - p.x, q.y - p.y) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 12) return `Fighting at ${near.name}`;
    const h0 = home();
    return Math.hypot(h0.x - p.x, h0.y - p.y) < 24 ? 'Fighting at the town' : 'Fighting out in the country';
  }
  const seen = (p: P) => {
    const s = ctx.view.toScreen(p), w = window.innerWidth, hgt = window.innerHeight;
    return s.x > 16 && s.x < Math.min(w, 480) - 16 && s.y > 180 && s.y < hgt - 140;
  };
  /** between the company and the nearest of those it is fighting */
  function spot(g: Game, c: Company): P {
    const foe = g.companies.filter((q) => hostile(q) && q.men > 0).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
    return foe && Math.hypot(foe.x - c.x, foe.y - c.y) < 16 ? { x: (foe.x + c.x) / 2, y: (foe.y + c.y) / 2 } : { x: c.x, y: c.y };
  }

  return {
    el,
    tapped() { sent = null; },
    ordered(who: Target['kind'], id: number) { if (who === 'company') sent = id; },
    reset() { at = null; glided = false; quiet = 0; sent = null; el.hidden = true; },
    update(g: Game, dt: number) {
      const list = fighting(g);
      if (!list.length) {
        el.hidden = true;
        // a lull is not the end of a battle
        if ((quiet += dt) > 10) glided = false;
        return;
      }
      quiet = 0;
      const mine = list.find((c) => c.id === sent) ?? list.find((c) => seen(c)) ?? list[0];
      at = spot(g, mine);
      const here = seen(at), asked = mine.id === sent;
      if (!glided && !busy() && (here || asked)) { glided = true; ctx.view.frameFight?.(g); }
      el.hidden = busy() || here || asked;
      if (!el.hidden) { const text = where(g, at); if (words.textContent !== text) { setText(words, text); setAttr(el, 'aria-label', `${text}. Look there`); } }
    },
  };
}
