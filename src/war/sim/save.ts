/** A save is the war and a sum of it, so a cut or altered one is refused. */
import type { War } from '../types';
import { COLONY_IDS, PERSON_IDS, TOWN_IDS } from './data';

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
const arr = Array.isArray;

function whole(w: unknown): w is War {
  if (!obj(w) || w.v !== 2 || !num(w.seed) || !num(w.rng) || !['easy', 'fair', 'hard'].includes(w.level as string)) return false;
  if (!['news', 'orders', 'playing', 'battle', 'mirror', 'end'].includes(w.phase as string)) return false;
  const { towns, people, armies, stores, income, when, hidden, colonies, nations, roads, policies } = w;
  if (!obj(towns) || !obj(people) || !obj(stores) || !obj(income) || !obj(when) || !obj(hidden) || !arr(armies)) return false;
  if (!['coin', 'powder', 'influence'].every((k) => num(stores[k]) && num(income[k]))) return false;
  if (!num(when.n) || !num(when.month) || !num(when.year) || typeof w.war !== 'boolean' || !num(w.temper) || !num(w.will)) return false;
  if (![w.rumour, w.temperSays, w.willSays].every((s) => typeof s === 'string')) return false;
  if (!TOWN_IDS.every((id) => { const t = towns[id]; return obj(t) && num(t.lean) && num(t.size) && num(t.places) && arr(t.built) && arr(t.roads); })) return false;
  if (!PERSON_IDS.every((id) => { const p = people[id]; return obj(p) && num(p.trust) && typeof p.alive === 'boolean' && typeof p.held === 'boolean'; })) return false;
  if (!armies.every((a) => obj(a) && typeof a.id === 'string' && num(a.men) && num(a.drill) && num(a.spirit) && num(a.guns) && TOWN_IDS.includes(a.at as never))) return false;
  if (!arr(colonies) || colonies.length !== COLONY_IDS.length || !colonies.every((c) => obj(c) && num(c.lean))) return false;
  if (!arr(nations) || nations.length !== 3 || !arr(roads) || roads.length !== 3 || !arr(policies) || policies.length !== 3) return false;
  if (![w.orders, w.news, w.mirrors, w.chronicle, hidden.queue, hidden.beats, hidden.flags, hidden.seen, hidden.pending, hidden.warned, hidden.notices, hidden.was].every(arr)) return false;
  if (w.phase === 'battle' && (!obj(w.battle) || !obj(hidden.fight))) return false;
  if (w.phase === 'end' && !obj(w.ending)) return false;
  return obj(hidden.aim) && obj(hidden.cool) && obj(hidden.envoys) && obj(hidden.carry) && num(hidden.mood) && obj(hidden.tally) && arr(hidden.ships) && arr(hidden.standing) && arr(hidden.kept) && num(hidden.sent) && num(hidden.debt);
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
