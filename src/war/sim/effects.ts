/** Carrying out one queued order. An order that no longer makes sense says so and does nothing. */
import type { Army, Beat, PersonId, TownId, War } from '../types';
import { raiseMen } from './choices';
import { BUILDS, COMMANDERS, TOWNS, type Build, type CommanderId } from './data';
import { startBattle } from './fight';
import { addLean, armiesAt, clamp, garrison, hid, nameOf, newArmy, note, ourArmies, ourMen, reach, short } from './lib';
import { lines, odds } from './odds';
import { away, sore, terms } from './terms';
import { slight } from './news';
import { leaveByGuns } from './crown';
import { fort } from './mirrors';

const word = (beats: Beat[], text: string, town?: TownId): void => { beats.push({ kind: 'word', text, town }); };

export function runOrder(w: War, key: string, beats: Beat[]): void {
  const [kind, town, arg] = key.split('|') as [string, TownId, string];
  const t = w.towns[town];
  const army = ourArmies(w).find((a) => a.id === arg);
  if (kind === 'build') {
    if (t.held === 'crown' && town !== 'boston') return word(beats, `The regulars hold ${nameOf(town)}. Nothing is built.`, town);
    const b = arg as Build;
    t.built.push(BUILDS[b].done);
    beats.push({ kind: 'built', town, text: `${nameOf(town)} has its ${BUILDS[b].done}.` });
    const g = garrison(w), more = b === 'press' ? 200 : b === 'committee' ? 150 : 0;
    if (g && more) { g.men += more; word(beats, `Gage takes note and brings in ${more} more regulars.`, 'boston'); }
    if (b === 'meeting') {
      addLean(w, town, 10, beats, `${nameOf(town)} has a place to meet.`);
      const other = sore(w, town);
      addLean(w, other, -3, beats, `Crown men in ${nameOf(other)} grumble.`);
    }
    return;
  }
  if (kind === 'send') return send(w, town, arg, beats);
  if (kind === 'dig' && arg === 'raid') return raid(w, beats);
  if (kind === 'march') {
    if (!army) return word(beats, 'That army is gone.', town);
    return march(w, army, town, beats);
  }
  if (kind === 'dig' && arg === 'heights') return heights(w, beats);
  if (kind === 'raise' && arg.startsWith('new-')) {
    const id = arg.slice(4) as CommanderId, c = COMMANDERS[id];
    if (t.held === 'crown') return word(beats, `${c.leader} cannot muster under the regulars.`, town);
    newArmy(w, id, c.name, c.leader, null, c.men, town, c.drill, 70);
    beats.push({ kind: 'stores', powder: 0, coin: 0, men: c.men, text: `${c.leader} takes the field with ${c.men} men.` });
    note(w, `${c.leader} raised ${c.men} men at ${nameOf(town)}.`);
    return;
  }
  if (!army || army.at !== town) return word(beats, 'Those men have moved.', town);
  if (kind === 'raise') {
    const n = raiseMen(w, town);
    army.drill = Math.round((army.drill * army.men + 20 * n) / (army.men + n));
    army.men += n;
    beats.push({ kind: 'stores', powder: 0, coin: 0, men: n, text: `${n} men join ${army.leader} at ${nameOf(town)}.` });
  } else if (kind === 'drill') {
    army.drill = clamp(army.drill + 15, 0, 100);
    army.spirit = clamp(army.spirit + 5, 0, 100);
    word(beats, `${short(army)}'s men drill at ${nameOf(town)}. Drill is now ${army.drill}.`, town);
  } else {
    army.dug = true;
    word(beats, `${short(army)}'s men dig in at ${nameOf(town)}.`, town);
  }
}

function march(w: War, army: Army, town: TownId, beats: Beat[]): void {
  const t = w.towns[town], from = army.at;
  const foe = w.armies.find((a) => a.side === 'crown' && a.at === town);
  if (!(town === 'boston' && garrison(w)) && !reach(w, from, 2, 'us').includes(town)) return word(beats, `The road to ${nameOf(town)} is closed.`, town);
  if ((foe || t.held === 'crown') && !w.war) return word(beats, 'Our men stop short of the regulars.', town);
  army.dug = false;
  const wash = w.people.washington, rash = !!foe && (foe.id === 'garrison' ? odds(w).words.startsWith('Against') : army.men < foe.men * 0.9);
  if (rash && wash.here && wash.trust < 40) {
    for (const a of foe!.id === 'garrison' ? lines(w) : [army]) a.spirit = clamp(a.spirit - 20, 0, 100);
    word(beats, 'Washington calls the attack folly, and the men hear him.', town);
  }
  if (rash) slight(w, 15);
  beats.push({ kind: 'move', army: army.id, from, to: town, text: `${army.leader} marches for ${nameOf(town)} with ${army.men} men.` });
  if (foe?.id === 'garrison') return startBattle(w, town, 'storm', 'us', foe.id, from, lines(w).map((a) => a.id));
  if (foe) return startBattle(w, town, 'field', 'us', foe.id, from, [army.id, ...armiesAt(w, town).map((a) => a.id)]);
  army.at = town;
  if (t.held === 'crown') { t.held = 'us'; addLean(w, town, 15, beats, `${nameOf(town)} is ours again.`); }
  else if (town === 'ticonderoga') { t.held = 'us'; addLean(w, town, 130, beats, 'The fort on the lake is taken.'); fort(w, 'You took Ticonderoga without a shot.'); }
  else if (t.lean < 34) addLean(w, town, -4, beats, 'They do not care for soldiers in the street.');
}

function send(w: War, town: TownId, arg: string, beats: Beat[]): void {
  const [who, id] = arg.split(':') as [PersonId, string];
  const p = w.people[who], t = w.towns[town];
  if (!p.alive) return;
  const term = terms(w, town, who).find((x) => x.id === id);
  p.trust = clamp(p.trust + 4, 0, 100);
  if (away(w, who)) word(beats, `A letter from ${p.name} reaches ${nameOf(town)}.`, town);
  else {
    p.at = town;
    beats.push({ kind: 'ride', person: who, to: town, text: `${p.name} sets out for ${nameOf(town)}.` });
  }
  if (!term || (t.held === 'crown' && town !== 'boston')) return word(beats, `${p.name} can do nothing at ${nameOf(town)} now.`, town);
  term.run(w, beats);
}

/** boats among the islands: stock and hay denied to the town */
function raid(w: War, beats: Beat[]): void {
  const g = garrison(w);
  if (!g) return;
  const lost = Math.round(g.men / 20);
  g.men -= lost;
  g.spirit = clamp(g.spirit - 6, 20, 100);
  hid(w).raids++;
  word(beats, `Whaleboats strip the islands. The regulars go hungry, and ${lost} fall sick.`, 'boston');
}

function heights(w: War, beats: Beat[]): void {
  const g = garrison(w);
  const lines = armiesAt(w, 'cambridge').concat(armiesAt(w, 'charlestown'));
  const gunners = lines.filter((a) => a.guns >= 10);
  if (!g || !gunners.length) return word(beats, 'The guns are not there to mount.', 'boston');
  word(beats, 'In one night the guns go up on the Heights above the harbour.', 'boston');
  const men = lines.reduce((n, a) => n + a.men, 0);
  if (men >= g.men * 0.9 || ourMen(w) >= g.men * 1.8) return leaveByGuns(w, beats);
  word(beats, 'The regulars see how thin we are, and come out to take the Heights.', 'boston');
  for (const a of lines) a.dug = true;
  startBattle(w, TOWNS.boston.roads[0]!, 'heights', 'crown', g.id, 'boston', lines.map((a) => a.id));
}
