import type { Difficulty, Game, SimApi } from '../types';

const SAVE = 'casco.rts.v1';
const PREFS = 'casco.rts.prefs';
export interface Prefs { sound: boolean; big: boolean; still: boolean; hintsOff: boolean; hints: string[]; speed: 1 | 2; difficulty: Difficulty }
const blank = (): Prefs => ({ sound: false, big: false, still: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, hintsOff: false, hints: [], speed: 1, difficulty: 'fair' });

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode or full */ } };

export function loadGame(sim: SimApi): Game | null {
  const raw = read(SAVE);
  if (!raw) return null;
  try { return sim.load(raw); } catch { return null; }
}
export function saveGame(sim: SimApi, g: Game) { try { write(SAVE, sim.save(g)); } catch (e) { console.warn(e); } }
export function loadPrefs(): Prefs { try { return { ...blank(), ...JSON.parse(read(PREFS) ?? '{}') as Partial<Prefs> }; } catch { return blank(); } }
export const savePrefs = (p: Prefs) => write(PREFS, JSON.stringify(p));
