/** The battle screen while there is one: every command goes to the rules, and the screen is shown the result. */
import type { Game, Sim } from '../types';
import { createField } from './field';
import type { FieldScreen } from './parts';

interface FieldOn {
  g(): Game; save(): void; say(text: string): void;
  /** put the screen into the page */
  place(el: HTMLElement): void;
  /** the fight is over and left: the season goes on */
  done(): void;
}

export function createFieldSlot(sim: Sim, on: FieldOn) {
  let field: FieldScreen | null = null;
  const show = () => field?.set(on.g().battle!, on.g().season);
  const fight = (act: () => unknown) => () => { const no = act(); if (typeof no === 'string') on.say(no); on.save(); show(); };
  function close() {
    field?.dispose();
    field?.el.remove();
    field = null;
  }
  function open() {
    if (field) return;
    field = createField({
      command: fight(() => sim.command(on.g())),
      leave: fight(() => sim.leave(on.g())),
      order: (w, t) => fight(() => sim.order(on.g(), w, t))(),
      shift: (from, to) => fight(() => sim.shift(on.g(), from, to))(),
      round: fight(() => sim.round(on.g())),
      retreat: fight(() => sim.retreat(on.g())),
      close: () => { close(); sim.leaveField(on.g()); on.done(); },
    });
    on.place(field.el);
    show();
  }
  return { open, close, get shown() { return !!field; } };
}
