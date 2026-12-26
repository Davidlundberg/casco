/** Chapters: the opening card, the closing card (a good place to stop) and the chronicle of what is done. */
import type { ChapterView } from '../types';
import { btn, h } from '../../ui/dom';
import { settled } from './sheets';
import { openChapters, stepList } from './steps';
import type { Ctx } from './ctx';

const openNow = (list: ChapterView[]) => list.filter((c) => c.open && !c.done);
/** the chapter to name on the title screen */
export const currentChapter = (ctx: Ctx): ChapterView | null => openNow(ctx.sim.chapters(ctx.g))[0] ?? null;

/** notices chapters that open or finish; each is told once. The story's choice comes later, as the rules' own card. */
export function createChapters(ctx: Ctx) {
  let opened = new Set<string>();
  let done = new Set<string>();

  function reset() {
    // a game just begun still owes its opening card; a loaded one does not
    const begun = ctx.g.time > 0;
    done = new Set(Object.keys(ctx.g.chapters.done));
    opened = new Set(begun ? Object.keys(ctx.g.chapters.open) : []);
  }

  /** the card that is due, if any */
  function due(stop: () => void): (() => void) | null {
    const all = ctx.sim.chapters(ctx.g);
    const finished = all.find((c) => ctx.g.chapters.done[c.id] !== undefined && !done.has(c.id));
    if (finished) {
      return () => {
        done.add(finished.id);
        const next = openNow(all);
        for (const n of next) opened.add(n.id);
        closingCard(ctx, finished, next, stop);
      };
    }
    const fresh = openNow(all).filter((c) => !opened.has(c.id));
    if (!fresh.length) return null;
    return () => { for (const c of fresh) opened.add(c.id); openingCard(ctx, fresh); };
  }
  return { reset, due };
}

const aims = (list: ChapterView[]) => h('ul', { class: 'r-next-list' }, ...list.map((c) => h('li', {}, h('strong', {}, c.title), h('span', {}, c.aim))));

function openingCard(ctx: Ctx, list: ChapterView[]) {
  const ok = settled();
  const [first, ...more] = list;
  const close = ctx.modals.show(first.title, [
    h('p', { class: 'r-date' }, first.date), h('h2', {}, first.title), h('p', { class: 'r-center' }, first.body),
    // a story, not a list of chores: the first thing to do, and how much lies behind it
    h('p', { class: 'r-label2' }, first.aim),
    ...(first.steps.length > 1 ? [h('p', { class: 'r-center' }, `${first.steps.length - 1} more to come`)] : []),
    ...(more.length ? [h('p', { class: 'r-label2' }, 'Also open'), aims(more)] : []),
    btn('Begin', () => { if (ok()) close(); }, { class: 'key brass' }),
  ], 'r-sheet r-plain');
}

function closingCard(ctx: Ctx, c: ChapterView, next: ChapterView[], stop: () => void) {
  const ok = settled();
  const key = (label: string, cls: string, then?: () => void) => btn(label, () => { if (ok()) { close(); then?.(); } }, { class: `key ${cls}` });
  const close = ctx.modals.show(`${c.title}: finished`, [
    h('p', { class: 'r-date' }, `${c.date}. Chapter finished`), h('h2', {}, c.title),
    h('p', { class: 'r-center' }, c.won ?? `Done: ${c.aim}`),
    ...(next.length ? [h('p', { class: 'r-label2' }, 'Open next'), aims(next)] : []),
    h('p', { class: 'r-center' }, 'Your town is saved. This is a good place to stop.'),
    key('Carry on', 'brass'),
    key('Stop here', 'wood', stop),
  ], 'r-sheet r-plain');
}

export function chronicleSheet(ctx: Ctx) {
  const { g, sim } = ctx;
  const when = g.chapters.done;
  const finished = sim.chapters(g).filter((c) => when[c.id] !== undefined).sort((a, b) => when[a.id] - when[b.id]);
  const choices = Object.entries(g.eventsDone).flatMap(([id, n]) => {
    const e = sim.EVENTS[id];
    return e?.choices[n] ? [h('p', {}, h('strong', {}, `${e.title}. `), e.choices[n].label)] : [];
  });
  const close = ctx.modals.show('Chronicle', [
    h('h2', {}, 'Chronicle'),
    ...openChapters(ctx).map((c) => h('section', { class: 'r-entry' }, h('p', {}, h('strong', {}, c.title), ` ${c.date}, under way`), stepList(c))),
    ...(finished.length ? finished.map((c) => h('section', { class: 'r-entry' }, h('p', {}, h('strong', {}, c.title), ` ${c.date}`), h('p', {}, c.won ?? c.aim)))
      : [h('p', { class: 'r-center' }, 'No chapter is finished yet.')]),
    ...(choices.length ? [h('p', { class: 'r-label2' }, 'Your choices'), ...choices] : []),
    btn('Done', () => close(), { class: 'key brass' }),
  ], 'r-sheet r-plain');
}
