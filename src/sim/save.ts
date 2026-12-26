import type { TownState } from '../types';
import { PLOTS } from '../layout';
import { BUILDINGS } from './balance';
import { EVENTS } from './events';

export const save = (s: TownState): string => JSON.stringify(s);

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const frac = (v: unknown) => num(v) && v >= 0 && v <= 1;

function valid(d: unknown): d is TownState {
  if (!isObj(d) || d.version !== 1) return false;
  if (!num(d.seed) || !num(d.time) || d.time < 0 || !num(d.raidsLost)) return false;
  const res = d.res;
  if (!isObj(res) || !['food', 'timber', 'coin'].every((r) => num(res[r]) && (res[r] as number) >= 0)) return false;
  if (!Array.isArray(d.plots) || d.plots.length !== PLOTS.length) return false;
  for (let i = 0; i < PLOTS.length; i++) {
    const p = d.plots[i];
    if (!isObj(p) || p.id !== PLOTS[i]!.id) return false;
    const b = p.building;
    if (b === null) continue;
    if (!isObj(b) || typeof b.type !== 'string' || !Object.prototype.hasOwnProperty.call(BUILDINGS, b.type)) return false;
    if (BUILDINGS[b.type as keyof typeof BUILDINGS].kind !== PLOTS[i]!.kind) return false;
    if ((b.level !== 1 && b.level !== 2) || !frac(b.progress) || typeof b.damaged !== 'boolean') return false;
  }
  const st = d.stockade;
  if (!isObj(st) || ![0, 1, 2].includes(st.level as number) || !frac(st.progress)) return false;
  if (!Array.isArray(d.companies) || d.companies.length > 4) return false;
  if (!d.companies.every((c) => isObj(c) && typeof c.id === 'string' && typeof c.name === 'string'
    && typeof c.captain === 'string' && num(c.veteran))) return false;
  if (d.pendingEvent !== null && !(typeof d.pendingEvent === 'string' && Object.prototype.hasOwnProperty.call(EVENTS, d.pendingEvent))) return false;
  if (!Array.isArray(d.seenEvents) || !d.seenEvents.every((e) => typeof e === 'string')) return false;
  if (!isObj(d.flags) || !Object.values(d.flags).every(num)) return false;
  return d.phase === 'growing' || d.phase === 'raid' || d.phase === 'won';
}

export function load(json: string): TownState | null {
  try {
    const d: unknown = JSON.parse(json);
    if (!valid(d)) return null;
    // a battle is not saved: an interrupted raid is called again
    if (d.phase === 'raid') d.phase = 'growing';
    // orders are a convenience: anything odd is dropped rather than losing the village
    if (d.orders !== undefined) d.orders = (Array.isArray(d.orders) ? d.orders : []).filter((o) => isObj(o)
      && (o.at === 'stockade' || PLOTS.some((p) => p.id === o.at))
      && (o.type === null || (typeof o.type === 'string' && Object.prototype.hasOwnProperty.call(BUILDINGS, o.type))));
    return d;
  } catch {
    return null;
  }
}
