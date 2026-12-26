/**
 * Unhurried players, to measure the campaign. Run with:
 *   SLOW=1 npx vitest run tests/sim/rts-slow --silent=false --disableConsoleIntercept
 * `slow` acts every 8 to 12 seconds and does what the goal line says. `middling` acts every 10 to 20 seconds, never
 * calls a volley, and a quarter of the time does something else or nothing.
 */
import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import type { G } from '../../src/rts/sim/state';
import type { Difficulty } from '../../src/rts/types';
import { answer, follow, steward } from './rts-bot';

declare const process: { env: Record<string, string | undefined> };

const LIMIT = 6 * 3600;

interface Tally { won: boolean; minutes: number; fought: number; lost: number; falls: number }

function run(seed: number, how: 'slow' | 'middling', level: Difficulty): Tally {
  let g = sim.create(seed, 3, level) as G;
  const opened: Record<string, number> = {}, took: string[] = [];
  const min = (s: number) => (s / 60).toFixed(1);
  // time thrown away by a fallen town still counts against the evening
  let spent = 0, falls = 0, last = 0;
  // a simple generator of its own, so that the game's chances are left alone
  let r = seed * 7919 + 1;
  const chance = () => (r = (r * 48271) % 2147483647) / 2147483647;
  for (let turn = 0; g.phase !== 'won' && g.time + spent < LIMIT; turn++) {
    if (g.phase === 'lost') {
      const back = sim.retry(g) as G | null;
      if (!back) break;
      spent += g.time - back.time;
      g = back;
      falls++;
    }
    sim.step(g, how === 'slow' ? 8 + (turn % 5) : 10 + Math.floor(chance() * 11));
    if (g.event) answer(g);
    else if (turn % 4 === 3) steward(g);
    else if (how === 'slow') follow(g);
    else if (chance() > 0.25) { if (sim.goal(g)?.id !== 'volley') follow(g); else turn--; }
    else if (chance() > 0.5) sim.shift(g, (['food', 'timber', 'coin'] as const)[Math.floor(chance() * 3)], 1);
    for (const id of Object.keys(g.chapters.open)) opened[id] ??= g.time;
    for (const [id, at] of Object.entries(g.chapters.done)) {
      if (opened[id] === undefined || took.some((t) => t.startsWith(`${id} `))) continue;
      took.push(`${id} ${min(at - opened[id])}`);
      last = at;
    }
  }
  const chapterLost = g.x.war.flags.defeats ?? 0, chapterWon = g.x.war.flags.wins ?? 0;
  const raids = g.x.raidLog.length, raidsLost = g.x.raidLog.filter((q) => !q.won).length;
  const open = Object.keys(g.chapters.open).map((id) => `${id} at "${sim.chapters(g).find((c) => c.id === id)!.aim}"`).join('; ');
  console.log(`${how} ${level} seed ${seed}: ${g.phase} in ${min(g.time + spent)} min; chapter battles lost ${chapterLost} of ${chapterLost + chapterWon}, raids lost ${raidsLost} of ${raids}, town fell ${falls}; men lost ${g.stats.fallen}, buildings burned ${g.stats.burned}\n    ${took.join(' | ')}${open && g.phase === 'play' ? `\n    UNFINISHED (last chapter ${min(last)}): ${open}; goal "${sim.goal(g)?.text}"` : ''}`);
  return { won: g.phase === 'won', minutes: (g.time + spent) / 60, fought: chapterLost + chapterWon + raids, lost: chapterLost + raidsLost, falls };
}

describe.skipIf(!process.env.SLOW)('unhurried players', () => {
  const seeds = (process.env.SEEDS ?? '1,2,3').split(',').map(Number);
  for (const how of ['slow', 'middling'] as const) {
    for (const level of ['easy', 'fair', 'hard'] as const) {
      it(`${how}, ${level}`, () => {
        const all = seeds.map((s) => run(s, how, level));
        const sum = (f: (t: Tally) => number) => all.reduce((a, t) => a + f(t), 0);
        console.log(`== ${how} ${level}: finished ${sum((t) => Number(t.won))} of ${seeds.length}; minutes ${Math.round(Math.min(...all.map((t) => t.minutes)))}-${Math.round(Math.max(...all.map((t) => t.minutes)))}; battles lost ${sum((t) => t.lost)} of ${sum((t) => t.fought)} (${Math.round((100 * sum((t) => t.lost)) / Math.max(1, sum((t) => t.fought)))}%); runs where the town fell ${all.filter((t) => t.falls).length}`);
        expect(sum((t) => Number(t.won))).toBeGreaterThan(0);
      }, 600_000);
    }
  }
});
