/** What the screens hand to each other. app.ts owns the game and the taps; every other file draws one part. */
import type { Battle, Beat, BuildKind, Card, Force, Game, Intent, NationId, Order, PersonId, PlaceId, SiteId, Tactic, TownView } from '../types';

export interface MapSpot { id: SiteId; name: string; kind: 'town' | 'fort' | 'nation' | 'london' | 'philadelphia'; support: number; held: boolean; store: 'us' | 'crown' | null; works: number; route: boolean; /** second line of a board: "Mohican nation", "patience 3 of 4" */ line: string | null; /** port of Boston shut */ shut: boolean; /** with us in spirit, and regulars in it */ taken: boolean; /** the governor's friends are coming: how many dots they will take */ hat: { id: string; takes: number } | null }
export interface MapPiece { id: string; kind: 'person' | 'company' | 'crown' | 'garrison'; at: SiteId; name: string; men: number; tick: boolean; picked: boolean; guns: boolean }
export interface MapArrow { id: string; kind: Intent['kind']; path: PlaceId[]; bySea: boolean; label: string }
export interface MapData {
  spots: MapSpot[]; roads: [PlaceId, PlaceId][]; pieces: MapPiece[]; arrows: MapArrow[];
  /** where ordered pieces are going */
  lines: { piece: string; from: SiteId; to: SiteId; path: SiteId[] }[];
  /** places that can be tapped for the thing in hand: they glow, the rest dims. null when nothing is in hand */
  can: SiteId[] | null;
  /** places picked out by a hint or already chosen */
  lit: SiteId[];
  season: Game['season'];
  /** regulars at sea */
  fleet: { to: PlaceId; men: number; when: string } | null;
}
export interface MapView {
  el: HTMLElement;
  set(d: MapData): void;
  /** the height of the bars over the map, in css pixels */
  setFree(top: number, bottom: number): void;
  /** something lies over the foot of the map: the map may be dragged this much further, and `ids` are brought above it */
  cover(bottom: number, ids: SiteId[]): void;
  /** the whole country between the bars */
  home(): void;
  /** bring a place into view if it lies outside or under a bar */
  show(id: SiteId): void;
  travel(piece: string, path: SiteId[], ms: number): void;
  flash(id: SiteId): void;
  /** a town has changed hands: its board flashes and a flag runs up, blue for us, red for lost */
  flag(id: SiteId, ours: boolean): void;
  /** end every walk at once */
  settle(): void;
  /** called every animation frame with milliseconds since the last */
  frame(dt: number): void;
}
export type CreateMap = (on: { spot(id: SiteId): void; /** `stack`: everyone in the fan tapped, front first */ piece(id: string, stack: string[]): void; arrow(id: string): void; fleet(): void; empty(): void }) => MapView;

export type Tab = 'build' | 'people' | 'secret' | 'army';
export interface TownProps { g: Game; id: PlaceId; view: TownView; tab: Tab }
export interface TownOn { tab(t: Tab): void; build(k: BuildKind): void; unbuild(k: BuildKind): void; /** a row of People, Secret or Army */ order(key: string): void; undo(piece: string): void; close(): void }
export interface TownScreen { el: HTMLElement; set(p: TownProps): void; dispose(): void }
export type CreateTown = (on: TownOn) => TownScreen;

export interface FieldOn { command(): void; leave(): void; order(wing: 0 | 1 | 2, t: Tactic): void; shift(from: 0 | 1 | 2, to: 0 | 1 | 2): void; round(): void; retreat(): void; close(): void }
export interface FieldScreen { el: HTMLElement; /** the battle after whatever was just done; the screen plays the difference */ set(b: Battle, season: Game['season']): void; dispose(): void }
export type CreateField = (on: FieldOn) => FieldScreen;

/** Every full card and sheet, drawn from the game. Each returns one element; keys carry the data-attributes in docs/BUILD-V4.md. */
export interface Cards {
  title(p: { saved: Game | null; version: string; picking: boolean }, on: { start(level: Game['level']): void; resume(): void; fresh(): void; back(): void }): HTMLElement;
  card(c: Card, on: { answer(id: string): void; goon(): void; map(): void }): HTMLElement;
  news(g: Game, beats: Beat[], on: { goon(): void }): HTMLElement;
  ending(g: Game, on: { again(): void }): HTMLElement;
  goal(g: Game, ledger: { text: string; coin: number }[], on: { close(): void; light(places: PlaceId[]): void; menu(): void }): HTMLElement;
  how(g: Game, on: { close(): void }): HTMLElement;
  london(g: Game, on: { close(): void }): HTMLElement;
  nation(g: Game, id: NationId, on: { close(): void }): HTMLElement;
  intent(i: Intent, on: { close(): void; look(place: PlaceId): void }): HTMLElement;
  crown(f: Force, on: { close(): void }): HTMLElement;
  fleet(g: Game, on: { close(): void; look(place: PlaceId): void }): HTMLElement;
  /** the table: who sits, who has offered, and taking a seat */
  table(g: Game, chairs: (PersonId | null)[], on: { close(): void; seat(who: PersonId, out: PersonId | null): void; /** null when the table has not been changed this season */ back: (() => void) | null }): HTMLElement;
  /** before a strike is ordered */
  strike(p: import('../types').Preview, title: string, warning: string | null, on: { yes(): void; no(): void }): HTMLElement;
}
export type { Order };
