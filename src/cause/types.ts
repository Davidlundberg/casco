/**
 * "The Cause, 1773" (docs/DESIGN-V4.md, numbers in docs/BUILD-V4.md): the contract between the rules
 * (src/cause/sim) and the screens (src/cause/ui). The rules own every number and every sentence that
 * states one; the screens only show and ask. Coin is the only thing that can run short: it buys
 * buildings and pays for more men.
 */
export type PlaceId = 'boston' | 'charlestown' | 'cambridge' | 'concord' | 'salem' | 'gloucester' | 'newburyport'
  | 'worcester' | 'plymouth' | 'providence' | 'portsmouth' | 'springfield' | 'ticonderoga';
/** peoples, not towns: never counted, never attacked, never built in */
export type NationId = 'stockbridge' | 'oneida';
/** everywhere a person can be */
export type SiteId = PlaceId | NationId | 'london' | 'philadelphia';
export type PersonId = 'franklin' | 'adams' | 'jadams' | 'revere' | 'hancock' | 'warren' | 'knox' | 'washington';
export type Level = 'easy' | 'fair' | 'hard';

export type BuildKind = 'market' | 'wharf' | 'fishery' | 'fur' | 'shipyard'   // trade
  | 'press' | 'meeting' | 'committee'                                        // cause
  | 'drill' | 'armory' | 'battery' | 'cellars';                              // war
export interface Built { kind: BuildKind; level: 1 | 2 | 3; /** put up or enlarged this season: can still be taken back */ fresh: boolean }

export interface Place {
  id: PlaceId; name: string;
  roads: PlaceId[]; port: boolean;
  /** Ticonderoga: it can only be taken, never won over */
  fort: boolean;
  /** -3..3, shown as three steps: above 0 with us, below 0 with the Crown */
  support: number;
  /** ours now: no Crown men in it, and two steps with us or a company of ours standing there */
  held: boolean;
  /** how many different buildings fit here */
  plots: number;
  can: BuildKind[];
  built: Built[];
  /** powder and arms kept here, and whose */
  store: 'us' | 'crown' | null;
  /** earthworks our men dug, 0..2 */
  works: number;
  /** a trade route runs from here */
  route: boolean;
  /** one line that says what this town is for: "The great port. Ships, presses and people." */
  about: string;
}

export interface Person {
  id: PersonId; name: string; role: string;
  /** one plain sentence: what only this person can do */
  gift: string;
  /** sits at the table: at most five do */
  seated: boolean;
  /** has offered to join, or sits there already */
  known: boolean;
  at: SiteId;
  /** held by the Crown until this turn */
  heldUntil: number | null;
  fallen: boolean;
}

export interface Force {
  id: string; side: 'us' | 'crown';
  /** "Concord militia", "The Boston garrison" */
  name: string;
  /** short, for the board on the map: "Concord", "Garrison" */
  short: string;
  at: PlaceId; men: number;
  /** ours only, 0..3 */
  drill: number;
  /** ours only: armed at an armory */
  armed: boolean;
  /** ours only: has the cannon from Ticonderoga */
  guns: boolean;
  role: 'company' | 'garrison' | 'column' | 'post';
}

/** What the Crown will do when this season ends, drawn on the map before the player acts. */
export interface Intent {
  id: string;
  /** a march (path of places, ending at its goal) or pressure on one town with no men */
  kind: 'march' | 'pressure';
  path: PlaceId[]; bySea: boolean; men: number;
  /** "700 regulars from Boston to Concord." / "The governor's friends work on Salem: it falls a step." */
  text: string; why: string;
  /** pressure only: how many steps the town will lose, 0 when something holds it */
  takes?: number;
}

/**
 * One thing a piece can be told to do. The dock lists the different `act`s of a piece; choosing one
 * lights the places it can be done, and a tap on a place gives the order.
 */
export interface Option {
  /** `${piece}:${act}:${place}` */
  key: string;
  piece: string;
  act: string;
  place: SiteId;
  /** "Rouse Salem", "March to Cambridge" */
  title: string;
  /** what it will do, with its numbers: "Salem comes two steps. London's patience falls a step." */
  does: string;
  /** secret work: "25% caught", "safe". null for everything else */
  risk: string | null;
  /** ends in a fight if given: show the forecast first */
  fight: boolean;
  /** coin paid when the order is given, back again when it is taken back */
  price: number;
  /** a plain warning to show before it is given: "This starts the war." */
  warning: string | null;
  blocked: string | null;
}
/** An act of a piece, for the dock. */
export interface Act { act: string; title: string; does: string; secret: boolean; /** places it can be done now */ places: SiteId[]; blocked: string | null }
export interface Order { key: string; piece: string; act: string; place: SiteId; title: string; /** carried on from last season, not given by hand */ again: boolean }

