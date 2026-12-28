/** SLOW=1: every answer forced, part 2 of 4 */
import { describe, it } from 'vitest';
import { SLOW, fairAnswers } from './cause-measure';

describe.skipIf(!SLOW)('answers, part 2', () => { it('none is best by fifteen points for every player', () => fairAnswers(1, 4), 1500000); });
