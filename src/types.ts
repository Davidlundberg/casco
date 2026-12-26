// Shared contract between sim (pure, no DOM/three), world (three.js) and ui (DOM).
// Owned by the architect. Do not change a signature without asking.

export type Res = 'food' | 'timber' | 'coin';
export type Cost = Partial<Record<Res, number>>;
export type PlotKind = 'green' | 'field' | 'stream' | 'shore';
export type BuildingType =
  | 'homestead' | 'meetinghouse' | 'smithy' | 'muster' | 'garrison' | 'truckhouse' // green
  | 'corn' | 'cattle'                 // field
  | 'sawmill'                         // stream
  | 'wharf' | 'flakes' | 'cooperage'; // shore
export type Level = 1 | 2;
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export interface Building { type: BuildingType; level: Level; /** 0..1; <1 = scaffolding, no income */ progress: number; damaged: boolean }
export interface PlotState { id: string; building: Building | null }

export interface TownState {
  version: 1;
  seed: number;
  /** seconds of town time elapsed; SEASON_SECONDS per season, starts spring 1754 */
  time: number;
  res: Record<Res, number>;
  plots: PlotState[];
  /** 0 none, 1 palisade, 2 palisade + gate and flankers; progress <1 while building the level */
  stockade: { level: 0 | 1 | 2; progress: number };
  companies: CompanyRecord[];
  /** pending event card id, town time is paused by the ui while set */
  pendingEvent: string | null;
  seenEvents: string[];
  /** named modifiers collected from event choices */
  flags: Record<string, number>;
  phase: 'growing' | 'raid' | 'won';
  raidsLost: number;
  /** work ordered before the stores could pay for it, started in turn as they fill */
  orders?: WorkOrder[];
}
/** `at` is a plot id or 'stockade'; `type` is null for the stockade and for an upgrade */
export interface WorkOrder { at: string; type: BuildingType | null }
/** Permanent companies. They are improved, never multiplied. Max 3 in this age, 4 ever. */
export interface CompanyRecord { id: string; name: string; captain: string; veteran: number }

export interface BuildingDef {
  type: BuildingType; name: string; kind: PlotKind; max: number;
  levels: Record<Level, { name: string; cost: Cost; buildSeconds: number; income: Partial<Record<Res, number>> /* per minute */; effect: string }>;
  blurb: string; // one plain sentence of real history
}
export interface EventChoice { label: string; result: string; /** shown before choosing */ effectText: string }
export interface EventDef { id: string; title: string; date: string; body: string; choices: [EventChoice, EventChoice] }

// ---------- battle ----------
export type Lane = 'wall' | 'road' | 'woods';
export type Post = 'forward' | 'rear';
export type Order = 'hold' | 'volley' | 'charge' | 'fallback' | 'advance'; // advance: rear -> forward again
export type BandKind = 'wabanaki' | 'canadian' | 'marine';
export interface Company {
  id: string; name: string; lane: Lane; post: Post;
  men: number; maxMen: number; resolve: number; // 0..100
  loaded: number; // 0..1, 1 = ready to fire
  holding: boolean;
  status: 'line' | 'moving' | 'charging' | 'broken';
  x: number; z: number;
}
export interface Band {
  id: string; kind: BandKind; lane: Lane;
  men: number; maxMen: number; resolve: number; loaded: number;
  status: 'waiting' | 'advancing' | 'cover' | 'assault' | 'withdrawing' | 'gone';
  x: number; z: number;
}
export type BattleEvent =
  | { t: 'fire'; side: 'town' | 'raid'; from: string; to: string; shots: number; volley: boolean }
  | { t: 'fall'; unit: string; count: number }
  | { t: 'charge'; unit: string } | { t: 'melee'; a: string; b: string }
  | { t: 'break'; unit: string } | { t: 'withdraw'; unit: string }
  | { t: 'wave'; n: number; text: string }
  | { t: 'burn'; plot: string }
  | { t: 'end'; won: boolean };