export interface BuildOption {
  kind: BuildKind; group: 'trade' | 'cause' | 'war';
  /** the level it would become */
  level: 1 | 2 | 3;
  title: string; does: string; price: number; blocked: string | null;
}
/** Everything the town screen offers. People, secret and army rows are ordinary orders. */
export interface TownView { build: BuildOption[]; people: Option[]; secret: Option[]; army: Option[] }

export interface Preview {
  place: PlaceId;
  ours: number; theirs: number;
  /** militia of the towns around, counted in `ours` */
  militia: number;
  /** what each side is worth once everything is counted, on one scale: the larger one is the favourite */
  worth: [number, number];
  /** 0..1: the share of trial fights won when it is left to play out */
  chance: number;
  /** "You will almost certainly win.", "You should win.", "It could go either way.", "You will probably lose.", "You will almost certainly lose." */
  verdict: string;
  ourLoss: [number, number]; theirLoss: [number, number];
  /** what follows a win, and a loss */
  ifWon: string; ifLost: string;
  for: string[]; against: string[];
}

// ---------- the battle ----------
export type Tactic = 'volley' | 'hold' | 'charge';
export interface Wing {
  /** "The left", "The road", "The right", or a feature of the ground: "The bridge" */
  name: string;
  ours: number; theirs: number;
  oursAtFirst: number; theirsAtFirst: number;
  /** share of losses the ground spares whoever defends here, 0..0.4 */
  cover: number;
  /** what they are about to do */
  plan: Tactic;
  /** we know their plan here: the screens show `plan` only when this is true, otherwise a question mark */
  seen: boolean;
  order: Tactic;
  /** who has given way here */
  broken: 'us' | 'them' | null;
  /** men lost in the last round */
  fell: [number, number];
}
export interface Battle {
  place: PlaceId; title: string;
  /** which painted ground: road, spring, summer, town, hill, fort */
  ground: 'road' | 'spring' | 'summer' | 'town' | 'hill' | 'fort';
  attacker: 'us' | 'crown';
  stage: 'ask' | 'fight' | 'over';
  round: number; rounds: number;
  wings: [Wing, Wing, Wing];
  preview: Preview;
  /** what each unit of ours is worth against one of theirs, already in the sums; for the screen's strength bars */
  edge: number;
  /** a line or two on the last round */
  told: string[];
  over: { won: boolean; text: string } | null;
}

// ---------- cards ----------
export interface Answer { id: string; title: string; gains: string[]; costs: string[]; blocked: string | null }
export interface Card {
  id: string; title: string;
  /** who speaks: a portrait in public/war, or null for plain news */
  by: PersonId | 'gage' | 'hutchinson' | null;
  /** "Benjamin Franklin, in London" */
  from: string;
  text: string;
  /** empty: only news, one Go on key */
  answers: Answer[];
  /** set once answered: what your answer did, and what really happened */
  after: { did: string; happened: string } | null;
}
/** the player taps so many places on the map: "Tap three towns: each comes a step to you." */
export interface Pick { left: number; text: string; places: PlaceId[]; chosen: PlaceId[] }

export type Beat =
  | { kind: 'move'; piece: string; from: SiteId; to: SiteId; text: string; men: number }
  | { kind: 'fight'; place: PlaceId; won: boolean; ourLoss: number; theirLoss: number; text: string }
  | { kind: 'support'; place: PlaceId; from: number; to: number; text: string }
  | { kind: 'secret'; place: PlaceId; ok: boolean; text: string }
  | { kind: 'london'; from: number; to: number; text: string }
  | { kind: 'coin'; text: string }
  | { kind: 'person'; id: PersonId; good: boolean; text: string }
  /** `gone` names a force that leaves the map with this line */
  | { kind: 'word'; place: SiteId | null; good: boolean | null; text: string; gone?: string };

export interface Nation {
  id: NationId; name: string; people: string;
  /** what they want, in their own terms */
  wants: string;
  stance: string;
  trade: boolean;
  /** what you promised, and whether it was kept: shown in the ending */
  promise: 'none' | 'given' | 'kept' | 'broken';
}

