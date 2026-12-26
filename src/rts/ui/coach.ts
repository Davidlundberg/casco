/** At most four one-line hints for the first minutes. They point, never cover a key, and can be put away for good. */
import { btn, h, setText } from '../../ui/dom';
import { art } from './icons';
import type { Ctx } from './ctx';
import type { Hud } from './hud';
import { savePrefs } from './store';

type Id = 'goal' | 'store' | 'order' | 'look';
const HINTS: { id: Id; text: string }[] = [
  { id: 'goal', text: 'Tap the goal line to do the next job.' },
  { id: 'store', text: 'Tap Timber to add or remove hands.' },
  { id: 'order', text: 'Tap a villager, then a tree or bush.' },
  { id: 'look', text: 'Drag to look around.' },
];

export function createCoach(ctx: Ctx, hud: Hud) {
  const words = h('p', {});
  const bubble = h('div', { class: 'r-coach linen' }, h('i', { class: 'r-arrow' }), words,
    btn(art('close'), () => { ctx.prefs.hintsOff = true; savePrefs(ctx.prefs); el.hidden = true; }, { class: 'r-x', 'aria-label': 'No more hints' }));
  const el = h('div', { class: 'r-coachbox', hidden: true }, bubble);
  let wait = 2;

  function target(id: Id): { x: number; y: number } | null {
    const box = el.parentElement!.getBoundingClientRect();
    const of = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2 - box.left, y: r.bottom - box.top }; };
    if (id === 'goal') return of(hud.ribbon);
    if (id === 'store') return of(hud.plaque.timber);
    if (id === 'look') return { x: box.width / 2, y: box.height * 0.6 };
    const spots = ctx.g.villagers.map((v) => ctx.view.toScreen(v))
      .filter((p) => p.x > 30 && p.x < box.width - 30 && p.y > 190 && p.y < box.height - 210);
    return spots[0] ? { x: spots[0].x, y: spots[0].y + 6 } : null;
  }

  return {
    el,
    done(id: Id) {
      if (ctx.prefs.hints.includes(id)) return;
      ctx.prefs.hints.push(id);
      savePrefs(ctx.prefs);
      el.hidden = true;
      wait = 4;
    },
    update(dt: number, quiet: boolean) {
      const next = HINTS.find((x) => !ctx.prefs.hints.includes(x.id));
      if (ctx.prefs.hintsOff || !next || quiet) { el.hidden = true; return; }
      if ((wait -= dt) > 0) { el.hidden = true; return; }
      const at = target(next.id);
      el.hidden = !at;
      if (!at) return;
      setText(words, next.text);
      const width = el.parentElement!.clientWidth;
      const half = Math.min(150, width / 2 - 8);
      const cx = Math.min(width - half - 8, Math.max(half + 8, at.x));
      bubble.style.left = `${cx - half}px`;
      bubble.style.width = `${half * 2}px`;
      // never over the goal chip or the chapter line: under the whole top bar, and no arrow if that is far off
      const clear = hud.top.getBoundingClientRect().bottom - el.parentElement!.getBoundingClientRect().top;
      const top = Math.max(at.y, clear) + 10;
      bubble.style.top = `${top}px`;
      bubble.classList.toggle('far', top - at.y > 30);
      bubble.style.setProperty('--arrow', `${Math.min(half * 2 - 24, Math.max(24, at.x - cx + half))}px`);
    },
  };
}
