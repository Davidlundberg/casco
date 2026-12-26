/** The moment the first shots are fired: the country turns out. */
import type { Beat, TownId, War } from '../types';
import { TOWN_IDS } from './data';
import { addLean, has, hid, nameOf, newArmy, note, ourArmies, ourTowns } from './lib';

export function startWar(w: War, where: TownId, beats: Beat[]): void {
  if (w.war) return;
  w.war = true;
  hid(w).warAt = w.season.n;
  if (w.season.n < 2) {
    for (const id of TOWN_IDS) if (w.towns[id].lean < 34 && id !== 'ticonderoga') addLean(w, id, -8);
    beats.push({ kind: 'word', text: 'It came early. Waverers think we fired too soon.' });
  }
  let men = ourTowns(w).reduce((n, t) => n + 250 + t.lean * 5 + (has(w, t.id, 'drill') ? 250 : 0), 0);
  if (has(w, 'boston', 'cellars')) men += 800;
  men = Math.round(men / 100) * 100;
  let ward = ourArmies(w).find((a) => a.id === 'ward');
  ward ??= newArmy(w, 'ward', "Ward's militia", 'Artemas Ward', null, 0, 'cambridge', 25);
  ward.drill = Math.round((ward.drill * ward.men + 22 * men) / Math.max(1, ward.men + men));
  ward.men += men;
  ward.at = 'cambridge';
  ward.spirit = Math.max(ward.spirit, 70);
  beats.push({ kind: 'stores', powder: 0, coin: 0, men, text: `The country turns out. ${men} men come in to Cambridge.` });
  note(w, `War began at ${nameOf(where)}. ${men} men turned out.`);
}
