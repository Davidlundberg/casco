/** A small invented calendar, so the rule tests do not depend on the real one. */
import { sim, useCalendar } from '../../src/war/sim';
import type { FixedEvent } from '../../src/war/sim/calendar-types';
import type { War } from '../../src/war/types';

export const FIXTURE: FixedEvent[] = [
  {
    id: 'first', year: 1765, month: 9, by: 'adams', title: 'A first card', text: 'Test.', arrive: { temper: 10, flag: 'seen-first' },
    choices: [
      { key: 'a', title: 'Do it', fx: { coin: 5, will: -20, colonies: { va: 10 }, lean: { boston: 10 }, trust: { adams: 10 }, flag: 'did-it' }, real: true },
      { key: 'b', title: 'Leave it', fx: { coin: -3 } },
    ],
    mirror: { title: 'The first', happened: 'A test line.' },
  },
  { id: 'gated', year: 1766, month: 1, by: null, title: 'Gated', text: 'Test.', when: ['did-it', '!war', '!troops'], choices: [{ key: 'ok', title: 'Fine', fx: { powder: 2 } }, { key: 'no', title: 'No', fx: {} }] },
  { id: 'never', year: 1766, month: 1, by: null, title: 'Never', text: 'Test.', when: ['troops'], choices: [{ key: 'ok', title: 'Fine', fx: {} }, { key: 'no', title: 'No', fx: {} }] },
  { id: 'meet', year: 1774, month: 9, by: 'jadams', title: 'Meet', text: 'Test.', when: ['congress'], choices: [{ key: 'ok', title: 'Fine', fx: {} }, { key: 'no', title: 'No', fx: {} }] },
];

export const must = (e: string | null): void => { if (e) throw new Error(e); };

/** answer everything with the first answer, so orders can be given */
export function clear(w: War): War {
  while (w.phase === 'news') must(sim.answer(w, w.news[0]!.choices[0]!.key));
  return w;
}

/** a war at its first orders, with nothing in the way */
export function fresh(seed = 1, level: War['level'] = 'fair'): War {
  useCalendar([]);
  const w = clear(sim.create(seed, level));
  w.stores = { coin: 90, powder: 90, influence: 30 };
  return w;
}

/** play on to the next turn of orders, seeing off battles and mirrors */
export function next(w: War): War {
  sim.play(w);
  for (let i = 0; i < 40; i++) {
    if (w.phase === 'battle') {
      if (w.battle!.over) sim.go(w);
      else must(sim.tactic(w, w.battle!.orders.find((o) => !o.blocked)!.id));
    } else if (w.phase === 'mirror') sim.go(w);
    else break;
  }
  return clear(w);
}
