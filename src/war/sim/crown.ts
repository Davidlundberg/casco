/** The general has one aim at a time, chosen from the temper and the map, with a rumour before it. */
import type { Army, Beat, PersonId, TownId, War } from '../types';
import { TOWNS } from './data';
import { startBattle } from './fight';
import {
  addLean, addTemper, addWill, armiesAt, arrest, clamp, dial, garrison, gain, hid, isOurs, level, nameOf, newArmy, note, ourArmies, rand, reach, removeArmy, word, type Aim,
} from './lib';
import { columnSize, menAt, movePosts, needed, planPosts, pushed } from './posts';
import { garrisonLeaves, landGarrison, startWar } from './war';

export const TROOPS_AT = 35, FORCE_AT = 60, WAR_AT = 85;
const PORTS: TownId[] = ['gloucester', 'plymouth', 'portsmouth', 'newburyport', 'providence', 'salem'];
const STORES = ['powder', 'drill', 'smithy', 'storehouse'] as const;

const defence = (w: War, town: TownId): number =>
  armiesAt(w, town).reduce((n, a) => n + a.men * (0.7 + a.drill / 200) * (a.dug ? 1.3 : 1), 0) * (1 + level(w, town, 'battery') * 0.15);
const sortie = (w: War): number => { const g = garrison(w); return g ? Math.min(Math.round(g.men * 0.4), g.men - 1400, 1800) : 0; };
const stocked = (w: War): TownId[] => reach(w, 'boston', 2, 'crown').filter((t) => isOurs(w, t) && (t === 'concord' || STORES.some((k) => level(w, t, k) > 0)));

function pick<T>(w: War, list: [T, number][]): T {
  let r = rand(w) * list.reduce((n, [, p]) => n + p, 0);
  return (list.find(([, p]) => (r -= p) < 0) ?? list[list.length - 1]!)[0];
}

function options(w: War): [Aim, number][] {
  const g = garrison(w);
  const hold: Aim = { kind: 'garrison', town: 'boston' };
  if (!w.war) {
    if (!g) return [[w.temper >= TROOPS_AT && w.when.month >= hid(w).away ? hold : { kind: 'watch', town: 'boston' }, 1]];
    if (w.temper < FORCE_AT) return [[hold, 1]];
    const eager = w.level === 'hard' ? 2 : w.level === 'easy' ? 0.6 : 1;
    const out: [Aim, number][] = [[hold, 2], [{ kind: 'arrest', town: 'boston' }, 2 * eager]];
    for (const t of stocked(w)) out.push([{ kind: 'seize', town: t }, eager]);
    return out;
  }
  const out: [Aim, number][] = [[hold, w.level === 'easy' ? 8 : w.level === 'hard' ? 2 : 4]];
  const men = sortie(w);
  if (g && men >= 500) {
    for (const t of reach(w, 'boston', 2, 'crown')) {
      const def = defence(w, t);
      if (t !== 'cambridge' && def > 0 && men * 1.1 > def * 1.2) out.push([{ kind: 'break', town: t }, 3]);
    }
    for (const t of stocked(w)) if (!armiesAt(w, t).length) out.push([{ kind: 'seize', town: t }, 1]);
  }
  if (w.when.month >= hid(w).warMonth + 3 && !w.armies.some((a) => a.id === 'landing')) {
    const eager = w.level === 'hard' ? 0.6 : w.level === 'easy' ? 0.15 : 0.35;
    for (const t of PORTS) if (w.towns[t].held !== 'crown' && defence(w, t) < 700) out.push([{ kind: 'port', town: t }, eager]);
  }
  return out;
}

function rumour(w: War, a: Aim): string {
  const who = w.war && w.when.year >= 1775 ? 'Howe' : 'the general';
  const text = a.kind === 'watch' ? 'customs men will watch the harbour and write letters home.'
    : a.kind === 'garrison' ? (garrison(w) ? `${who} means to stay behind his lines in Boston.` : 'regulars are to be sent to Boston.')
    : a.kind === 'arrest' ? `${who} means to take up the leaders in Boston.`
    : a.kind === 'seize' ? `${who} means to seize the stores at ${nameOf(a.town)}.`
    : a.kind === 'break' ? `${who} means to fall on our men at ${nameOf(a.town)}.`
    : `ships are fitting out for ${nameOf(a.town)}.`;
  return w.towns.boston.spy ? `For certain: ${text[0]!.toUpperCase()}${text.slice(1)}` : `Word is ${text}`;
}

