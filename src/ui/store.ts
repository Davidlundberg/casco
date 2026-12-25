import type { SimApi, TownState } from '../types';

const SAVE = 'casco.save';
const PREFS = 'casco.ui';
export interface Prefs { villageGuideDone: boolean; battleCoachDone: boolean; inBattle?: boolean }
const blank = (): Prefs => ({ villageGuideDone: false, battleCoachDone: false });

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };

export const loadTown = (sim: SimApi): TownState | null => { const j = read(SAVE); return j ? sim.load(j) : null; };
export const saveTown = (sim: SimApi, s: TownState) => write(SAVE, sim.save(s));
export function clearAll() { try { localStorage.removeItem(SAVE); localStorage.removeItem(PREFS); } catch { /* private mode */ } }
export function loadPrefs(): Prefs {
  try { return { ...blank(), ...JSON.parse(read(PREFS) ?? '{}') }; } catch { return blank(); }
}
export const savePrefs = (p: Prefs) => write(PREFS, JSON.stringify(p));
