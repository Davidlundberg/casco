/**
 * The shape of the fixed calendar (src/war/sim/calendar.ts): real events on their real dates, 1765 to 1776.
 * Every word in title, text and happened must be supported by a line in docs/HISTORY.md.
 * The rules write the "does" line of each answer from its Fx, so the words on screen always match the effect.
 */
import type { PersonId, TownId } from '../types';

/** what an event or an answer does. Sizes: coin and powder 2 to 10, influence 1 to 5, temper and will 3 to 15, colonies 5 to 20 */
export interface Fx {
  coin?: number; powder?: number; influence?: number;
  /** the Crown's temper, up is nearer to force */
  temper?: number;
  /** London's will to hold on, down is good for the cause */
  will?: number;
  /** lean of the other colonies: every one, or those named by id (see COLONY_IDS in data.ts) */
  colonies?: number | Record<string, number>;
  /** lean of towns: 'all', 'ports', 'inland' or a town id */
  lean?: Partial<Record<TownId | 'all' | 'ports' | 'inland', number>>;
  trust?: Partial<Record<PersonId, number>>;
  /** sets a flag other events can test */
  flag?: string;
  /** a line for the player's chronicle */
  note?: string;
}

export interface FixedEvent {
  id: string;
  /** the real date; in peace it is shown in the season that holds it */
  year: number; month: number;
  title: string; text: string; by: PersonId | null;
  /**
   * shown only when every one of these holds; a leading '!' means not. Built in: 'troops' (regulars garrison Boston),
   * 'war', 'boycott', 'congress' (the Congress has met). Any other name is a flag set by an earlier Fx.
   */
  when?: string[];
  /** what it does whatever the answer */
  arrive?: Fx;
  /** two or three answers; exactly one has real: true when the true history made a choice here */
  choices: { key: string; title: string; fx: Fx; real?: boolean }[];
  /** for the card that sets the player's war beside the true one; omit for small events */
  mirror?: { title: string; happened: string };
}
