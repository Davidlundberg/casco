/**
 * The shared contract, big world between rules (src/rts/sim), picture (src/rts/view) and interface (src/rts/ui).
 * Design: docs/RTS.md. The sim is pure and deterministic: no DOM, no Date, no Math.random (use g.rng).
 * View and ui never change Game directly; they call SimApi.
 *
 * Tiles: x runs to the lower right of the screen, y to the lower left. Positions are in tiles, fractions allowed,
 * and the centre of tile (3, 5) is (3.5, 5.5).
 */
export const MAP = 160;

export type Terrain = 'grass' | 'dirt' | 'forest' | 'shore' | 'water' | 'stream' | 'bridge' | 'ford' | 'hill' | 'marsh';
/** powder is not gathered by hand: powder mill, trade, prizes */
export type Store = 'food' | 'timber' | 'coin' | 'powder';
export type Stores = Record<Store, number>;
/** 1630 settlement, 1690 town, 1765 city, 1775 war */
export type Age = 1 | 2 | 3 | 4;
export interface P { x: number; y: number }

export type BuildingType =
  | 'centre' | 'house' | 'field' | 'mill' | 'wharf' | 'garrison' | 'smithy'
  | 'post' | 'tower' | 'shipyard' | 'powdermill' | 'market' | 'lighthouse' | 'longwharf' | 'battery' | 'liberty' | 'stockade'
  /** thrown up anywhere by a company */
  | 'breastwork'
  /** town buildings */
  | 'meetinghouse' | 'tavern' | 'printshop' | 'ropewalk' | 'warehouse' | 'well';

export interface BuildingDef {
  type: BuildingType;
  name: string;
  /** one plain sentence: what it does for the player */
  does: string;
  /** a sentence of history */
  lore: string;
  age: Age;
  /** footprint is size x size tiles; the stockade has 0 (a ring, see Game.ring) */
  size: number;
  cost: Partial<Stores>;
  hp: number;
  /** villager-seconds of work */
  work: number;
  /** must touch water */
  shore?: boolean;
  /** how many may stand; absent = no limit */
  max?: number;
  /** villagers who can work in it, and at what */
  jobs?: { store: Store; slots: number }[];
  /** one of a kind, the pride of its age */
  great?: boolean;
}

export interface Building {
  id: number;
  type: BuildingType;
  /** north corner tile (smallest x and y) */
  x: number; y: number;
  size: number;
  hp: number; maxHp: number;
  /** 0..1; 1 = finished */
  built: number;
  /** staked out but not yet paid for: starts by itself when the stores allow */
  waiting: boolean;
  /** 0..1, flames; goes out by itself once the attackers are gone, and a villager mends the damage */
  fire: number;
  /** burned out: stays as a ruin until rebuilt (free, half the work) */
  ruin: boolean;
  /** villagers or companies in training, first is under way */
  queue: { kind: 'villager' | 'company'; left: number; total: number }[];
  /** one of the shabby old houses the town starts with: smaller, and drawn so */
  old?: boolean;
  /** people sheltering inside while the bell rings */
  inside: number;
  /** seconds until it can shoot again (garrison, tower, battery) */
  reload: number;
  /** 0 as built, then 1 and 2: the picture must show each. Houses: 0 shabby clapboard, 1 sound clapboard, 2 brick terrace */
  level?: number;
  /** 0..1 while hands are at work raising it a level; it keeps working meanwhile */
  upgrading?: number;
}

/** One piece of the stockade ring, on a tile edge line of the diamond. */
export interface RingPiece {
  /** centre of the piece in tiles */
  x: number; y: number;
  /** 'x' = the wall runs along the x axis, 'y' = along y */
  along: 'x' | 'y';
  kind: 'wall' | 'gate' | 'corner';
  hp: number; maxHp: number;
}
export interface Ring { pieces: RingPiece[]; built: number; waiting: boolean; hp: number; maxHp: number }

export interface Res {
  id: number;
  kind: 'pine' | 'spruce' | 'maple' | 'berries' | 'fish' | 'deer';
  x: number; y: number;
  left: number; full: number;
}

