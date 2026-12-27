/** What a news answer does, applied and put into plain words. */
import type { Beat, PersonId, TownId, War } from '../types';
import type { Fx } from './calendar-types';
import { COLONIES, PEOPLE, TOWNS, TOWN_IDS } from './data';
import { addColonies, addColony, addLean, addTemper, addWill, clamp, dial, gain, hid, note } from './lib';

const townsFor = (key: string): TownId[] => (key === 'all' ? TOWN_IDS.filter((t) => t !== 'ticonderoga')
  : key === 'ports' ? TOWN_IDS.filter((t) => TOWNS[t].port)
  : key === 'inland' ? TOWN_IDS.filter((t) => !TOWNS[t].port && t !== 'ticonderoga') : [key as TownId]);

/** an event's effect at this level: what is applied is what the card says */
export function scaled(w: War, fx: Fx): Fx {
  const k = dial(w).news;
  const by = (n: number, f: number): number => Math.sign(n) * Math.max(1, Math.round(Math.abs(n) * f));
  // a lean moves by 3 or more, or not at all
  const lean = (n: number, f: number): number => {
    const v = Math.round(Math.abs(n) * f);
    return Math.sign(n) * (v >= 3 ? v : Math.abs(n) >= 8 ? 3 : 0);
  };
  const out: Fx = { ...fx };
  if (fx.will) out.will = by(fx.will, k.will);
  if (fx.temper) out.temper = by(fx.temper, k.temper);
  if (typeof fx.colonies === 'number') out.colonies = lean(fx.colonies, k.colonies);
  else if (fx.colonies) out.colonies = Object.fromEntries(Object.entries(fx.colonies).map(([id, n]) => [id, lean(n, k.colonies * 2)]));
  if (fx.lean) out.lean = Object.fromEntries(Object.entries(fx.lean).map(([id, n]) => [id, n ? Math.sign(n) * Math.max(3, Math.abs(n)) : 0]));
  return out;
}

export function applyFx(w: War, fx: Fx, beats: Beat[], what: string): void {
  const coin = fx.coin ?? 0, powder = fx.powder ?? 0, influence = fx.influence ?? 0;
  if (coin || powder || influence) {
    gain(w, coin, powder, influence);
    beats.push({ kind: 'stores', coin, powder, influence, men: 0, text: `${what}: ${describe({ coin, powder, influence })}` });
  }
  if (fx.temper) addTemper(w, fx.temper);
  if (fx.will) addWill(w, fx.will);
  if (typeof fx.colonies === 'number') addColonies(w, fx.colonies);
  else if (fx.colonies) for (const [id, d] of Object.entries(fx.colonies)) addColony(w, id, d);
  for (const [key, d] of Object.entries(fx.lean ?? {})) for (const t of townsFor(key)) if (w.towns[t]) addLean(w, t, d ?? 0);
  for (const [p, d] of Object.entries(fx.trust ?? {})) {
    const person = w.people[p as PersonId];
    if (person) person.trust = clamp(person.trust + (d ?? 0), 0, 100);
  }
  if (fx.flag && !hid(w).flags.includes(fx.flag)) hid(w).flags.push(fx.flag);
  if (fx.note) note(w, fx.note);
}

const stores = (n: number | undefined, what: string): string => (!n ? '' : n > 0 ? `Gain ${n} ${what}.` : `Costs ${-n} ${what}.`);
const moves = (who: string, n: number | undefined, up: string, down: string): string => (!n ? '' : `${who} ${n > 0 ? up : down} ${Math.abs(n)}.`);

export function describe(fx: Fx): string {
  const parts = [
    stores(fx.coin, 'coin'), stores(fx.powder, 'powder'), stores(fx.influence, 'influence'),
    moves("The Crown's temper", fx.temper, 'rises', 'falls'),
    moves("London's will", fx.will, 'rises', 'falls'),
  ];
  if (typeof fx.colonies === 'number') parts.push(moves('The other colonies', fx.colonies, 'warm', 'cool'));
  else for (const [id, d] of Object.entries(fx.colonies ?? {})) parts.push(moves(COLONIES.find((c) => c[0] === id)?.[1] ?? id, d, 'warms', 'cools'));
  for (const [key, d] of Object.entries(fx.lean ?? {})) {
    if (key === 'all') parts.push(moves('Every town', d, 'warms', 'cools'));
    else if (key === 'ports') parts.push(moves('The ports', d, 'warm', 'cool'));
    else if (key === 'inland') parts.push(moves('The inland towns', d, 'warm', 'cool'));
    else parts.push(moves(TOWNS[key as TownId]?.name ?? key, d, 'warms', 'cools'));
  }
  for (const [p, d] of Object.entries(fx.trust ?? {})) if (d) parts.push(`${PEOPLE[p as PersonId]?.name ?? p} trusts you ${d > 0 ? 'more' : 'less'}.`);
  return parts.filter(Boolean).join(' ') || 'Nothing changes now.';
}
