/** A town won over gives something at once, one time, by what it is good for. */
import type { Beat, War } from '../types';
import { GIFTS, TOWN_IDS } from './data';
import { gain, hid, isOurs, nameOf, note } from './lib';
import { muster } from './terms';

export function welcome(w: War, beats: Beat[]): void {
  const h = hid(w);
  for (const id of TOWN_IDS) {
    const g = GIFTS[id];
    if (!g || h.won.includes(id) || !isOurs(w.towns[id])) continue;
    h.won.push(id);
    const N = nameOf(id);
    if (g.men) {
      muster(w, id, g.men, beats);
      beats[beats.length - 1]!.text = `${N} is with us: ${g.men} men, ${g.from}.`;
    } else {
      const coin = g.coin ?? 0, powder = g.powder ?? 0;
      gain(w, coin, powder);
      beats.push({ kind: 'stores', coin, powder, men: 0, text: `${N} is with us: ${coin ? `${coin} coin` : `${powder} powder`} ${g.from}.` });
    }
    note(w, `${N} came over to us.`);
  }
}
