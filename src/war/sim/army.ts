/** Orders for the armies: raise, drill, march, dig, attack and raid. Each army does one thing a turn. */
import type { Army, Beat, Stores, TownId, War } from '../types';
import { COMMANDERS, MAX_ARMIES, TOWNS, type CommanderId } from './data';
import { startBattle } from './fight';
import {
  fmt, addLean, addTemper, amt, armiesAt, backing, clamp, colonyWith, crownAt, spiritCap, garrison, hid, isOurs, level, nameOf, newArmy, note, inWords, oddsSays, ourArmies, reach, removeArmy, short, word,
} from './lib';
import { fort } from './mirrors';
import { lines, odds } from './odds';
import { faceDown, needed, postAt } from './posts';
import type { Spec } from './spec';
import { steps } from './time';
import { garrisonLeaves, startWar } from './war';

export function raiseMen(w: War, town: TownId): number {
  const t = w.towns[town];
  const base = 120 + t.size * 90 + Math.max(0, t.lean) * 2 + level(w, town, 'smithy') * 100 + level(w, town, 'drill') * 100;
  return Math.round(base * (w.war ? 1.3 : 0.8) * backing(w) / 50) * 50;
}

const company = (w: War, men: number): number => Math.round(men * backing(w) / 50) * 50;
/** why so many or so few come, in the player's terms */
const country = (w: War): string => `${colonyWith(w)} ${colonyWith(w) === 1 ? 'colony stands' : 'colonies stand'} with you: ${colonyWith(w) < 5 ? 'few will come from outside' : 'more bring more men and better spirit'}.`;

function spec(key: string, kind: Spec['kind'], title: string, does: string, cost: Partial<Stores>, town: TownId, why: string | null,
  run: (w: War, b: Beat[]) => void, more: Partial<Spec> = {}): Spec {
  return { key, kind, group: 'Army', title, does, cost, town, road: 'arms', why, run, ...more };
}

function march(w: War, id: string, town: TownId, beats: Beat[]): void {
  const a = ourArmies(w).find((x) => x.id === id);
  if (!a) return word(beats, 'That army is gone.', town);
  const t = w.towns[town], from = a.at;
  if (!reach(w, from, steps(w), 'us').includes(town)) return word(beats, `The road to ${nameOf(town)} is closed.`, town);
  if ((crownAt(w, town) && (w.war || !postAt(w, town))) || t.held === 'crown') return word(beats, 'Our men stop short of the regulars.', town);
  a.dug = false;
  a.at = town;
  beats.push({ kind: 'move', army: a.id, from, to: town, text: `${a.leader} marches to ${nameOf(town)} with ${fmt(a.men)} men.` });
  if (t.lean < 34) addLean(w, town, -3, beats, 'They do not care for soldiers in the street.');
}

function attack(w: War, ids: string[], town: TownId, beats: Beat[]): void {
  const mine = ourArmies(w).filter((a) => ids.includes(a.id));
  if (!mine.length) return word(beats, 'That army is gone.', town);
  const from = mine[0]!.at;
  if (!w.war) startWar(w, town, beats);
  const foe = crownAt(w, town);
  for (const a of mine) {
    a.dug = false;
    beats.push({ kind: 'move', army: a.id, from: a.at, to: town, text: `${a.leader} goes against ${nameOf(town)} with ${fmt(a.men)} men.` });
  }
  if (foe) return startBattle(w, town, foe.id === 'garrison' ? 'storm' : 'field', 'us', foe.id, from, ids);
  const t = w.towns[town];
  if (t.held === 'crown') { t.held = 'us'; addLean(w, town, town === 'ticonderoga' ? 130 : 12, beats, `${nameOf(town)} is taken.`); if (town === 'ticonderoga') fort(w); }
  for (const a of mine) a.at = town;
}

