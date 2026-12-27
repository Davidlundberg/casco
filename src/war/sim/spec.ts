/** One thing that can be ordered: what the screens are told, and what happens when the turn plays. */
import type { Beat, Choice, Stores, War } from '../types';

export interface Spec {
  key: string; kind: Choice['kind']; group: Choice['group']; title: string; does: string; cost: Partial<Stores>;
  town: Choice['town']; person?: Choice['person']; army?: string; to?: Choice['to'];
  road: NonNullable<Choice['road']>; risk?: string; starts?: boolean; says?: string;
  why: string | null;
  /** how far this could push the Crown's temper */
  heat?: number;
  run(w: War, beats: Beat[]): void;
}
