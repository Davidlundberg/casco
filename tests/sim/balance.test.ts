import { expect, it } from 'vitest';
import { report } from './bots';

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