export function armySpecs(w: War, town: TownId): Spec[] {
  const out: Spec[] = [];
  const t = w.towns[town], N = nameOf(town), g = garrison(w);
  const foe = crownAt(w, town);
  const watch = w.war ? undefined : postAt(w, town);
  const hostile = (!!foe && foe !== watch) || t.held === 'crown';

  for (const [id, c] of Object.entries(COMMANDERS) as [CommanderId, (typeof COMMANDERS)[CommanderId]][]) {
    if (c.town !== town || w.armies.some((a) => a.id === id)) continue;
    const why = ourArmies(w).length >= MAX_ARMIES ? 'Four armies are all you can lead.' : !isOurs(w, town) ? `${N} must warm to you first.` : null;
    out.push(spec(`raise|${town}|new-${id}`, 'raise', `Call ${c.leader.split(' ').pop()} to arms`, `A new company of ${fmt(company(w, c.men))} men. It costs coin every turn. ${country(w)}`,
      { coin: 6, powder: 2 }, town, why, (w, b) => {
        if (w.towns[town].held === 'crown' || ourArmies(w).length >= MAX_ARMIES) return word(b, `${c.leader} cannot muster now.`, town);
        const n = company(w, c.men);
        newArmy(w, id, c.name, c.leader, n, town, c.drill, Math.min(70, spiritCap(w)));
        b.push({ kind: 'stores', coin: 0, powder: 0, influence: 0, men: n, text: `${c.leader} takes the field with ${fmt(n)} men.` });
        note(w, `${c.leader} raised ${fmt(n)} men at ${N}.`);
      }, { says: c.says }));
  }

  for (const a of ourArmies(w)) {
    if (a.at === town) continue;
    if (!reach(w, a.at, steps(w), 'us').includes(town)) {
      // a force on the map that cannot be got at says why
      const far = `Too far. ${short(a)}'s men can go ${inWords(steps(w))} ${steps(w) === 1 ? 'town' : 'towns'} along the roads in a turn.`;
      if (hostile && foe && foe.id !== 'garrison') out.push({ ...attackSpec(w, a, town, foe), why: far });
      else if (!hostile) out.push(spec(`march|${town}|${a.id}`, 'march', `March ${short(a)} to ${N}`, far, {}, town, far, () => {}, { army: a.id, to: town }));
      continue;
    }
    if (!hostile) {
      const near = !w.war && ['boston', 'cambridge', 'charlestown'].includes(town);
      out.push(spec(`march|${town}|${a.id}`, 'march', `March ${short(a)} to ${N}`,
        `${fmt(a.men)} men arrive this turn.${near ? ' Armed men near Boston: temper rises 3.' : ' At home they cost little.'}`, {}, town, null,
        (w, b) => { march(w, a.id, town, b); if (near) addTemper(w, 3); }, { army: a.id, to: town, ...(near ? { heat: 3 } : {}) }));
      continue;
    }
    if (town === 'boston' && g) continue;
    out.push(attackSpec(w, a, town, foe));
  }

  if (town === 'boston' && g) {
    const inLines = lines(w);
    const out2 = ourArmies(w).sort((x, y) => y.men - x.men)[0];
    if (w.war && !inLines.length && out2) out.push(spec(`attack|boston|${out2.id}`, 'attack', 'Storm Boston', 'The army must be before the town.', { powder: 3 }, town,
      'Bring a company to Cambridge or Charlestown first.', () => {}, { army: out2.id }));
    if (inLines.length) {
      const o = odds(w), lead = inLines.slice().sort((x, y) => y.men - x.men)[0]!;
      const busy = inLines.some((a) => a.spent) ? 'Some of the army already has orders.' : null;
      const rash = !o.good && w.people.washington.here;
      out.push(spec(`attack|boston|${lead.id}`, 'attack', 'Storm Boston', `${fmt(o.men)} against ${fmt(o.them)}. ${o.good ? `${o.words}. ` : ''}${o.why}${rash ? ' Washington thinks it rash.' : ''}`,
        { powder: 3 }, town, busy, (w, b) => {
          const g = garrison(w), out = w.armies.find((x) => x.id === 'column');
          if (!g) return word(b, 'There is no one left to storm.', 'boston');
          if (out) { g.men += out.men; removeArmy(w, 'column'); word(b, 'The regulars who were out hurry back into Boston.', 'boston'); }
          attack(w, lines(w).map((x) => x.id), 'boston', b);
        }, { army: lead.id, to: town, ...(w.war ? {} : { starts: true }),
          ...(o.good ? {} : { risk: 'This will likely fail.' }) }));
      const guns = inLines.reduce((n, a) => n + a.guns, 0);
      if (w.war) out.push(spec('dig|boston|heights', 'dig', 'Guns on the Heights', 'Threaten the fleet. The regulars leave or attack.', { coin: 4, powder: 5 }, town,
        busy ?? (guns < 8 ? 'Eight guns are needed in your lines.' : o.men < o.them ? `Your lines are too thin to hold the Heights: ${fmt(o.them)} men are needed.` : null), (w, b) => heights(w, b), { army: lead.id }));
    }
  }

  for (const a of armiesAt(w, town)) {
    const s = short(a);
    if (watch) {
      const men = armiesAt(w, town).reduce((n, x) => n + x.men, 0);
      out.push(spec(`guard|${town}|face:${a.id}`, 'dig', `${s} faces them down at ${N}`,
        `The ${fmt(watch.men)} regulars leave with no shot, and ${N} warms ${amt(w, 8)}. Temper rises 4.`, {}, town,
        men < needed(watch.men) ? `You need ${fmt(needed(watch.men))} men here to face them.` : null, (w, b) => faceDown(w, town, b), { army: a.id, heat: 4 }));
    }
    out.push(spec(`drill|${town}|arm:${a.id}`, 'drill', `Arm and pay ${s}'s men well`, 'Muskets, coats and pay in hand: drill rises 10, spirit 15, and 2 guns come with them.',
      { coin: 25 }, town, w.when.month < (hid(w).cool[`arm:${a.id}`] ?? 0) ? 'They were fitted out not long ago.' : null, (w, b) => {
        const x = ourArmies(w).find((y) => y.id === a.id);
        if (!x) return;
        hid(w).cool[`arm:${a.id}`] = w.when.month + 12;
        x.drill = clamp(x.drill + 10, 0, 100);
        x.spirit = clamp(x.spirit + 15, 0, 100);
        x.guns += 2;
        word(b, `${s}'s men are armed and paid.`, x.at);
      }, { army: a.id }));
    out.push(spec(`guard|${town}|${a.id}`, 'dig', `${s} guards ${N}`, `The town warms ${amt(w, 4)}, up to 50. The regulars cannot post men of their own here, and a smaller column turns back. The order stands until you give another.`, {}, town, null,
      (w, b) => {
        const x = ourArmies(w).find((y) => y.id === a.id);
        if (!x || x.at !== town) return word(b, 'Those men have moved.', town);
        if (w.towns[town].lean < 50) addLean(w, town, Math.min(amt(w, 4), 50 - w.towns[town].lean), b, `${s}'s men stand guard, and ${N} takes heart.`);
        else word(b, `${s}'s men stand guard at ${N}.`, town);
      }, { army: a.id }));
    if (!w.war) out.push(spec(`escort|${town}|${a.id}`, 'dig', `${s} escorts your people at ${N}`, 'Secret work here is safer this turn.', {}, town, null,
      (w, b) => word(b, `${s}'s men walk with your people at ${N}.`, town), { army: a.id }));
    out.push(spec(`raise|${town}|${a.id}`, 'raise', `Enlist men for ${s}`, `About ${fmt(raiseMen(w, town))} more men. ${country(w)}`, { coin: w.war ? 6 : 4, powder: 1 }, town,
      isOurs(w, town) || town === 'boston' ? null : 'Too few here will sign. Win the town first.', (w, b) => {
        const x = ourArmies(w).find((y) => y.id === a.id);
        if (!x || x.at !== town) return word(b, 'Those men have moved.', town);
        const n = raiseMen(w, town);
        x.drill = Math.round((x.drill * x.men + 20 * n) / (x.men + n));
        x.men += n;
        b.push({ kind: 'stores', coin: 0, powder: 0, influence: 0, men: n, text: `${fmt(n)} men join ${x.leader} at ${N}.` });
      }, { army: a.id }));
    if (a.drill < 90) out.push(spec(`drill|${town}|${a.id}`, 'drill', `Drill ${s}'s men`, `Drill ${a.drill} to ${Math.min(100, a.drill + 15)}.`, { coin: w.war ? 2 : 1, powder: 1 }, town, null,
      (w, b) => {
        const x = ourArmies(w).find((y) => y.id === a.id);
        if (!x) return;
        x.drill = clamp(x.drill + 15, 0, 100);
        x.spirit = clamp(x.spirit + 5, 0, 100);
        word(b, `${s}'s men drill. Drill is now ${x.drill}.`, x.at);
      }, { army: a.id }));
    if (!a.dug) out.push(spec(`dig|${town}|${a.id}`, 'dig', `${s} digs in`, 'Lose fewer if attacked here.', { coin: 1 }, town, null,
      (w, b) => {
        const x = ourArmies(w).find((y) => y.id === a.id);
        if (x) { x.dug = true; word(b, `${s}'s men dig in.`, x.at); }
      }, { army: a.id }));
    if (w.war && g && (town === 'charlestown' || town === 'cambridge')) out.push(spec(`attack|${town}|raid:${a.id}`, 'attack', `Raid the islands: ${s}`,
      'Cut their food. The regulars lose one man in thirty. One raid a turn.', { coin: 1, powder: 2 }, town,
      hid(w).queue.some((q) => q.key.includes('|raid:')) ? 'The boats are already out this turn.' : null, (w, b) => {
        const x = garrison(w);
        if (!x) return;
        const lost = Math.round(x.men / 30);
        x.men -= lost;
        x.spirit = clamp(x.spirit - 6, 20, 100);
        hid(w).raids++;
        word(b, `Boats strip the harbour islands. The regulars go hungry and ${fmt(lost)} fall sick.`, 'boston');
      }, { army: a.id }));
  }
  return out;
}