export type Job =
  | { do: 'idle' }
  /** explicit move by the player, then idle */
  | { do: 'go'; to: P }
  | { do: 'gather'; store: Store; res?: number; at?: number }
  | { do: 'build'; at: number }
  | { do: 'ring' }
  | { do: 'mend'; at: number }
  | { do: 'shelter'; at: number };

export type VillagerPose = 'stand' | 'walk' | 'carry' | 'chop' | 'pick' | 'hammer' | 'hunt' | 'inside';

export interface Villager {
  id: number; woman: boolean;
  x: number; y: number;
  /** unit direction in tiles */
  fx: number; fy: number;
  hp: number; maxHp: number;
  job: Job;
  /** what to go back to after building or sheltering */
  then: Job | null;
  carry: number; carryKind: Store | null;
  pose: VillagerPose;
  path: P[];
  /** last seen chopping, picking; for timing the picture */
  poseTime: number;
}

export type Side = 'town' | 'foe';
export type TroopKind =
  /** ours, by age: trainband, militia, minutemen, continentals */
  | 'militia' | 'minutemen' | 'continentals' | 'rangers' | 'allies'
  | 'canadians' | 'french' | 'warriors' | 'regulars' | 'grenadiers' | 'marines'
  /** road robbers; a navy press gang, which fights with clubs and is never shot at */
  | 'robbers' | 'pressgang'
  /** a gun with its crew; on the road it goes by ox sledge */
  | 'gun';
export type CompanyDo = 'hold' | 'march' | 'fight' | 'charge' | 'retreat' | 'burn' | 'refill' | 'leave' | 'dig' | 'garrison';

export interface Company {
  id: number; side: Side; kind: TroopKind; name: string;
  x: number; y: number; fx: number; fy: number;
  men: number; maxMen: number;
  /** 0..100; under 25 the company is shaken, at 0 it breaks */
  resolve: number;
  /** 0..1, 1 = loaded */
  loaded: number;
  /** seconds until the volley order is ready again */
  volley: number;
  doing: CompanyDo;
  goal: P | null; target: number | null;
  /** building being burned or attacked */
  prey: number | null;
  path: P[];
  /** seconds since the last shot; view shows aim, smoke, loading from it */
  sinceShot: number;
  /** town companies: who leads them, what they have been trained in, and what may be chosen now */
  captain?: string; skills?: Skill[]; choices?: Skill[];
}
export type Skill = 'marksmen' | 'pioneers' | 'lightmen' | 'bayonets';
export type Difficulty = 'easy' | 'fair' | 'hard';
/** an outlying farm or road post in the war: held posts send stores, lost ones must be won back */
export interface Post { id: string; name: string; x: number; y: number; kind: 'farm' | 'road'; held: boolean }

export interface Ship { id: number; kind: 'sloopofwar' | 'frigate' | 'privateer' | 'boat' | 'fisher' | 'brig'; side: Side; x: number; y: number; fx: number; fy: number; hp: number; maxHp: number; sinceShot: number; men: number; to: P | null }

/** Short-lived happenings since the last step, for the picture and sound. The caller reads, sim clears on next step. */
export type Fx =
  | { t: 'shot'; from: P; to: P; big?: boolean; side: Side }
  | { t: 'volley'; id: number }
  | { t: 'fall'; x: number; y: number; kind: TroopKind; fx: number; fy: number }
  | { t: 'treefall'; x: number; y: number; kind: Res['kind'] }
  | { t: 'gain'; x: number; y: number; store: Store; n: number }
  | { t: 'done'; x: number; y: number; type: BuildingType }
  | { t: 'burned'; x: number; y: number; type: BuildingType }
  | { t: 'born'; x: number; y: number }
  | { t: 'age'; age: Age }
  | { t: 'splash'; x: number; y: number };

/** Words for the player, newest last; the ui shows each once and may offer "look" when there is a place. */
export interface Note { id: number; text: string; tone: 'good' | 'plain' | 'bad'; at?: P }

export interface EventChoice { label: string; effectText: string; result: string }
export interface EventCard { id: string; title: string; date: string; body: string; art?: string; choices: EventChoice[] }

export interface Attack {
  /** countdown until they appear; the ui shows it from `warn` seconds before */
  at: number; warn: number;
  kind: 'raid' | 'landing' | 'privateer' | 'sortie' | 'ambush'; n: number;
  /** 'home' or the place it aims at */
  target: 'home' | PlaceId;
  /** where they come from, for the minimap arrow */
  from: P; title: string; warned: boolean;
}