export function chooseAim(w: War): void {
  const h = hid(w);
  const forced = pushed(w);
  h.aim = forced ? { kind: 'seize', town: forced } : pick(w, options(w));
  h.column = !w.war && h.aim.kind === 'seize' ? h.aim.town : null;
  h.plan = '';
  // without a ring of eyes the talk is sometimes wrong
  let shown = h.aim;
  if (w.war && !w.towns.boston.spy && rand(w) < 0.2) shown = pick(w, options(w));
  w.rumour = `${rumour(w, shown)}${forced ? ` London is pressing him: the column for ${nameOf(forced)} will not be put off.` : ''}${planPosts(w)}`;
}

/** the column out last turn comes home */
function recall(w: War, beats: Beat[]): void {
  const col = w.armies.find((a) => a.id === 'column');
  if (!col) return;
  const g = garrison(w);
  if (g) g.men += col.men;
  if (w.towns[col.at].held === 'crown' && col.at !== 'boston') { w.towns[col.at].held = null; word(beats, `The regulars leave ${nameOf(col.at)}.`, col.at); }
  removeArmy(w, 'column');
}

function takeStores(w: War, town: TownId, beats: Beat[]): void {
  const h = hid(w);
  if (h.warned.includes(town) || level(w, town, 'cellars') > 0) return word(beats, 'The stores were gone before they came.', town);
  const coin = -Math.min(w.stores.coin, 5), powder = -Math.min(w.stores.powder, 4);
  gain(w, coin, powder);
  const t = w.towns[town];
  t.built = t.built.filter((b) => !(b.id === 'powder' && b.level === 1));
  for (const b of t.built) if ((STORES as readonly string[]).includes(b.id) && b.level > 1) b.level = (b.level - 1) as 1 | 2;
  t.route = false;
  beats.push({ kind: 'stores', coin, powder, influence: 0, men: 0, text: `The regulars seize stores at ${nameOf(town)}.` });
  addWill(w, 2);
}

/** a seizure column before any war: what the player said decides it */
export function column(w: War, beats: Beat[]): void {
  const h = hid(w), town = h.column;
  h.column = null;
  if (!town || w.war || !garrison(w)) return;
  const plan = h.plan || 'hide';
  const clearly = menAt(w, town) >= needed(columnSize(w));
  const guarded = w.orders.some((o) => o.key.startsWith(`guard|${town}|`));
  if (plan === 'face' ? clearly : plan !== 'stand' && clearly && guarded) {
    addTemper(w, 6);
    addWill(w, -2);
    word(beats, `The regulars find ${menAt(w, town)} armed men at ${nameOf(town)} and turn back.`, town);
    note(w, `Your men faced the regulars at ${nameOf(town)} and they turned back.`);
    return;
  }
  if (plan !== 'stand') {
    beats.push({ kind: 'move', army: 'column', from: 'boston', to: town, text: `Regulars march to ${nameOf(town)}.` });
    if (plan !== 'pass') addLean(w, town, 6, beats, 'They find little, and march home.');
    else takeStores(w, town, beats);
    note(w, `The regulars marched on ${nameOf(town)} and no shot was fired.`);
    return;
  }
  startWar(w, town, beats);
  const g = garrison(w)!;
  const men = Math.min(900, Math.max(300, g.men - 600));
  g.men -= men;
  const col = newArmy(w, 'column', "The regulars' column", 'a British colonel', men, town, 75, 60);
  beats.push({ kind: 'move', army: 'column', from: 'boston', to: town, text: `${men} regulars march to ${nameOf(town)}.` });
  const here = armiesAt(w, town).map((a) => a.id);
  const militia = Math.round((600 + w.towns[town].size * 150 + Math.max(0, w.towns[town].lean) * 6) / 50) * 50;
  word(beats, `${militia} townsmen turn out to meet them. A shot is fired.`, town);
  startBattle(w, town, 'first', 'crown', col.id, 'boston', here, militia);
}

function arrive(w: War, army: Army, town: TownId, beats: Beat[]): void {
  const here = armiesAt(w, town);
  if (here.length) return startBattle(w, town, 'field', 'crown', army.id, 'boston', here.map((a) => a.id));
  w.towns[town].held = 'crown';
  addLean(w, town, -20, beats, `The regulars hold ${nameOf(town)}.`);
  takeStores(w, town, beats);
}

