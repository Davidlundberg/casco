/** Once Boston is free the regulars come back by sea. This is the player's own story, and is never called history. */
import type { Game, PlaceId } from '../types';
import { CROWN, LAST_LANDING, PORT_IDS } from './data';
import { defence, skill } from './fight';
import { companies, companiesAt, crownAt, fmt, hid, nameOf, plural, rand, whenOf, word } from './lib';

export const landingWords = (to: PlaceId, men: number): string => `The fleet puts ${fmt(men)} regulars ashore at ${nameOf(to)}.`;

/** where it will land: Boston before others, and a port of ours that few men guard before one that is full of them */
function goal(g: Game): PlaceId {
  const free = PORT_IDS.filter((p) => !crownAt(g, p)), ours = free.filter((p) => g.places[p].held);
  const value = (p: PlaceId): number => (0.4 + rand(g)) * (p === 'boston' ? 2 : 1) / (1 + defence(g, p, companiesAt(g, p)) / 1500);
  return (ours.length ? ours : free).map((p) => ({ p, v: value(p) })).sort((a, b) => b.v - a.v)[0].p;
}

/** the regulars have been driven into the sea: the next fleet is larger, and the last one still comes in time to be fought */
export function sail(g: Game): void {
  const h = hid(g), { men, more, late, sails, meets, most } = CROWN[g.level].fleet;
  h.evacuated = true;
  h.around = 0;
  const lands = Math.min(LAST_LANDING, g.turn + sails);
  if (lands <= g.turn || h.fleets >= most) return;
  const army = companies(g).reduce((n, c) => n + c.men * skill(c), 0), sent = Math.max(men, (army * meets) / 100) + more * h.fleets + late * lands;
  h.fleet = { to: goal(g), men: Math.round(sent / 50) * 50, lands };
  h.fleets += 1;
  word(g, h.fleet.to, false, `A new fleet is seen at sea with ${fmt(h.fleet.men)} regulars. It steers for ${nameOf(h.fleet.to)}.`);
}

/** seasons still to play before they are ashore; 1 = they land when this season ends */
export function fleetOf(g: Game): Game['fleet'] {
  const f = hid(g).fleet;
  if (!f) return null;
  const turns = f.lands - g.turn + (g.phase === 'news' || g.phase === 'battle' ? 0 : 1);
  const when = turns <= 1 ? 'when this season ends' : `in ${plural(turns, 'season')}, at the end of ${whenOf(f.lands)}`;
  return { to: f.to, men: f.men, turns, text: `A fleet with ${fmt(f.men)} regulars is at sea. They land at ${nameOf(f.to)} ${when}, and hold the town until you drive them out.` };
}
