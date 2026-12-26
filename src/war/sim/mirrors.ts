/** Your war beside what happened. `happened` is taken from docs/HISTORY.md only. */
import type { Battle, Beat, Mirror, War } from '../types';
import { TOWN_IDS } from './data';
import { addLean, hid, LAST, nameOf, ourMen } from './lib';
import { HAPPENED } from './history';

function push(w: War, m: Mirror): void {
  const h = hid(w);
  // the news keeps its own marks in the same list
  if (h.seen.includes(`m:${m.id}`)) return;
  h.seen.push(`m:${m.id}`);
  h.pending.push(m);
}

export function afterBattle(w: War, kind: string, b: Battle, won: boolean, _beats: Beat[]): void {
  const lostUs = b.us.start - b.us.men, lostThem = b.them.start - b.them.men;
  const h = hid(w);
  const toll = `We lost ${lostUs} men and the regulars ${lostThem}.`;
  if (kind === 'first') {
    push(w, { id: 'firstshot', title: 'The first shots', yours: `War began at ${nameOf(b.town)} in ${w.season.name.toLowerCase()} ${w.season.year}. ${toll}`,
      follows: `The country has turned out. You now have ${ourMen(w)} men under arms.`, happened: b.town === 'concord' ? HAPPENED.concord : HAPPENED.elsewhere,
      same: b.town === 'concord' && w.season.n === 2 && won });
  } else if (kind === 'hill') {
    const dear = lostThem > lostUs * 1.6;
    if (won || dear) h.cautious = 2;
    if (!won) { h.gloom = 2; for (const id of TOWN_IDS) if (id !== 'ticonderoga') addLean(w, id, -4); }
    push(w, { id: 'hill', title: 'The hill above Charlestown', yours: `Your men ${won ? 'held' : 'lost'} the hill. ${toll}`,
      follows: won ? 'The regulars will not march out again for a while.' : h.cautious ? 'They paid dearly and stay in for a while. Fewer of ours enlist, and towns waver.' : 'Towns waver, and fewer men enlist for a while.',
      happened: HAPPENED.hill, same: !won && dear });
  } else if (b.town === 'ticonderoga' && won) fort(w, `You took Ticonderoga. ${toll}`);
  else if (kind === 'storm' && won) {
    const ice = w.season.name === 'Winter', gen = w.season.n >= 4 ? 'Howe' : 'Gage';
    push(w, { id: 'freed', title: ice ? 'You stormed Boston over the ice' : 'You stormed Boston',
      yours: `${b.us.start} men went in from Cambridge before dawn. The regulars gave up the Neck and took to their ships. You lost ${lostUs} men. Wharves and houses burned.`,
      follows: `General ${gen} sails with ${b.them.men} men still under him. ${w.season.n < LAST ? 'He will want another port.' : 'He will be looking for another port.'}`,
      happened: HAPPENED.stormed, same: false });
  } else if (kind === 'storm') {
    h.gloom = 2;
    for (const id of TOWN_IDS) if (id !== 'ticonderoga') addLean(w, id, -6);
    push(w, { id: 'stormlost', title: 'Boston holds', yours: `Your assault on Boston failed. ${toll}`,
      follows: 'Towns waver, and fewer men enlist for a while.', happened: HAPPENED.freed, same: false });
  }
}

export function fort(w: War, yours: string): void {
  push(w, { id: 'fort', title: 'The fort on the lake', yours, follows: 'Send Knox there and the guns can come to Boston.', happened: HAPPENED.fort, same: true });
}

export function heldBack(w: War): void {
  push(w, { id: 'hill', title: 'The hill left alone', yours: 'You did not dig in above Charlestown. No one died for it, and the town still stands.',
    follows: 'The regulars keep all their strength in Boston.', happened: HAPPENED.hill, same: false });
}

export function noGuns(w: War): void {
  push(w, { id: 'nofort', title: 'The guns stay on the lake', yours: 'Winter is over and Ticonderoga is still the Crown’s.',
    follows: 'Any guns from the lake will now come too late to mount.', happened: HAPPENED.fort, same: false });
}

export function quit(w: War): void {
  const raids = hid(w).raids, when = `${w.season.name.toLowerCase()} ${w.season.year}`;
  const starved = raids >= 3;
  push(w, { id: 'freed', title: starved ? 'Hunger emptied Boston' : 'The regulars give up Boston',
    yours: starved ? `You stripped the islands ${raids} times and held the Neck. In ${when} the hungry regulars took to their ships.` : `With the country against them, the regulars left in ${when}.`,
    follows: starved ? 'They sail for Halifax, thin and sick. No port will see them again this spring.' : 'Boston is yours without an assault.', happened: HAPPENED.starved, same: false });
}

export function evacuation(w: War): void {
  for (const id of TOWN_IDS) if (id !== 'ticonderoga') addLean(w, id, 8);
  push(w, { id: 'freed', title: 'The fleet sails', yours: `Your guns on the Heights sent the regulars away in ${w.season.name.toLowerCase()} ${w.season.year}.`,
    follows: 'News of it travels. Every town warms to us.', happened: HAPPENED.freed, same: true });
}
