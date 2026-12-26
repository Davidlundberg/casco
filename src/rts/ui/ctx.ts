import type { BuildingType, Game, P, PlaceId, SimApi, Store, Target, View } from '../types';
import type { Modals } from '../../ui/modal';
import type { Prefs } from './store';

export type Tone = 'good' | 'plain' | 'bad';
/** what the parts of the interface may ask of the whole */
export interface Ctx {
  sim: SimApi;
  view: View;
  readonly g: Game;
  prefs: Prefs;
  modals: Modals;
  readonly sel: Target | null;
  select(t: Target | null): void;
  /** `at` adds a Look key; `act` one of its own */
  toast(text: string, tone?: Tone, at?: P, act?: { label: string; run(): void }): void;
  /** the sheet of one place, over whatever is up */
  openPlace(id: PlaceId): void;
  openChart(): void;
  openRoutes(): void;
  openTray(): void;
  place(type: BuildingType): void;
  openStore(s: Store): void;
  openAge(): void;
  /** look at a place and ring it for a moment */
  show(p: P): void;
  mark(p: P, tone: 'go' | 'work' | 'attack'): void;
  /** something happened that a hint was waiting for */
  did(what: 'goal' | 'store' | 'order' | 'look'): void;
  refresh(): void;
}
export interface Part { el: HTMLElement; update(): void }
