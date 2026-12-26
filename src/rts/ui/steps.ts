/** The chapter line under the goal chip, and the sheet that lists every open chapter's steps in order. */
import type { ChapterView } from '../types';
import { btn, h, setAttr, setText } from '../../ui/dom';
import type { Ctx } from './ctx';

export const openChapters = (ctx: Ctx): ChapterView[] => ctx.sim.chapters(ctx.g).filter((c) => c.open && !c.done);

export function stepList(c: ChapterView): HTMLElement {
  const now = c.steps.findIndex((s) => !s.done);
  return h('ol', { class: 'r-steps' }, ...c.steps.map((s, i) => h('li', { class: s.done ? 'done' : i === now ? 'now' : '' }, s.done ? `${s.text} (done)` : i === now ? `${s.text} (now)` : s.text)));
}

export function stepsSheet(ctx: Ctx) {
  const list = openChapters(ctx);
  const close = ctx.modals.show('Chapters', [
    h('h2', {}, 'What the chapters ask'),
    ...list.map((c) => h('section', { class: 'r-entry' }, h('p', {}, h('strong', {}, c.title), ` ${c.date}`), stepList(c))),
    btn('Done', () => close(), { class: 'key brass' }),
  ], 'r-sheet r-plain');
}

/** which chapter the goal line is on and how far; the goal line itself says the step */
export function createChapterLine(ctx: Ctx) {
  const words = h('span', {});
  const el = btn(words, () => stepsSheet(ctx), { class: 'r-chapline wood', hidden: true });
  return {
    el,
    update() {
      const c = openChapters(ctx)[0];
      el.hidden = !c;
      if (!c) return;
      const at = c.steps.findIndex((s) => !s.done);
      const text = c.steps.length > 1 ? `${c.title}, ${at + 1} of ${c.steps.length}` : c.title;
      if (words.textContent !== text) { setText(words, text); setAttr(el, 'aria-label', `${text}. See all the steps`); }
    },
  };
}
