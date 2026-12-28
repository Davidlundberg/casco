/** SLOW=1: every answer forced, part 4 of 4 */
import { describe, it } from 'vitest';
import { SLOW, fairAnswers } from './cause-measure';

describe.skipIf(!SLOW)('answers, part 4', () => { it('none is best by fifteen points for every player', () => fairAnswers(3, 4), 1500000); });
