/** Players made of code, for tests and tuning. */
import { sim } from '../../src/rts/sim';
import type { Hinted } from '../../src/rts/sim/goal';
import type { G } from '../../src/rts/sim/state';
import type { Game, Goal, Store } from '../../src/rts/types';
import { cityApi } from '../../src/rts/sim/city';

/** does what the goal says, the way a beginner would */
export function follow(g: Game): void {
  const q = sim.goal(g) as Hinted | null;
  // what is offered beside the chapter is seen to first, then the chapter's own order, which therefore stands
  if (q?.also) act(g, q.also);
  if (q) act(g, q);
}

function act(g: Game, goal: Goal): void {
  const lead = goal.lead;
  if (goal.dig !== undefined) { sim.dig(g, goal.dig); return; }
  if (goal.skill) { sim.skill(g, goal.skill.company, goal.skill.skill); return; }
  if (goal.order) { sim.order(g, goal.order.who, goal.order.to); return; }
  if (goal.act) { sim.placeDo(g, goal.act.place, goal.act.act); return; }
  if (!lead) return;
  const town = g.companies.filter((c) => c.side === 'town');
  if (lead.open === 'build') sim.build(g, lead.type);
  else if (lead.open === 'workers') sim.shift(g, lead.store, 1);
  else if (lead.open === 'place') sim.placeDo(g, lead.id, 'go');
  else if (lead.open === 'select') {
    if (goal.id === 'villager') sim.train(g, lead.id, 'villager');
    else if (goal.id === 'company') sim.train(g, lead.id, 'company');
    else if (goal.id === 'advance') sim.advance(g);
    else if (goal.id === 'bell') sim.bell(g);
    else if (goal.id === 'volley') sim.volley(g, lead.id);
    else if (goal.id === 'better' || goal.id === 'great') cityApi.upgrade(g, lead.id);
    else if (goal.id === 'study') { const t = sim.TECH.find((q) => sim.techCan(g, q.id).ok); if (t) sim.study(g, t.id); }
    else {
      const c = town.find((q) => q.id === lead.id);
      const foe = c && g.companies.filter((q) => q.side === 'foe' && q.doing !== 'leave').sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
      if (c && foe) sim.order(g, { kind: 'company', id: c.id }, { kind: 'company', id: foe.id });
    }
  }
}

/** trains up to 24 and evens out the hands */
export function steward(g: Game): void {
  const centre = g.buildings.find((b) => b.type === 'centre')!;
  if (g.villagers.length + centre.queue.length < 24 && centre.queue.length === 0) sim.train(g, centre.id, 'villager');
  const w = sim.workers(g);
  const trading = g.buildings.some((b) => sim.BUILDINGS[b.type].jobs?.some((j) => j.store === 'coin') && b.built >= 1 && !b.ruin);
  const share: Record<Store, number> = trading ? { food: 0.4, timber: 0.3, coin: 0.3, powder: 0 } : { food: 0.55, timber: 0.45, coin: 0, powder: 0 };
  const hands = w.food + w.timber + w.coin + w.idle;
  const gap = (['food', 'timber', 'coin'] as const).map((s) => ({ s, d: share[s] * hands - w[s] })).sort((a, b) => b.d - a.d)[0];
  if (gap.d >= 1.5) sim.shift(g, gap.s, 1);
}

export function answer(g: Game): void {
  if (g.event) sim.choose(g, g.event, 0);
}

export interface Run { g: G; minutes: number; advancedAt: number | null }

export function play(seed: number, act: (g: Game) => void, limit = 3600, every = 2): Run {
  const g = sim.create(seed) as G;
  let advancedAt: number | null = null;
  while (g.phase === 'play' && g.time < limit) {
    sim.step(g, every);
    act(g);
    if (g.age === 4 && advancedAt === null) advancedAt = g.time / 60;
  }
  return { g, minutes: g.time / 60, advancedAt };
}

export const goalBot = (g: Game) => {
  answer(g);
  follow(g);
  // moving hands about would call back someone who has just been sent somewhere
  if (!g.villagers.some((v) => v.job.do === 'go')) steward(g);
};
