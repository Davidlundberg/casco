/** What the rule files hand to each other. */
import type { Battle, BuildKind, Card, Game, NationId, PersonId, PlaceId, Preview, Tactic } from '../types';

/** One thing an answer to a card does. The words on the card are made from these, so they cannot be untrue. */
export type Effect =
  /** `towns` may name a group: every port, every inland town, every town leaning our way (1 or more) or against us (-1 or less), every town with a press */
  | { k: 'step'; towns: PlaceId[] | 'ports' | 'inland' | 'leaning' | 'doubting' | 'press'; n: number }
  /** the player taps this many towns; each comes a step */
  | { k: 'choose'; count: number }
  | { k: 'patience'; n: number }
  | { k: 'coin'; n: number }
  /** coin at the end of this season and of the next ones, so many in all; `from` names it in the ledger */
  | { k: 'income'; coin: number; seasons: number; from: string }
  /** the player taps one town, and this building goes up a level there for nothing */
  | { k: 'gift'; build: BuildKind }
  /** men for every company of ours */
  | { k: 'men'; n: number }
  /** a drill level for every company of ours */
  | { k: 'drill' }
  /** a new company, if there are fewer than four; otherwise its men join the nearest one */
  | { k: 'company'; at: PlaceId; men: number }
  | { k: 'store'; at: PlaceId; whose: 'us' | 'crown' | null }
  /** a powder store of ours in the held town nearest to here that has none */
  | { k: 'cache'; near: PlaceId }
  /** no march finds any powder store of ours for so many seasons */
  | { k: 'hide'; seasons: number }
  /** cannon for the company nearest to here that has none */
  | { k: 'guns'; near: PlaceId }
  /** how well Franklin calms London: half a step a season, a quarter, or a whole one; for so many seasons, or for good */
  | { k: 'calm'; weight: 'half' | 'quarter' | 'whole'; seasons: number | null }
  | { k: 'person'; id: PersonId; does: 'offers' | 'home' }
  /** building costs half this season */
  | { k: 'half' }
  /** the Crown's men are worth this much less (0.2 = a fifth) for so many seasons */
  | { k: 'weaker'; share: number; seasons: number }
  /** the governor's friends work on no town for so many seasons, this one among them */
  | { k: 'quiet'; seasons: number }
  /** they take two steps this season wherever they would take one */
  | { k: 'bitter' }
  /** we know the true numbers of the marches of the next seasons, and a third fewer men come */
  | { k: 'spies'; seasons: number }
  /** no column leaves the regulars' base this season */
  | { k: 'truce' }
  /** the fleet at sea lands a season later, or with a third fewer men if that would be too late */
  | { k: 'delay' }
  | { k: 'promise'; nation: NationId; keep: boolean }
  | { k: 'flag'; id: string };

export interface AnswerSpec {
  id: string; title: string; fx: Effect[];
  /** cannot be chosen until this is so; `say` is shown on the greyed answer */
  needs?: { ok(g: Game): boolean; say(g: Game): string };
  /** what your answer did, told after it: one or two sentences */
  did: string;
  /** the answer history gave */
  real?: boolean;
}
/** `from` is only for cards with nobody of ours speaking: one of ours speaks from where he is (see dealing.ts) */
export interface CardSpec { id: string; title: string; by: Card['by']; from?: string; text: string; /** left out: always */ when?(g: Game): boolean; answers: AnswerSpec[]; happened: string }

/** what the card says of one effect; `idle`: it would change nothing now */
export interface Told { good: boolean; text: string; idle?: boolean }

/** Everything a battle needs from the campaign. Worth is what one man counts for once drill, arms, guns, stores and leaders are in. */
export interface Setup {
  place: PlaceId; title: string; ground: Battle['ground']; attacker: Battle['attacker'];
  ours: { men: number; worth: number }; theirs: { men: number; worth: number };
  /** share of losses spared the defender: ground, works and battery together, by wing, 0..0.6 */
  cover: [number, number, number]; names: [string, string, string];
  /** we have eyes there and see the plan of all three wings; otherwise one is hidden */
  eyes: boolean;
  militia: number; ifWon: string; ifLost: string; for: string[]; against: string[];
}
/** battle.ts exports: `open(s: Setup, rnd): Battle` (stage 'ask', preview filled by `forecast`), `forecast(s: Setup): Preview`,
 *  `setOrder(b, wing, t: Tactic)`, `shiftMen(b, from, to): string | null`, `playRound(b, rnd)`, `fallBack(b)`, `leaveIt(b, rnd)`. */
export type Rnd = () => number;
export type { Battle, Preview, Tactic };