export interface Tech { id: string; name: string; does: string; age: Age; cost: Partial<Stores>; time: number; /** the study this one shuts out */ closes?: string }

export type NationId = 'massachusett' | 'nipmuc' | 'mohican' | 'mohawk' | 'oneida';
export interface Nation {
  id: NationId; name: string;
  /** -100..100 */
  standing: number;
  /** one plain word: friends, friendly, wary, angry, at war */
  mood: string;
  /** what they want just now and why, one sentence */
  wants: string;
  allied: boolean;
}

export type PlaceId =
  | 'charlestown' | 'dorchester' | 'castle' | 'lexington' | 'springfield' | 'albany' | 'ticonderoga' | 'frenchpost'
  | 'saratoga' | NationId | 'banks' | 'indies';
export interface Place {
  id: PlaceId; name: string; kind: 'hill' | 'fort' | 'town' | 'nation' | 'sea' | 'camp'; x: number; y: number;
  /** one sentence from HISTORY.md */
  about: string;
  known: boolean;
  /** town = ours */
  holder: 'town' | 'french' | 'british' | 'nation' | 'none';
  hp: number; maxHp: number;
  /** men on the walls */
  men: number; maxMen: number; reload: number;
  prize: string; taken: boolean;
}

/** a standing trade: goes back and forth by itself until called off */
export interface Route { id: number; to: PlaceId; by: 'wagon' | 'ship'; safe: boolean; earned: number }
/** wagons, sledges and riders on the map; vessels are in Game.ships */
export interface Cart {
  id: number; kind: 'wagon' | 'sledge' | 'rider'; side: Side; x: number; y: number; fx: number; fy: number;
  route: number | null; path: P[]; hp: number; maxHp: number; load: string;
}

export type SpyTask = 'watch' | 'steal' | 'mislead';
export interface Spy {
  state: 'none' | 'ready' | 'away' | 'caught'; at: PlaceId | null; task: SpyTask | null;
  left: number; total: number; report: string | null;
}

/** something a place offers; the chart and the place panel show these as keys */
export interface PlaceAct {
  id: 'go' | 'trade' | 'stoptrade' | 'gift' | 'ally' | 'peace' | 'attack' | 'garrison' | 'haul' | 'mount'
    | 'spy-watch' | 'spy-steal' | 'spy-mislead' | 'trade-bold' | 'rider';
  label: string;
  /** plain effect, cost and risk */
  says: string;
  cost: Partial<Stores>; can: Can;
}
/** open aims to choose from, besides the one goal line */
export interface Aim { id: string; text: string; place: PlaceId | null; done: boolean }

/** one chapter of an age's campaign, as the interface may list it */
export interface ChapterView {
  id: string; age: Age; title: string; aim: string; place: PlaceId | null; done: boolean; open: boolean;
  /** as HISTORY.md gives it, e.g. "August 1765" */
  date: string;
  /** the first two sentences of the chapter's text */
  body: string;
  /** what was gained, once done */
  won: string | null;
  /** the things to do, in order; `aim` is the current one */
  steps: { text: string; done: boolean }[];
}
/** a spot on the map an open chapter wants something done at */
export interface Mark { id: string; at: P; kind: 'stand' | 'fish' | 'hide' | 'cover' | 'gun' | 'danger' | 'goal'; text: string; done: boolean }
/** progress by chapter id, so a save survives chapters being added later */
export interface Chapters {
  /** open now: when it opened and how many attacks had been met then */
  open: Record<string, { at: number; met: number; step?: number }>;
  /** finished, with the game time */
  done: Record<string, number>;
}

export type Phase = 'play' | 'won' | 'lost';