function attackSpec(w: War, a: Army, town: TownId, foe: Army | undefined): Spec {
  const N = nameOf(town), s = short(a);
  const odd = !foe ? 'The place is thinly held' : a.men >= foe.men * 1.3 ? `A fair chance. ${oddsSays(a.men, foe.men).replace(/\.$/, '')}` : a.men < foe.men * 0.9 ? 'Against the odds' : 'A hard fight';
  return spec(`attack|${town}|${a.id}`, 'attack', `Attack ${N} with ${s}`, `${fmt(a.men)}${foe ? ` against ${fmt(foe.men)}` : ' men'}. ${odd}.`, { powder: 1 }, town, null,
    (w, b) => {
      if (!crownAt(w, town) && w.towns[town].held !== 'crown') return word(b, `There is no one to fight at ${N}.`, town);
      if (!reach(w, ourArmies(w).find((y) => y.id === a.id)?.at ?? town, steps(w), 'us').includes(town)) return word(b, `The road to ${N} is closed.`, town);
      attack(w, [a.id], town, b);
    }, { army: a.id, to: town, ...(w.war ? {} : { starts: true }), road: 'arms', ...(foe && a.men < foe.men * 1.3 ? { risk: oddsSays(a.men, foe.men) } : {}) });
}

function heights(w: War, beats: Beat[]): void {
  const g = garrison(w);
  const mine = lines(w);
  if (!g || mine.reduce((n, a) => n + a.guns, 0) < 8) return word(beats, 'The guns are not there to mount.', 'boston');
  if (mine.reduce((n, a) => n + a.men, 0) < g.men) return word(beats, 'Your lines are too thin to hold the Heights.', 'boston');
  word(beats, 'In one night your guns go up on the Heights above the harbour.', 'boston');
  const men = mine.reduce((n, a) => n + a.men, 0);
  if (men >= g.men * 1.2) return garrisonLeaves(w, 'guns', beats);
  word(beats, 'The regulars see how thin your lines are and come out to take the Heights.', 'boston');
  for (const a of mine) a.dug = true;
  startBattle(w, TOWNS.boston.roads[0]!, 'heights', 'crown', g.id, 'boston', mine.map((a) => a.id));
}
