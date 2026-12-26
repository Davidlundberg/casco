/** A save is the war and a sum of it, so a cut or altered one is refused. */
import type { War } from '../types';
import { PERSON_IDS, TOWN_IDS } from './data';

function sum(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export function save(w: War): string {
  const body = JSON.stringify(w);
  return JSON.stringify({ sum: sum(body), war: body });
}

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);

function whole(w: unknown): w is War {
  if (!obj(w) || w.v !== 1 || !num(w.seed) || !num(w.rng) || !['easy', 'fair', 'hard'].includes(w.level as string)) return false;
  if (!['news', 'orders', 'playing', 'battle', 'mirror', 'end'].includes(w.phase as string)) return false;
  const { towns, people, armies, stores, season, hidden } = w;
  if (!obj(towns) || !obj(people) || !obj(stores) || !obj(season) || !obj(hidden) || !Array.isArray(armies)) return false;
  if (!num(stores.coin) || !num(stores.powder) || !num(season.n) || !num(w.ordersMax) || typeof w.war !== 'boolean' || typeof w.rumour !== 'string') return false;
  if (!TOWN_IDS.every((id) => { const t = towns[id]; return obj(t) && num(t.lean) && Array.isArray(t.built) && Array.isArray(t.roads); })) return false;
  if (!PERSON_IDS.every((id) => { const p = people[id]; return obj(p) && num(p.trust) && typeof p.alive === 'boolean'; })) return false;
  if (!armies.every((a) => obj(a) && typeof a.id === 'string' && num(a.men) && num(a.drill) && num(a.spirit) && num(a.guns) && TOWN_IDS.includes(a.at as never))) return false;
  if (![w.orders, w.news, w.mirrors, w.chronicle, hidden.queue, hidden.pending, hidden.seen, hidden.warned, hidden.moved, hidden.beats, hidden.steady, hidden.won].every(Array.isArray)) return false;
  if (w.phase === 'battle' && (!obj(w.battle) || !obj(hidden.fight))) return false;
  return obj(hidden.aim);
}

export function load(s: string): War | null {
  try {
    const o: unknown = JSON.parse(s);
    if (!obj(o) || typeof o.war !== 'string' || o.sum !== sum(o.war)) return null;
    const w: unknown = JSON.parse(o.war);
    return whole(w) ? w : null;
  } catch {
    return null;
  }
}
