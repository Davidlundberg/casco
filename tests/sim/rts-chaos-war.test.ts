/**
 * The impatient player in the war, from a save at each chapter's opening, with battles thrown and the town burned.
 * HARSH=1 makes him do as told only rarely while the spell lasts.
 *   CHAOS=1 LEVEL=hard SEEDS=1,2,3 npx vitest run tests/sim/rts-chaos-war --silent=false --disableConsoleIntercept
 */
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/rts/types';
import { chaos, openings, WAR } from './rts-chaos';

declare const process: { env: Record<string, string | undefined> };

const level = (process.env.LEVEL ?? 'fair') as Difficulty;
const seeds = (process.env.SEEDS ?? '1,2,3').split(',').map(Number);
const only = process.env.ONLY?.split(',');

describe.skipIf(!process.env.CHAOS)(`the impatient player at war, ${level}`, () => {
  it.each(seeds)('game %i', (seed) => {
    const saves = openings(seed, level);
    const bad: string[] = [];
    for (const id of only ?? WAR) {
      if (!saves[id]) { bad.push(`${id}: never opened`); console.log(`WAR ${level} ${seed} ${id}: never opened`); continue; }
      const q = chaos(seed * 100 + WAR.indexOf(id), 30 * 60, saves[id], [id], process.env.HARSH ? 0.15 : undefined);
      console.log(`WAR ${level} ${seed} ${id}: ${q.ok ? 'ok' : 'STUCK'} in ${q.minutes.toFixed(0)} game min (${q.recovery.toFixed(0)} as told), defeats ${q.defeats}, town lost ${q.lost}${q.burned ? `, ${q.burned} of them while doing as told` : ''}`);
      for (const [what, n] of Object.entries(q.dead)) if (n >= 3) console.log(`DEAD ${level} ${seed} ${id} x${n}: ${what}`);
      if (!q.ok) { console.log(q.stuck); bad.push(id); }
    }
    expect(bad).toEqual([]);
  }, 1_800_000);
});
