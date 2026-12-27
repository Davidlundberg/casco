/** Your war beside what happened. `happened` is taken from docs/HISTORY.md only. */
import type { Battle, Mirror, War } from '../types';
import { HAPPENED } from './history';
import { fmt, hid, nameOf, ourMen } from './lib';
import { monthIndex } from './time';

export function pushMirror(w: War, m: Mirror): void {
  const h = hid(w);
  if (h.seen.includes(`m:${m.id}`)) return;
  h.seen.push(`m:${m.id}`);
  h.pending.push(m);
}

const when = (w: War): string => `${w.when.name.toLowerCase()} ${w.when.year}`;

export function firstShots(w: War, town: Parameters<typeof nameOf>[0]): void {
  pushMirror(w, {
    id: 'firstshot', title: 'The first shots', yours: `War began at ${nameOf(town)} in ${when(w)}.`,
    follows: `The country has turned out. You have ${ourMen(w)} men under arms.`,
    happened: town === 'concord' ? HAPPENED.concord : HAPPENED.elsewhere,
    same: town === 'concord' && Math.abs(w.when.month - monthIndex(1775, 4)) <= 1,
  });
}

export function afterStorm(w: War, b: Battle, won: boolean): void {
  if (!won) return;
  const lost = b.us.start - b.us.men;
  pushMirror(w, {
    id: 'freed', title: 'You stormed Boston', yours: `${fmt(b.us.start)} men went in from Cambridge. The regulars gave up the Neck. You lost ${fmt(lost)} men.`,
    follows: 'The regulars take to their ships.', happened: HAPPENED.stormed, same: false,
  });
}

export function starved(w: War): void {
  pushMirror(w, {
    id: 'freed', title: 'Hunger emptied Boston', yours: `Your lines held the Neck until ${when(w)}, when the hungry regulars took to their ships.`,
    follows: 'Boston is yours without an assault.', happened: HAPPENED.starved, same: false,
  });
}

export function byGuns(w: War): void {
  pushMirror(w, {
    id: 'freed', title: 'The fleet sails', yours: `Your guns on the Heights sent the regulars away in ${when(w)}.`,
    follows: 'News of it travels far.', happened: HAPPENED.freed, same: true,
  });
}

export function fort(w: War): void {
  pushMirror(w, {
    id: 'fort', title: 'The fort on the lake', yours: `You took Ticonderoga in ${when(w)}.`,
    follows: 'Henry Knox can bring its guns to your lines.', happened: HAPPENED.fort, same: true,
  });
}
