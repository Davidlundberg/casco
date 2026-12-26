import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import type { G } from '../../src/rts/sim/state';
import { goalBot } from './rts-bot';

const PLAYED = ['stamp', 'liberty', 'pittpacket', 'kingstreet', 'tea', 'salem', 'lexington', 'ticonderoga', 'siege', 'charlestown', 'guntrain', 'dorchester', 'northern', 'saratoga'];

/** one playthrough by the goal line, keeping a save from the moment each chapter opens */
const saves: Record<string, string> = {};
const whole = sim.create(1) as G;
while (whole.phase === 'play' && whole.time < 14400) {
  for (const id of Object.keys(whole.chapters.open)) saves[id] ??= sim.save(whole);
  sim.step(whole, 2);
  goalBot(whole);
}

describe('the fourteen chapters', () => {
  it('are all done, and the war is won', () => {
    for (const id of PLAYED) expect(whole.chapters.done[id], id).toBeDefined();
    expect(whole.phase).toBe('won');
  });

  it.each(PLAYED)('%s moves on in five minutes from where it opens', (id) => {
    const g = sim.load(saves[id]) as G;
    for (let t = 0; t < 300 && !g.chapters.done[id]; t += 2) { sim.step(g, 2); goalBot(g); }
    const steps = sim.chapters(g).find((c) => c.id === id)!.steps;
    expect(steps.filter((s) => s.done).length, `stuck at "${steps.find((s) => !s.done)?.text}", goal "${sim.goal(g)?.text}"`).toBeGreaterThan(0);
  });
});
