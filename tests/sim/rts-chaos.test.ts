/**
 * No real person gets stuck in chapters 1 to 7. Slow, so outside the normal run:
 *   CHAOS=1 SEEDS=1,2,3 npx vitest run tests/sim/rts-chaos --silent=false --disableConsoleIntercept
 */
import { describe, expect, it } from 'vitest';
import { chaos } from './rts-chaos';

declare const process: { env: Record<string, string | undefined> };

describe.skipIf(!process.env.CHAOS)('an impatient, distracted player', () => {
  it.each((process.env.SEEDS ?? '1,2,3,4,5').split(',').map(Number))('seed %i can still finish chapters 1 to 7', (seed) => {
    const r = chaos(seed);
    const dead = Object.entries(r.dead).filter(([, n]) => n >= 3).map(([k, n]) => `${n}x ${k}`).join(' / ');
    console.log(`CHAOS ${seed}: ${r.ok ? 'ok' : 'STUCK'} at ${r.minutes.toFixed(0)} min (${r.recovery.toFixed(0)} as told), lost ${r.lost}${dead ? `\n  DEAD ${dead}` : ''}${r.stuck ? `\n  ${r.stuck}` : ''}`);
    expect(r.ok, r.stuck).toBe(true);
  }, 900_000);
});
