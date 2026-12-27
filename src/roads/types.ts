/**
 * The 1774 slice of design v3 (docs/DESIGN-V3.md): the contract between the rules (src/roads/sim)
 * and the screens (src/roads/ui). The rules own every number; the screens only show and ask.
 * There are no currencies. Nothing is ever refused for a missing resource.
 */

export type PlaceId = 'boston' | 'charlestown' | 'cambridge' | 'concord' | 'salem' | 'worcester' | 'plymouth' | 'providence';
export type LeaderId = 'adams' | 'warren' | 'revere';

export interface Place {
  id: PlaceId; name: string;
  /** places one road away */
  roads: PlaceId[];
  /** the Crown can also land here from Boston by sea */
  port: boolean;
  /** -3..3: below 0 leans to the Crown, above 0 is with us. Shown as pips. */
  support: number;
  /** a committee: the place then spreads support to a neighbour each turn */
  committee: boolean;
  /** a powder store stands here */
  store: boolean;
  /** earthworks our men dug here, 0..2 */
  works: number;
}

export interface Leader {
  id: LeaderId; name: string; at: PlaceId;
  /** one plain sentence: what is special about this person */
  gift: string;
  /** taken by the Crown: off the map */
  held: boolean;
}

/** a company of ours, or a body of the Crown's men */
export interface Force {
  id: string; side: 'us' | 'crown';
  /** "Barrett's company", "The Concord column", "The Boston garrison" */
  name: string;
  /** for ours, the commander's surname; for the Crown's, the officer */
  leader: string;
  at: PlaceId; men: number;
  /** ours only, 0..3 */
  training: number;
  /** marched two roads last turn */
  tired: boolean;
  /** has an open road to a powder store */
  supplied: boolean;
  /** Crown only: the garrison never leaves Boston, a column marches, a post sits in a town */
  role?: 'garrison' | 'column' | 'post';
}

/** What the Crown means to do when this turn ends, drawn on the map before the player moves. */
export interface Intent {
  /** the Crown force that will move; a new one that does not exist yet has id 'new' */
  force: string;
  from: PlaceId;
  /** the places it will pass through, in order, ending at its goal */
  path: PlaceId[];
  bySea: boolean;
  men: number;
  /** "700 regulars, Boston to Concord, for the powder." */
  text: string;
  /** one sentence of why, shown when the arrow is tapped */
  why: string;
  /** true when Revere or a committee near Boston has confirmed it; otherwise it is "most likely" */
  sure: boolean;
}

/** One thing a piece can be told to do this turn. Every piece may have one. */
export interface Option {
  /** stable id, e.g. 'move:barrett:cambridge', 'act:adams:speak' */
  key: string;
  piece: string;
  kind: 'move' | 'act';
  /** for a move: where to. For an act: where the piece stands. */
  place: PlaceId;
  /** button or tooltip words: "March to Cambridge", "Speak for the cause", "Dig in" */
  title: string;
  /** what it will do, in numbers where there are any */
  does: string;
  /** a move that ends in a fight if given */
  fight: boolean;
  /** two roads in one turn: the men arrive tired */
  far: boolean;
  /** set when it cannot be done, with the reason in words; never a missing resource */
  blocked: string | null;
}

export interface Order { key: string; piece: string; title: string }

/** The honest forecast of a fight, before it is ordered. */
export interface Preview {
  place: PlaceId;
  ours: number; theirs: number;
  /** minute men who will turn out from the towns around, already counted in `ours` */
  militia: number;
  /**
   * what each side is worth in the fight, counted in raw militia: men after drill, tiredness, powder, works and so on.
   * The larger number is the side the forecast favours, so the card never seems to contradict itself.
   */
  strength?: [number, number];
  /** 0..1, from the same sums the fight uses */
  chance: number;
  /** "You will win.", "You should win.", "It could go either way.", "You will probably lose.", "You will lose." */
  verdict: string;
  /** [low, high] men lost on each side if it goes as expected */
  ourLoss: [number, number]; theirLoss: [number, number];
  /** what happens to the loser: "They fall back to Boston." / "They have no road back: they give up." */
  after: string;
  /** short reasons, each a few words */
  for: string[]; against: string[];
  /** one way to make it better, when there is one: "Bring Ward from Worcester: 55% to 80%." */
  better: string | null;
}

/** What happened when the turn was played, in order, for the film and the news list. */
export type Beat =
  /** `men` is how many walk this step, counted as they set out on it (not for a leader) */
  | { kind: 'move'; piece: string; from: PlaceId; to: PlaceId; text: string; men?: number }
  | { kind: 'fight'; place: PlaceId; won: boolean; ourLoss: number; theirLoss: number; text: string; why: string }
  | { kind: 'support'; place: PlaceId; from: number; to: number; text: string }
  | { kind: 'store'; place: PlaceId; text: string }
  | { kind: 'taken'; leader: LeaderId; text: string }
  /** `gone` names a force that leaves the board with this line: it sailed home, gave up or was broken */
  | { kind: 'word'; place: PlaceId | null; text: string; gone?: string };

/** One of the things the goal needs, each tied to places that can be lit on the map. */
export interface Need { text: string; done: boolean; places: PlaceId[] }

export interface Goal {
  /** always on screen: "Hold the country and save the powder" */
  title: string;
  /** one line of where things stand: "5 of 7 towns with you. Both stores safe." */
  now: string;
  needs: Need[];
  /** the way the game can be lost this very month, in one short line, or null: "If Warren or Revere is taken, you lose." */
  danger: string | null;
}

export interface Ending {
  id: 'great' | 'won' | 'drawn' | 'lost';
  /** the result with nothing to interpret: "You won.", "You lost.", "Not quite: 2 of 3 goals met." */
  result: string;
  title: string; text: string;
  /** what you did, and beside it what really happened, from docs/HISTORY.md only */
  you: string; history: string;
}

export interface Game {
  v: 1; seed: number; rng: number; level: 'easy' | 'fair' | 'hard';
  /** 0 = September 1774 ... 7 = April 1775 */
  turn: number; month: string; year: number; turnsLeft: number;
  phase: 'card' | 'orders' | 'end';
  /** a card to read before the orders: the opening, or a real event of this month */
  card: { title: string; text: string } | null;
  places: Record<PlaceId, Place>;
  leaders: Record<LeaderId, Leader>;
  forces: Force[];
  intents: Intent[];
  orders: Order[];
  goal: Goal;
  /** the last turn's story, for the film and the news list */
  beats: Beat[];
  /** every turn so far, a line each, for the ending */
  story: string[];
  ending: Ending | null;
  /** what only the rules read: saved, never shown */
  hidden: unknown;
}

export interface Sim {
  create(seed: number, level: Game['level']): Game;
  /** the card has been read */
  read(g: Game): void;
  /** everything this piece could be told now, blocked ones included with their reason */
  options(g: Game, piece: string): Option[];
  /** give or replace this piece's order; returns the refusal in words, or null */
  give(g: Game, key: string): string | null;
  /** take a piece's order back */
  undo(g: Game, piece: string): void;
  /**
   * The forecast for a fight at a place. `pieces` are our forces that would go there, on top of any
   * already ordered there or standing there. With none of ours, it forecasts what the Crown would do to
   * the place as it stands (used when its arrow ends on a place we hold).
   */
  preview(g: Game, place: PlaceId, pieces: string[]): Preview | null;
  /** end the turn: everything moves at once, fights resolve, the Crown chooses again */
  play(g: Game): void;
  /** pieces of ours that still have no order */
  idle(g: Game): string[];
  save(g: Game): string;
  load(text: string): Game | null;
}