export interface Game {
  v: 1;
  seed: number; rng: number;
  time: number; phase: Phase; age: Age;
  /** advancing: seconds left, or null */
  advancing: { left: number; total: number } | null;
  stores: Stores;
  terrain: Terrain[];           // MAP*MAP, index y*MAP+x
  /** 0 unseen, 1 seen before, 2 in sight */
  seen: Uint8Array | number[];
  res: Res[];
  buildings: Building[];
  ring: Ring | null;
  villagers: Villager[];
  companies: Company[];
  ships: Ship[];
  carts: Cart[];
  nations: Nation[];
  places: Place[];
  routes: Route[];
  spy: Spy;
  /** where the town house stands */
  home: P;
  next: number;                 // id counter
  bell: boolean;
  rally: Store | 'auto';
  tech: string[]; study: { id: string; left: number; total: number } | null;
  event: string | null; eventsDone: Record<string, number>;
  /** the age this game began in; earlier chapters never open */
  startAge: Age;
  chapters: Chapters;
  /** what the open chapters want on the map just now */
  marks: Mark[];
  /** draw the map dark: night work is going on */
  night?: boolean;
  difficulty?: Difficulty;
  posts?: Post[];
  attack: Attack | null;
  /** attacks met so far */
  met: number;
  notes: Note[];
  fx: Fx[];
  /** changes to people, buildings or terrain the static picture depends on */
  rev: number;
  stats: { felled: number; burned: number; raids: number; fallen: number; foes: number };
}

export type Target =
  | { kind: 'villager' | 'company' | 'building' | 'res' | 'ship' | 'cart'; id: number }
  | { kind: 'place'; id: PlaceId }
  | { kind: 'ring' }
  | { kind: 'ground'; x: number; y: number };

export interface Goal {
  id: string;
  /** at most 40 characters */
  text: string;
  /** what a tap on the goal opens */
  /** when the goal is an order: who should get it and where */
  order?: { who: { kind: 'villager' | 'company' | 'ship'; id: number }; to: Target };
  /** when the goal is to dig in, or to train a company: its id */
  dig?: number;
  skill?: { company: number; skill: Skill };
  /** when the goal is a place act */
  act?: { place: PlaceId; act: PlaceAct['id'] };
  lead: { open: 'build'; type: BuildingType } | { open: 'select'; id: number } | { open: 'workers'; store: Store } | { open: 'look'; at: P } | { open: 'place'; id: PlaceId } | null;
}

export interface Can { ok: boolean; why: string }

/** the next step up for one building */
export interface Upgrade { name: string; does: string; level: number; cost: Partial<Stores>; can: Can }
/** how the town fares, and the one thing it wants most */
export interface Fares {
  line: string;
  want: { text: string; build: BuildingType | null; upgrade: number | null } | null;
  needs: { id: string; text: string; met: boolean }[];
}
/** learned from a place or a deed; it lasts the whole game */
export interface Deed { id: string; name: string; does: string; got: boolean; how: string }
export interface CityApi {
  /** null when this building cannot be bettered further */
  upgradeInfo(g: Game, id: number): Upgrade | null;
  upgrade(g: Game, id: number): Can;
  fares(g: Game): Fares;
  deeds(g: Game): Deed[];
  /** does the spot suit this building? good = green mark on the ghost, false = grey, null = it does not matter */
  siting(g: Game, type: BuildingType, x: number, y: number): { good: boolean; why: string } | null;
}

export interface SimApi extends Partial<CityApi> {
  /** age the game begins in; 3 (Boston, 1765) when absent. Difficulty changes only foes' numbers, aim and timing */
  create(seed: number, age?: Age, difficulty?: Difficulty): Game;
  setDifficulty(g: Game, to: Difficulty): void;
  /** one of a company's `choices` */
  skill(g: Game, company: number, skill: Skill): boolean;
  /** the chapters of the current age, any left open from before, and all finished ones (for the chronicle) */
  chapters(g: Game): ChapterView[];
  /** play on after the win */
  carryOn(g: Game): void;
  /** dt in seconds, any size; splits itself into fixed steps */
  step(g: Game, dt: number): void;
  BUILDINGS: Record<BuildingType, BuildingDef>;
  ORDER: BuildingType[];
  EVENTS: Record<string, EventCard>;
  TECH: Tech[];
  goal(g: Game): Goal | null;
  /** up to three */
  aims(g: Game): Aim[];
  /** from HISTORY.md: age1 to age4, won, lost */
  STORY: Record<'age1' | 'age2' | 'age3' | 'age4' | 'won' | 'lost', string>;
  placeActs(g: Game, id: PlaceId): PlaceAct[];
  /** do one of placeActs with the selected company, or the best one for it; returns a short phrase */
  placeDo(g: Game, id: PlaceId, act: PlaceAct['id'], who?: number): string | null;
  /** a breastwork where the company stands */
  dig(g: Game, id: number): Can;
  pop(g: Game): { now: number; max: number };
  /** working at each store, and idle */
  workers(g: Game): Record<Store | 'idle', number>;
  /** move one villager onto (+1) or off (-1) a store; false if nobody could go */
  shift(g: Game, store: Store, by: 1 | -1): boolean;

