/** Who sits in which chair, a change at the table, and taking it back. */
import type { Game, PersonId, Sim } from '../types';
import type { Screens } from './app-save';

export interface TableCtx { g(): Game; kept(): Screens; say(text: string): void; changed(): void }

export function createTable(sim: Sim, { g, kept, say, changed }: TableCtx) {
  /** everyone keeps their chair; a newcomer takes the empty one */
  function chairs() {
    const sitting = Object.values(g().people).filter((p) => p.seated && !p.fallen).map((p) => p.id);
    const next = Array.from({ length: 5 }, (_, i) => { const id = kept().chairs[i]; return id && sitting.includes(id) ? id : null; });
    for (const id of sitting) if (!next.includes(id) && next.includes(null)) next[next.indexOf(null)] = id;
    kept().chairs = next;
    return next;
  }
  return {
    chairs,
    seat(who: PersonId, out: PersonId | null) {
      chairs();
      const no = sim.seat(g(), who, out);
      if (no) say(no);
      else {
        // the newcomer sits down where the other one sat
        if (out) kept().chairs = kept().chairs.map((id) => (id === out ? who : id));
        kept().tabled = g().turn;
      }
      changed();
    },
    back() {
      const before = chairs().join();
      sim.undo(g(), 'table');
      if (chairs().join() !== before) kept().tabled = null;
      changed();
    },
  };
}
