import type { BattleState, BuildingType, Cost, Level, SimApi, TownState, World } from '../types';
import type { Prefs } from './store';

export type Mode = 'title' | 'village' | 'placement' | 'battle' | 'end';
export interface Ctx {
  sim: SimApi;
  /** not part of SimApi; absent means repair is offered without a stated price */
  repairCost?: (type: BuildingType, level: Level) => Cost;
  world: World;
  canvas: HTMLCanvasElement;
  prefs: Prefs;
  /** the running town; on the title screen a preview that is never saved */
  s: TownState;
  b: BattleState | null;
  speed: 0 | 1 | 3;
  setSpeed(n: 0 | 1 | 3): void;
  toast(text: string): void;
  save(): void;
  savePrefs(): void;
}
export interface Screen {
  el: HTMLElement;
  /** called every animation frame */
  update(dt: number): void;
}
