/** Short ways through a game, shared by the rule tests. */
import { expect } from 'vitest';
import { sim } from '../../src/cause/sim';
import { hid } from '../../src/cause/sim/lib';
import type { Game, Level, PlaceId } from '../../src/cause/types';

/** past the card (its first open answer), any picking, to the orders */
export function toOrders(g: Game): Game {
  for (let n = 0; n < 40 && g.phase !== 'orders' && g.phase !== 'end'; n++) {
    if (g.phase === 'card') {
      if (g.card!.answers.length && !g.card!.after) expect(sim.answer(g, g.card!.answers.find((a) => !a.blocked)!.id)).toBeNull();
      sim.read(g);
    } else if (g.phase === 'pick') expect(sim.choose(g, g.pick!.places.find((p) => !g.pick!.chosen.includes(p))!)).toBeNull();
    else if (g.phase === 'news') sim.read(g);
    else if (g.phase === 'battle') { sim.leave(g); sim.leaveField(g); }
  }
  return g;
}
export const start = (seed = 1, level: Level = 'fair'): Game => toOrders(sim.create(seed, level));
/** end the season and leave every fight to the men */
export const end = (g: Game): void => {
  sim.end(g);
  while ((g.phase as string) === 'battle') { sim.leave(g); sim.leaveField(g); }
};
/** London has had enough, and the port is shut when the season ends */
export const shutPort = (g: Game): Game => {
  g.patience = Math.min(g.patience, 2);
  hid(g).shutAt = g.turn + 1;
  season(g);
  expect(g.shut).toBe(true);
  return g;
};
export const season = (g: Game): Game => { sim.end(g); return toOrders(g); };
export const ok = (g: Game, key: string): void => { expect(sim.give(g, key)).toBeNull(); };
export const company = (g: Game, name: string): string => g.forces.find((f) => f.name.startsWith(name))!.id;
/** a card can answer for the test; put the state where the test needs it */
export const set = (g: Game, place: PlaceId, support: number): void => { g.places[place].support = support; };
export const seatAll = (g: Game, id: 'hancock' | 'warren' | 'knox' | 'washington', out: 'franklin' | 'revere' | 'jadams' | null = null): void => {
  g.people[id].known = true;
  expect(sim.seat(g, id, out)).toBeNull();
};
