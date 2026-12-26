import type { Beat, War, WarSim } from '../types';
import { choices, give, undo } from './choices';
import { create } from './create';
import { closeBattle, tactic } from './fight';
import { hint } from './hint';
import { hid } from './lib';
import { applyNews } from './news';
import { join, SEASON_BEATS } from './join';
import { welcome } from './welcome';
import { load, save } from './save';
import { run } from './season';

/** run on, and tell it within what is left of the season's nine beats */
function tell(w: War, beats: Beat[]): Beat[] {
  const n = w.season.n, h = hid(w);
  run(w, beats);
  const paused = w.season.n === n && (w.phase === 'battle' || w.phase === 'mirror');
  const left = SEASON_BEATS - h.shown;
  const out = join(beats, paused ? Math.ceil(left / 2) : left);
  h.shown = w.season.n === n ? h.shown + out.length : 0;
  return out;
}

/**
 * In phase 'mirror' the one to show is the last of w.mirrors; go() closes it.
 * March orders are listed at the town marched to.
 */
export const sim: WarSim = {
  create,
  choices,
  hint,
  give,
  undo,
  answer(w: War, choice: string): string | null {
    const n = w.phase === 'news' ? w.news[0] : undefined;
    if (!n) return 'There is no news to answer.';
    if (!n.choices.some((c) => c.key === choice)) return 'That is not one of the answers.';
    applyNews(w, choice, hid(w).beats);
    welcome(w, hid(w).beats);
    w.news.shift();
    if (!w.news.length) w.phase = 'orders';
    return null;
  },
  play(w: War): Beat[] {
    if (w.phase !== 'orders') return [];
    const beats: Beat[] = hid(w).beats.splice(0);
    w.phase = 'playing';
    hid(w).stage = 0;
    return tell(w, beats);
  },
  tactic,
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
