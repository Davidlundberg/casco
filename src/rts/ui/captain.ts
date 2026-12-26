/** A company's captain offers what the men may learn: two choices over a game. */
import type { Skill } from '../types';
import { btn, h } from '../../ui/dom';
import type { Ctx } from './ctx';

const SKILL: Record<Skill, [string, string]> = {
  marksmen: ['Marksmen', 'They shoot a quarter truer.'],
  pioneers: ['Pioneers', 'They dig and break gates twice as fast.'],
  lightmen: ['Light men', 'They march a quarter faster.'],
  bayonets: ['Bayonets', 'They are far deadlier hand to hand.'],
};

export function captainSheet(ctx: Ctx, id: number) {
  const c = ctx.g.companies.find((q) => q.id === id);
  if (!c?.choices?.length) return;
  const close = ctx.modals.show('Captain', [
    h('h2', {}, c.captain ?? c.name),
    ...c.choices.map((s) => btn([h('strong', {}, SKILL[s][0]), h('span', {}, SKILL[s][1])], () => {
      const ok = ctx.sim.skill(ctx.g, id, s);
      ctx.toast(ok ? `${SKILL[s][0]}: they set to it.` : 'Not just now.', ok ? 'good' : 'bad');
      close(); ctx.refresh();
    }, { class: 'key wood r-choice' })),
    btn('Later', () => close(), { class: 'key brass' }),
  ], 'r-sheet r-plain');
}
