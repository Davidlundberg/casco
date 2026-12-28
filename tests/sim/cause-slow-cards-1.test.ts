/** SLOW=1: every answer forced, part 1 of 4 */
import { describe, it } from 'vitest';
import { SLOW, fairAnswers } from './cause-measure';

describe.skipIf(!SLOW)('answers, part 1', () => { it('none is best by fifteen points for every player', () => fairAnswers(0, 4), 1500000); });