  /** can this type be chosen at all (age, max)? cost never makes this false */
  canBuild(g: Game, type: BuildingType): Can;
  /** a good place near home for the ghost */
  suggest(g: Game, type: BuildingType): P | null;
  fits(g: Game, type: BuildingType, x: number, y: number): Can;
  /** 'started' = paid and staked, 'waiting' = staked, starts when stores allow */
  build(g: Game, type: BuildingType, x?: number, y?: number): 'started' | 'waiting' | false;
  cancel(g: Game, id: number | 'ring'): void;

  /** a tap with something selected: the sim decides what it means and says so in one short phrase, or null if nothing */
  order(g: Game, who: { kind: 'villager' | 'company' | 'ship'; id: number }, to: Target): string | null;
  volley(g: Game, id: number): Can;
  charge(g: Game, id: number): Can;
  retreat(g: Game, id: number): void;

  train(g: Game, at: number, kind: 'villager' | 'company'): Can;
  trainCost(g: Game, kind: 'villager' | 'company'): { cost: Partial<Stores>; can: Can };
  bell(g: Game): void;
  setRally(g: Game, to: Store | 'auto'): void;
  advance(g: Game): Can;
  advanceInfo(g: Game): { to: Age; name: string; year: number; cost: Partial<Stores>; needs: { text: string; done: boolean }[]; can: Can } | null;
  study(g: Game, tech: string): Can;
  techCan(g: Game, tech: string): Can;
  choose(g: Game, eventId: string, choice: number): void;
  /** after a loss: back to just before the landing */
  retry(g: Game): Game | null;

  save(g: Game): string;
  load(raw: string): Game | null;
}

/** The picture. Canvas 2D. */
export interface View {
  /** resolves when the sprites are ready; report 0..1 */
  load(onProgress: (f: number) => void): Promise<void>;
  resize(cssW: number, cssH: number): void;
  /** css px taken by the interface above and below, so "centre" means the free middle */
  insets(top: number, bottom: number): void;
  render(g: Game, dt: number, ui: ViewState): void;
  /** glide to a place */
  look(p: P, zoom?: number, now?: boolean): void;
  pan(dxCss: number, dyCss: number): void;
  zoomAt(factor: number, cssX: number, cssY: number): void;
  /** css position of a tile point (for labels and tests) */
  toScreen(p: P): { x: number; y: number };
  toTile(cssX: number, cssY: number): P;
  /** the most sensible thing under a finger, generous by 28 css px */
  pick(g: Game, cssX: number, cssY: number): Target;
  minimap(g: Game, canvas: HTMLCanvasElement): void;
  /** the whole map as an old parchment chart: coast, rivers, woods, roads. Place names and marks are the ui's */
  chart(g: Game, canvas: HTMLCanvasElement): { toCanvas(p: P): { x: number; y: number }; toTile(x: number, y: number): P };
  /** a small still of a unit or building for panels; drawn on the canvas given */
  portrait(canvas: HTMLCanvasElement, what: BuildingType | TroopKind | PlaceId | 'man' | 'woman' | 'spy' | 'wagon', age: Age, level?: number): void;
  /** glide to about zoom 1.1 on the fighting, if any and the player has not touched the map lately; true if it moved */
  frameFight?(g: Game): boolean;
  dispose(): void;
}
export interface ViewState {
  selected: Target | null;
  ghost: { type: BuildingType; x: number; y: number; ok: boolean; /** green or grey mark from siting */ good?: boolean } | null;
  /** a tap mark: where an order went */
  marks: { p: P; tone: 'go' | 'work' | 'attack'; age: number }[];
  /** draw attention to a place (goal) */
  beckon: P | null;
  paused: boolean;
  /** stake out where a thing would go while it is the goal */
  outline?: 'palisade';
}
export type CreateView = (canvas: HTMLCanvasElement) => View;
