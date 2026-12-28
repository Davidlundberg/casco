/** SLOW=1: over all fights left to play out, the forecast and the share won, in bands of ten */
import { describe, expect, it } from 'vitest';
import { SLOW, honesty, run } from './cause-measure';

describe.skipIf(!SLOW)('the forecast', () => {
  it('is within eight points of what happens, in every band', () => {
    const all = (['easy', 'fair', 'hard'] as const).flatMap((level) => (['troops', 'secret', 'mixer', 'hinter'] as const).flatMap((name) => run(name, level, 60)));
    const bands = honesty(all);
    console.log(bands.map(([n, said, won]) => `${n} fights: said ${Math.round(said * 100)}, won ${Math.round(won * 100)}`).join('\n'));
    for (const [n, said, won] of bands) if (n >= 100) expect(Math.abs(said - won), `${n} fights at ${said}`).toBeLessThan(0.08);
  }, 240000);
});
