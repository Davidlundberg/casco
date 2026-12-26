/** Gage and then Howe: one aim at a time, read from the state of the map, with a rumour before it. */
import type { Army, Beat, TownId, War } from '../types';
import { TOWNS, TOWN_IDS } from './data';
import { startBattle } from './fight';
import { evacuation } from './mirrors';
import { addLean, armiesAt, clamp, gain, garrison, has, hid, nameOf, newArmy, note, ourArmies, ourTowns, rand, reach, removeArmy, type Hidden } from './lib';

type Aim = Hidden['aim'];
const PORTS: TownId[] = ['gloucester', 'plymouth', 'portsmouth', 'newburyport', 'providence', 'salem'];
export const general = (w: War): string => (w.season.n >= 4 ? 'Howe' : 'Gage');
const defence = (w: War, town: TownId): number => armiesAt(w, town).reduce((n, a) => n + a.men * (0.7 + a.drill / 200) * (a.dug ? 1.3 : 1), 0) * (has(w, town, 'works') ? 1.35 : 1);

/** the men he can send out and still hold the town */
export const sortie = (w: War): number => {
  const g = garrison(w);
  return g ? Math.min(Math.round(g.men * 0.5), g.men - 1500, 2200) : 0;
};

/** lines before Boston shut the Neck: then he can only strike across the water */
export function targets(w: War): TownId[] {
  const g = garrison(w);
  const men = armiesAt(w, 'cambridge').reduce((n, a) => n + a.men, 0);
  return g && men >= g.men * 0.5 ? ['charlestown'] : reach(w, 'boston', 2, 'crown');
}

function options(w: War): [Aim, number][] {
  const out: [Aim, number][] = [];
  const g = garrison(w), men = sortie(w), strength = men * 1.1;
  const h = hid(w);
  const landing = w.armies.some((a) => a.id === 'landing');
  if (g && men >= 600) {
    for (const t of targets(w)) {
      if (w.towns[t].held === 'crown') continue;
      const def = defence(w, t);
      if (def > 0 && strength > def * 1.15) out.push([{ kind: 'break', town: t }, 4]);
      else if (def === 0 && (t === 'concord' || (['powder', 'drill', 'smithy', 'storehouse'] as const).some((b) => has(w, t, b)))) out.push([{ kind: 'seize', town: t }, 3]);
      else if (def === 0 && w.towns[t].lean >= 34 && t !== 'cambridge') out.push([{ kind: 'seize', town: t }, 1]);
    }
  }
  if (w.season.n >= 3 && !landing && (g || h.freed === 'storm')) {
    for (const t of PORTS) {
      if (w.towns[t].held !== 'crown' && defence(w, t) < (g ? 900 : 2200)) out.push([{ kind: 'port', town: t }, (g ? 1 : 4) + (has(w, t, 'wharf') ? 1 : 0)]);
    }
  }
  if (h.cautious > 0) return [[{ kind: 'hold', town: 'boston' }, 1]];
  out.push([{ kind: 'hold', town: 'boston' }, g ? (w.level === 'hard' ? 2 : w.level === 'easy' ? 9 : 4) : 2]);
  return out;
}

export function chooseAim(w: War): void {
  const h = hid(w);
  if (!w.war) {
    const town: TownId = w.season.n <= 1 ? 'salem' : w.season.n === 2 ? 'concord' : has(w, 'worcester', 'drill') ? 'worcester' : 'concord';
    h.aim = { kind: w.season.n === 0 ? 'hold' : 'march', town: w.season.n === 0 ? 'boston' : town };
  } else {
    const list = options(w);
    let r = rand(w) * list.reduce((n, [, p]) => n + p, 0);
    h.aim = list.find(([, p]) => (r -= p) < 0)?.[0] ?? list[list.length - 1]![0];
  }
  // before the war his orders are talked of openly
  const sure = !w.war || has(w, 'boston', 'watch') || rand(w) < 0.82;
  let shown = h.aim;
  if (!sure) {
    const others = options(w).map(([a]) => a);
    shown = others[Math.floor(rand(w) * others.length)] ?? h.aim;
  }
  w.rumour = rumour(w, shown);
}

function rumour(w: War, a: Aim): string {
  const g = general(w);
  if (a.kind === 'hold') return w.war && !garrison(w) ? 'Word is the fleet is resting and fitting out.' : `Word is ${g} means to stay behind his lines in Boston.`;
  if (a.kind === 'port') return `Word is ships are fitting out for ${nameOf(a.town)}.`;
  if (a.kind === 'break') return `Word is ${g} means to fall on our men at ${nameOf(a.town)}.`;
  return `Word is ${g} means to seize the stores at ${nameOf(a.town)}.`;
}

/** fleets arrive on fixed seasons whatever anyone does */
export function reinforce(w: War, beats: Beat[]): void {
  const g = garrison(w);
  const extra = w.season.n === 2 ? 800 : w.season.n === 3 ? 1200 : w.season.n === 4 ? 500 : 0;
  if (!g || !extra) return;
  // the size of each fleet is the Crown's business, and differs from war to war
  const n = Math.round(extra * (w.level === 'hard' ? 1.3 : w.level === 'easy' ? 0.7 : 1) * (0.6 + rand(w) * 0.9) / 50) * 50;
  g.men += n;
  g.spirit = clamp(g.spirit + 8, 0, 100);
  beats.push({ kind: 'word', town: 'boston', text: `Ships bring ${n} more regulars into Boston.` });
}