export interface BattleState {
  time: number; seed: number; rng: number;
  companies: Company[]; bands: Band[];
  /** 0..100, the raid gives up at 0 */
  raidWill: number;
  /** plots set alight by bands that got through */
  burned: string[];
  wave: number; waves: number;
  over: null | { won: boolean; reason: string };
  /** drained by the ui/world each frame */
  events: BattleEvent[];
  mods: BattleMods;
}
/** Everything the town contributes to the battle, computed once at start. */
export interface BattleMods { accuracy: number; reload: number; resolve: number; melee: number; rearCover: number; stockade: 0 | 1 | 2; swivel: boolean; raidScale: number }
export type Placement = Record<string /*company id*/, Lane>;

// ---------- sim API (src/sim/index.ts exports all of these) ----------
export interface SimApi {
  SEASON_SECONDS: number;
  BUILDINGS: Record<BuildingType, BuildingDef>;
  EVENTS: Record<string, EventDef>;
  newTown(seed: number): TownState;
  /** mutates; returns ids of plots finished this tick */
  tickTown(s: TownState, dt: number): string[];
  calendar(s: TownState): { year: number; season: Season; /** 0..1 through season */ t: number; label: string };
  income(s: TownState): Record<Res, number>;
  capacity(s: TownState): number;
  options(s: TownState, plotId: string): { type: BuildingType; cost: Cost; ok: boolean; why?: string }[];
  build(s: TownState, plotId: string, type: BuildingType): boolean;
  upgradeInfo(s: TownState, plotId: string): { cost: Cost; ok: boolean; why?: string } | null;
  upgrade(s: TownState, plotId: string): boolean;
  repair(s: TownState, plotId: string): boolean;
  pullDown(s: TownState, plotId: string): boolean;
  stockadeInfo(s: TownState): { level: 1 | 2; cost: Cost; ok: boolean; why?: string } | null;
  raiseStockade(s: TownState): boolean;
  /** start the work now if it can be paid for, otherwise put it on the list; false if it can never be done here */
  orderWork(s: TownState, order: WorkOrder): 'started' | 'waiting' | false;
  cancelWork(s: TownState, at: string): void;
  choose(s: TownState, choice: 0 | 1): void;
  /** needs for calling the muster (player chooses when to face the raid) */
  readiness(s: TownState): { ok: boolean; needs: { text: string; done: boolean }[]; /** raid size words */ raid: string; forced: boolean };
  battleMods(s: TownState): BattleMods;
  newBattle(s: TownState, placement: Placement): BattleState;
  tickBattle(b: BattleState, dt: number): void;
  canOrder(b: BattleState, companyId: string, order: Order): { ok: boolean; why?: string };
  order(b: BattleState, companyId: string, order: Order): boolean;
  /** expected share of shots that hit if fired now, 0..1, for the ui range hint */
  volleyQuality(b: BattleState, companyId: string): number;
  finishBattle(s: TownState, b: BattleState): void;
  save(s: TownState): string;
  load(json: string): TownState | null;
}

// ---------- world API (src/world2/index.ts exports createWorld) ----------
export interface World {
  setTown(s: TownState, cal: { season: Season; t: number }): void; // call each frame; must diff cheaply
  setBattle(b: BattleState | null): void;                          // call each frame while in battle
  setView(v: 'title' | 'village' | 'battle'): void;                // animated camera
  select(id: string | null): void;                                 // plot id or company id highlight
  onTap(cb: (hit: { kind: 'plot' | 'company' | 'stockade' | 'lane'; id: string } | null) => void): void;
  /** css px position of a unit/plot label anchor, null if off screen */
  anchor(id: string): { x: number; y: number } | null;
  update(dt: number): void; // renders
  resize(): void;
  /** picture of a building for the tray, rendered from the real model; cached PNG data URL, transparent background */
  thumb(type: BuildingType | 'stockade', level: Level, sizePx: number): string;
  /** frame a plot above a tray covering the bottom `coverPx` css pixels; null returns to the free camera */
  focus(plotId: string | null, coverPx?: number): void;
  stats(): { calls: number; triangles: number };
}
export type CreateWorld = (canvas: HTMLCanvasElement) => World;
