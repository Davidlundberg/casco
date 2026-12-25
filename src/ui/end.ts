import type { BattleState } from '../types';
import { painting } from './art';
import { btn, h } from './dom';
import type { Ctx, Screen } from './ctx';
import type { Modals } from './modal';

export function lossScreen(ctx: Ctx, b: BattleState, burned: string[], onBack: () => void): Screen {
  const el = h('div', { class: 'screen end' },
    h('div', { class: 'frame wood nails' }, painting('loss'), h('div', { class: 'leaf linen' },
      h('h1', {}, 'The village is raided'),
      h('p', {}, b.over?.reason ?? 'The line did not hold.'),
      h('h2', {}, 'What burned'),
      burned.length ? h('ul', {}, ...burned.map((n) => h('li', {}, n))) : h('p', {}, 'No building was lost to fire.'),
      h('h2', {}, 'What is next'),
      h('p', {}, 'Your companies come home. Damaged buildings earn nothing until repaired. You can call the muster again after a season, and the raid will be no larger.'),
      h('div', { class: 'actions' }, btn('Back to the village', onBack, { class: 'key brass' })))));
  void ctx;
  return { el, update() {} };
}

export function victoryScreen(ctx: Ctx, modals: Modals, on: { keep(): void; startOver(): void }): Screen {
  const { s, sim } = ctx;
  const counts = new Map<string, number>();
  for (const p of s.plots) {
    const bd = p.building;
    if (!bd) continue;
    const n = sim.BUILDINGS[bd.type].levels[bd.level].name.toLowerCase() + (bd.damaged ? ' (damaged)' : '');
    counts.set(n, (counts.get(n) ?? 0) + 1);
  }
  if (s.stockade.level) counts.set(s.stockade.level === 2 ? 'stockade with gate and flankers' : 'stockade', 1);
  const built = list([...counts].map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)));
  const captains = list(s.companies.map((c) => c.captain));
  const choices = s.seenEvents.flatMap((id) => {
    const e = sim.EVENTS[id]; const c = s.flags[`choice_${id}`] as 0 | 1 | undefined;
    return e && c !== undefined ? [h('li', {}, h('span', {}, h('strong', {}, `${e.title}. `), e.choices[c].result))] : [];
  });
  const el = h('div', { class: 'screen end' },
    h('div', { class: 'frame wood nails' }, painting('win'), h('div', { class: 'leaf linen' },
      h('h1', {}, 'The village holds'),
      h('p', {}, `The raiders have gone north. It is ${sim.calendar(s).year}, and your people are still here.`),
      h('p', {}, h('strong', {}, 'Your village: '), `${built}.`),
      h('p', {}, h('strong', {}, 'Holding the line: '), `${captains}.`),
      h('div', { class: 'actions' }, btn('Keep building', on.keep, { class: 'key brass' })),
      ...(choices.length ? [h('h2', {}, 'What your choices led to'), h('ul', {}, ...choices)] : []),
      h('div', { class: 'next' }, h('h2', {}, '1765: the port'), h('p', {}, 'The next age is not built yet.')),
      h('div', { class: 'col' },
        btn('Start over', () => modals.confirm('Start over?', 'This village is deleted and a new one begins in spring 1754.', 'Start over', on.startOver), { class: 'key wood' })),
      h('p', { class: 'dateline' }, 'The village, its people and its raid are fictional. The war around them was real.'))));
  return { el, update() {} };
}

const list = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] ?? '');