export interface Goal {
  held: number; need: number; of: number;
  /** "You hold 5 of 13. You need 9." */
  title: string;
  /** "Counted in July 1776. 8 seasons left." and for the last one "Counted when this season ends." */
  until: string;
  /** if the season ended now with the orders given: held towns that would be lost, and new ones won */
  losing: PlaceId[]; winning: PlaceId[];
  /** "London's patience: 1 step of 4. At none, war." */
  now: string;
  /** the next useful thing in plain words, with where to look; null when there is nothing to say */
  hint: { text: string; places: PlaceId[]; piece: string | null } | null;
}

export interface Ending {
  won: boolean;
  /** "You won. You hold 10 of 13 towns." */
  result: string;
  /** what you became: "Founding father", "Leader of the cause", "Committee man", "Forgotten name" */
  title: string;
  text: string;
  /** one line for each promise kept or broken to the Mohicans and the Oneida, when there was one */
  promises: string[];
  history: string;
}

export interface Game {
  v: 1; seed: number; rng: number; level: Level;
  /** 0 = summer 1773 ... 12 = summer 1776 */
  turn: number; season: 'summer' | 'autumn' | 'winter' | 'spring'; year: number;
  /** "Autumn 1774" */
  when: string; turnsLeft: number;
  phase: 'card' | 'pick' | 'orders' | 'battle' | 'news' | 'end';
  card: Card | null; pick: Pick | null;
  places: Record<PlaceId, Place>;
  nations: Record<NationId, Nation>;
  people: Record<PersonId, Person>;
  forces: Force[];
  intents: Intent[];
  orders: Order[];
  coin: number; income: number;
  /** buildings that can still be put up this season */
  buildsLeft: number;
  /** 0..4; `half` is a half step won, shown as a half-lit light */
  patience: number; half: boolean;
  /** the port of Boston is shut */
  shut: boolean;
  war: boolean;
  /** London has had enough: what it will do and when, in words, a full season ahead; null when nothing hangs over us */
  warning: string | null;
  /** regulars at sea, seen a season or more before they land. `turns` 1 = they land when this season ends */
  fleet: { to: PlaceId; men: number; turns: number; text: string } | null;
  battle: Battle | null;
  goal: Goal;
  /** this season's story in order. The screens film what they have not shown yet */
  beats: Beat[];
  /** a line for each great thing done, for the ending */
  story: string[];
  ending: Ending | null;
  /** what only the rules read: saved, never shown */
  hidden: unknown;
}

export interface Sim {
  create(seed: number, level: Level): Game;
  /** answer the card; returns a refusal in words or null. The card then carries `after` */
  answer(g: Game, id: string): string | null;
  /** Go on: past a read card (to the picking or the orders), or past the news (to the next season or the end) */
  read(g: Game): void;
  /** one of the places asked for by g.pick */
  choose(g: Game, place: PlaceId): string | null;

  /** pieces of ours that can take orders now: seated people first, then companies */
  pieces(g: Game): string[];
  acts(g: Game, piece: string): Act[];
  options(g: Game, piece: string): Option[];
  give(g: Game, key: string): string | null;
  undo(g: Game, piece: string): void;
  /** pieces with nothing to do */
  idle(g: Game): string[];

  town(g: Game, place: PlaceId): TownView;
  build(g: Game, place: PlaceId, kind: BuildKind): string | null;
  /** take back something put up this season; the coin comes back */
  unbuild(g: Game, place: PlaceId, kind: BuildKind): void;
  /** where the coin comes from, one line each */
  ledger(g: Game): { text: string; coin: number }[];

  /** bring someone who has offered to the table; `out` gives up the seat when all five are taken. undo(g, 'table') takes it back until the season ends */
  seat(g: Game, who: PersonId, out: PersonId | null): string | null;

  /** the forecast for a fight at a place if these pieces went there too, on top of the orders given; null if there would be none */
  preview(g: Game, place: PlaceId, pieces: string[]): Preview | null;

  /** end the season: everything moves at once. Stops at each fight of ours with phase 'battle' */
  end(g: Game): void;
  /** the battle: take command, or leave it to them (both from stage 'ask'; `leave` also finishes one half fought) */
  command(g: Game): void;
  leave(g: Game): void;
  order(g: Game, wing: 0 | 1 | 2, tactic: Tactic): string | null;
  /** send a third of the men of one wing to the next */
  shift(g: Game, from: 0 | 1 | 2, to: 0 | 1 | 2): string | null;
  round(g: Game): void;
  /** give up the field and save the men */
  retreat(g: Game): void;
  /** past a finished battle: the season goes on */
  leaveField(g: Game): void;

  save(g: Game): string;
  load(text: string): Game | null;
}
