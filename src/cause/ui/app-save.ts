/** The game kept on the phone, with what of the season has already been shown. */
import type { Game, PersonId, Sim } from '../types';

const SAVE_KEY = 'casco.cause.v1';
/** what only the screens remember: who sits in which chair, and the season the table was last changed */
export interface Screens { how: boolean; chairs: (PersonId | null)[]; tabled: number | null }
export interface Saved extends Screens { g: Game; seen: number }

export const fresh = (): Screens => ({ how: false, chairs: [], tabled: null });

/** false when the browser will not store it */
export function keep(sim: Sim, g: Game, seen: number, s: Screens): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...s, g: sim.save(g), seen }));
    return true;
  } catch { return false; }
}

export function restore(sim: Sim): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as (Partial<Screens> & { g: string; seen: number }) | null;
    const g = s && sim.load(s.g);
    return g && g.goal && g.places ? { g, seen: Number(s!.seen) || 0, how: !!s!.how, chairs: Array.isArray(s!.chairs) ? s!.chairs : [], tabled: s!.tabled ?? null } : null;
  } catch { return null; }
}

export function drop(): void {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* nothing was kept */ }
}
