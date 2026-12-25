import { expect, it } from 'vitest';
import * as sim from '../../src/sim';
import { freePlot } from '../../src/ui/choose';
import { GOOD } from '../../src/ui/quality';
import { defaultPlacement, report } from './bots';

it('meets the balance targets (60 seeds per town)', () => {
  const r = report(60) as any;
  const towns = [r.economy, r.military, r.trade];
  const avg = (k: string) => towns.reduce((a, t) => a + t[k], 0) / 3;
  expect(avg('idle')).toBeLessThan(0.25);
  expect(avg('sensible')).toBeGreaterThan(0.65);
  expect(avg('sensible')).toBeLessThan(0.87);
  expect(avg('expert')).toBeGreaterThan(0.88);
  const sensible = towns.map((t) => t.sensible);
  expect(Math.max(...sensible) - Math.min(...sensible)).toBeLessThan(0.2);
  for (const t of towns) {
    expect(t.firstAt).toBeLessThanOrEqual(20);
    expect(t.secPerDecision).toBeGreaterThan(30);
    expect(t.secPerDecision).toBeLessThan(55);
    for (const share of Object.values(t.atCap)) expect(share as number).toBeLessThan(0.5);
  }
  expect(r.medianLength.sensible).toBeGreaterThan(210);
  expect(r.medianLength.sensible).toBeLessThan(330);
}, 20_000);

/** builds only what the goals ask for, then holds and volleys when the hint says so, and does nothing else */
function firstMuster(seed: number, wait: number) {
  const s = sim.newTown(seed);
  const todo: ('meetinghouse' | 'stockade' | 'homestead')[] = ['meetinghouse', 'stockade', 'homestead'];
  for (let ready = 0; ready < wait || !sim.readiness(s).ok;) {
    if (s.pendingEvent) { sim.choose(s, 0); continue; }
    if (sim.readiness(s).ok) ready++;
    sim.tickTown(s, 1);
    const t = todo[0];
    if (t && (t === 'stockade' ? sim.raiseStockade(s) : sim.build(s, freePlot(s, 'green')!, t))) todo.shift();
  }
  const b = sim.newBattle(s, defaultPlacement(s));
  for (let i = 0; !b.over && i < 6000; i++) {
    if (i % 15 === 0) for (const c of b.companies) {
      if (c.status !== 'line') continue;
      if (!c.holding) sim.order(b, c.id, 'hold');
      else if (c.loaded >= 1 && sim.volleyQuality(b, c.id) >= GOOD) sim.order(b, c.id, 'volley');
    }
    sim.tickBattle(b, 0.1);
    b.events.length = 0;
  }
  return b.over!.won;
}
it('a beginner who follows the goals and the battle hints usually wins', () => {
  const wins = (wait: number) => Array.from({ length: 100 }, (_, i) => firstMuster(i + 1, wait)).filter(Boolean).length;
  expect(wins(0)).toBeGreaterThanOrEqual(85);
  expect(wins(120)).toBeGreaterThanOrEqual(75);
}, 20_000);