/** the garrison goes by sea */
export function leaveByGuns(w: War, beats: Beat[]): void {
  removeArmy(w, 'garrison');
  w.towns.boston.held = 'us';
  hid(w).freed = 'guns';
  hid(w).freedAt = w.season.n;
  addLean(w, 'boston', 30, beats, 'The regulars sail away. Boston is free.');
  note(w, 'The regulars left Boston by sea.');
  evacuation(w);
}

export function crownMoves(w: War, beats: Beat[]): void {
  const h = hid(w), g = garrison(w), a = h.aim;
  // a column out last season comes home first
  const col = w.armies.find((x) => x.id === 'column');
  if (col) {
    if (g) g.men += col.men;
    if (w.towns[col.at].held === 'crown' && col.at !== 'boston') { w.towns[col.at].held = null; beats.push({ kind: 'word', town: col.at, text: `The regulars leave ${nameOf(col.at)}.` }); }
    removeArmy(w, 'column');
  }
  if (!w.war) return;
  if (h.cautious > 0 && a.kind !== 'port') return hold(w, beats);
  if (a.kind === 'port') {
    const n = h.returnMen || (w.level === 'hard' ? 1700 : w.level === 'easy' ? 800 : 1200);
    h.returnMen = 0;
    const army = newArmy(w, 'landing', 'The landing force', 'a British colonel', null, n, a.town, 75);
    beats.push({ kind: 'word', town: a.town, text: `Ships put ${n} regulars ashore at ${nameOf(a.town)}.` });
    note(w, `The regulars landed at ${nameOf(a.town)}.`);
    return arrive(w, army, a.town, beats);
  }
  const men = sortie(w);
  if (g && (a.kind === 'break' || a.kind === 'seize') && men >= 600 && targets(w).includes(a.town)
    && !(defence(w, a.town) * 1.15 > men * 1.1)) {
    g.men -= men;
    const army = newArmy(w, 'column', "The regulars' column", general(w), null, men, a.town, g.drill, g.spirit);
    beats.push({ kind: 'move', army: 'column', from: 'boston', to: a.town, text: `${men} regulars march out to ${nameOf(a.town)}.` });
    return arrive(w, army, a.town, beats);
  }
  hold(w, beats);
}

function arrive(w: War, army: Army, town: TownId, beats: Beat[]): void {
  const here = armiesAt(w, town);
  if (here.length) return startBattle(w, town, 'field', 'crown', army.id, 'boston', here.map((a) => a.id));
  const t = w.towns[town];
  t.held = 'crown';
  addLean(w, town, -25, beats, `The regulars hold ${nameOf(town)}.`);
  if (hid(w).warned.includes(town)) return void beats.push({ kind: 'word', town, text: 'The stores were gone before they came.' });
  const coin = -Math.min(w.stores.coin, has(w, town, 'storehouse') ? 6 : 4), powder = -Math.min(w.stores.powder, has(w, town, 'powder') || town === 'concord' ? 5 : 2);
  gain(w, coin, powder);
  t.built = t.built.filter((b) => !['powder mill', 'drill ground', 'smithy', 'storehouse'].includes(b));
  w.towns[town].route = false;
  beats.push({ kind: 'stores', coin, powder, men: 0, text: `They seize stores at ${nameOf(town)}.` });
}

/** never idle: dig, forage, or bring in more of the Crown's friends */
function hold(w: War, beats: Beat[]): void {
  const g = garrison(w);
  if (!g) {
    const l = w.armies.find((a) => a.id === 'landing');
    if (l) { for (const n of TOWNS[l.at].roads) addLean(w, n, -6); beats.push({ kind: 'word', town: l.at, text: `The regulars at ${nameOf(l.at)} gather friends in the country round.` }); }
    else beats.push({ kind: 'word', text: 'The King’s ships ride off the coast and wait.' });
    return;
  }
  if (!g.dug || rand(w) < 0.5) {
    g.dug = true;
    g.spirit = clamp(g.spirit + 6, 0, 100);
    beats.push({ kind: 'word', town: 'boston', text: 'The regulars raise new works on the Neck.' });
    return;
  }
  const shore = (['gloucester', 'plymouth', 'salem', 'portsmouth', 'newburyport', 'providence'] as TownId[]).filter((t) => w.towns[t].held === null);
  const t = shore[Math.floor(rand(w) * shore.length)];
  if (!t) return;
  addLean(w, t, -8, beats, `Boats from Boston forage near ${nameOf(t)}.`);
}

/** armies around the town starve it, each season they stand */
export function siege(w: War, beats: Beat[]): void {
  const g = garrison(w);
  if (!g || !w.war) return;
  const lines = armiesAt(w, 'cambridge').concat(armiesAt(w, 'charlestown'));
  const men = lines.reduce((n, a) => n + a.men, 0) + ourTowns(w).length * 250;
  if (men < g.men * 0.7) return;
  const hungry = Math.round(g.men * (men >= g.men * 2 ? 0.05 : 0.03) * (1 + hid(w).raids * 0.25));
  g.men -= hungry;
  g.spirit = clamp(g.spirit - (w.season.name === 'Winter' ? 10 : 5), 20, 100);
  beats.push({ kind: 'word', town: 'boston', text: `Boston is shut in. The regulars lose ${hungry} men to sickness and hunger.` });
}

export function crownTowns(w: War): TownId[] {
  return TOWN_IDS.filter((t) => w.towns[t].held === 'crown' && t !== 'ticonderoga' && t !== 'boston');
}
export const ourStrength = (w: War): number => ourArmies(w).reduce((n, a) => n + a.men, 0);