function tryArrest(w: War, beats: Beat[]): void {
  const who = (['adams', 'hancock', 'warren', 'revere'] as PersonId[]).find((p) => w.people[p].alive && !w.people[p].held);
  if (!who) return;
  const p = w.people[who];
  if (w.towns.boston.spy) return word(beats, `Your eyes in Boston warn ${p.name}. The men sent for him find an empty house.`, 'boston');
  if (rand(w) >= dial(w).arrest) return word(beats, `The regulars go looking for ${p.name} and miss him.`, 'boston');
  arrest(w, who);
  addWill(w, 1);
  hid(w).notices.push(`r-taken:${who}`);
  word(beats, `${p.name} is taken and held in the Castle.`, 'boston');
  note(w, `${p.name} was taken by the Crown.`);
}

/** how much of a full fleet London will still send */
export const resolve = (w: War): number => clamp((w.will - 15) / 70, 0, 1.2);

function reinforce(w: War, beats: Beat[]): void {
  const g = garrison(w), h = hid(w);
  if (!g || !w.war) return;
  const since = w.when.month - h.warMonth;
  // a fleet with the first news, another soon after, then each spring; and one after each defeat
  const base = (since === 1 ? 1500 : since === 4 ? 1200 : since > 4 && w.when.month % 12 === 6 ? 3200 : 0) + (h.beaten ? 700 : 0);
  h.beaten = false;
  const room = Math.min(dial(w).most - g.men, dial(w).fleet - h.sent);
  const n = Math.min(room, Math.round(base * resolve(w) * dial(w).might * (0.8 + rand(w) * 0.4) / 50) * 50);
  if (n < 100) return;
  g.men += n;
  h.sent += n;
  g.spirit = clamp(g.spirit + 6, 0, 100);
  h.garrisonStart += n;
  word(beats, `London sends more: ships bring ${n} regulars into Boston.`, 'boston');
}

export function crownMoves(w: War, beats: Beat[]): void {
  const h = hid(w);
  recall(w, beats);
  movePosts(w, beats);
  if (!garrison(w)) {
    if (!w.war && w.temper >= TROOPS_AT && w.when.month >= h.away) landGarrison(w, beats);
    else if (w.war) landed(w, beats);
    return;
  }
  if (!w.war) {
    h.calm = w.temper < 25 ? h.calm + 1 : 0;
    if (h.calm >= 8) return garrisonLeaves(w, 'quiet', beats);
    if (h.aim.kind === 'arrest' && w.temper >= FORCE_AT) tryArrest(w, beats);
    return;
  }
  reinforce(w, beats);
  const g = garrison(w)!, a = h.aim, men = sortie(w);
  if (a.kind === 'port') {
    if (w.armies.some((x) => x.id === 'landing')) return;
    const n = w.level === 'hard' ? 1100 : w.level === 'easy' ? 600 : 900;
    const army = newArmy(w, 'landing', 'The landing force', 'a British colonel', n, a.town, 75);
    word(beats, `Ships put ${n} regulars ashore at ${nameOf(a.town)}.`, a.town);
    note(w, `The regulars landed at ${nameOf(a.town)}.`);
    return arrive(w, army, a.town, beats);
  }
  if ((a.kind === 'break' || a.kind === 'seize') && men >= 500 && reach(w, 'boston', 2, 'crown').includes(a.town)) {
    g.men -= men;
    const army = newArmy(w, 'column', "The regulars' column", g.leader, men, a.town, g.drill, g.spirit);
    beats.push({ kind: 'move', army: 'column', from: 'boston', to: a.town, text: `${men} regulars march out to ${nameOf(a.town)}.` });
    return arrive(w, army, a.town, beats);
  }
  if (!g.dug) {
    g.dug = true;
    word(beats, 'The regulars raise new works on the Neck.', 'boston');
  } else {
    const shore = PORTS.filter((t) => w.towns[t].held === null);
    const t = shore[Math.floor(rand(w) * shore.length)];
    if (t) addLean(w, t, -5, beats, `Boats from Boston forage near ${nameOf(t)}.`);
  }
}

/** a force ashore elsewhere gathers friends in the country round */
function landed(w: War, beats: Beat[]): void {
  const l = w.armies.find((a) => a.id === 'landing');
  if (!l || ourArmies(w).some((a) => a.at === l.at)) return;
  for (const n of TOWNS[l.at].roads) addLean(w, n, -4);
  word(beats, `The regulars at ${nameOf(l.at)} gather friends in the country round.`, l.at);
}
