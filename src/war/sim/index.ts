/** The campaign rules, behind the contract in ../types.ts. */
import type { Beat, Policy, War, WarSim } from '../types';
import { abroad, choices, give, undo } from './choices';
import { create } from './create';
import { closeBattle, tactic } from './fight';
import { hint } from './hint';
import { join } from './join';
import { hid } from './lib';
import { applyAnswer, recard } from './news';
import { refresh } from './roads';
import { forecast } from './upkeep';
import { load, save } from './save';
import { run } from './turn';

export { useCalendar } from './news';

/** keep the screen's words and bars true after anything that may change them */
const after = <T>(w: War, out: T): T => { refresh(w); return out; };

function tell(w: War, beats: Beat[]): Beat[] {
  run(w, beats);
  return after(w, join(beats));
}

/**
 * In phase 'mirror' the one to show is the last of w.mirrors; go() closes it.
 * March and attack orders are listed at the town marched to.
 */
export const sim: WarSim = {
  create,
  choices,
  abroad,
  hint,
  give: (w, key) => after(w, give(w, key)),
  undo: (w, key) => after(w, undo(w, key)),
  policy(w: War, id: Policy['id']): string | null {
    if (w.phase !== 'orders' && w.phase !== 'news') return w.phase === 'end' ? 'The war is over.' : 'Wait until this is settled.';
    const p = w.policies.find((x) => x.id === id);
    if (!p) return 'There is no such choice.';
    if (p.blocked) return p.blocked;
    p.on = !p.on;
    return after(w, null);
  },
  answer(w: War, choice: string): string | null {
    const n = w.phase === 'news' ? w.news[0] : undefined;
    if (!n) return 'There is no news to answer.';
    if (!n.choices.some((c) => c.key === choice)) return 'That is not one of the answers.';
    applyAnswer(w, n, choice, hid(w).beats);
    w.news.shift();
    recard(w);
    if (!w.news.length) w.phase = 'orders';
    return after(w, null);
  },
  play(w: War): Beat[] {
    if (w.phase !== 'orders') return [];
    const beats = hid(w).beats.splice(0);
    w.phase = 'playing';
    hid(w).stage = 0;
    hid(w).standing = hid(w).queue.filter((q) => /^guard\|[a-z]+\|[a-z]+$/.test(q.key)).map((q) => q.key);
    hid(w).shown = { ...forecast(w), debt: hid(w).debt > 0 };
    return tell(w, beats);
  },
  tactic: (w, t) => after(w, tactic(w, t)),
  go(w: War): Beat[] {
    const beats: Beat[] = [];
    if (w.phase === 'battle' && w.battle?.over) closeBattle(w, beats);
    else if (w.phase !== 'mirror') return beats;
    w.phase = 'playing';
    return tell(w, beats);
  },
  save,
  load,
};
