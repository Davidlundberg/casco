/** Buildings: three levels each, rising prices, and a town that grows with them. */
import type { Beat, Stores, TownId, War } from '../types';
import { SIZE_NAMES, START_BUILT, TOWNS, type BuildKind } from './data';
import { addColonies, addLean, addTemper, addWill, amt, clamp, hid, isOurs, level, nameOf, note, sting, word } from './lib';
import type { Spec } from './spec';
import { MARKET } from './upkeep';

interface Kind { name: string; a: string; road: Spec['road']; secret?: boolean; extra?: keyof Stores; does(n: number): string; adds(n: number): string }

export const PRICE = [5, 12, 40] as const;
export const WORKS_PRICE = [10, 20, 35] as const;
export const SHIP_PRICE = 30;

/** what finishing a great building does, once, that can be felt at once */
function great(w: War, road: Spec['road'], town: TownId, beats: Beat[]): void {
  if (road === 'purse') { addWill(w, -sting(w, 3)); word(beats, 'London hears how the trade here has grown without it.', town); }
  else if (road === 'union') { addColonies(w, amt(w, 3)); word(beats, 'Word of it is carried to the other colonies.', town); }
  else for (const a of w.armies) if (a.side === 'us') { a.drill = clamp(a.drill + 10, 0, 100); a.spirit = clamp(a.spirit + 10, 0, 100); }
}
const greatSays = (w: War, road: Spec['road']): string => road === 'purse' ? ` London's will falls ${sting(w, 3)} when it is done.`
  : road === 'union' ? ` Every colony warms ${amt(w, 3)} when it is done.` : ' Every company gains 10 drill and spirit when it is done.';
const by = (n: number, list: [number, number, number]): number => list[n - 1]!;

export const KINDS: Record<BuildKind, Kind> = {
  wharf: { name: 'wharf', a: 'a wharf', road: 'purse', does: (n) => `${by(n, [2, 4, 7])} coin a turn. Ships crowd the harbour.`, adds: (n) => `${n === 2 ? 2 : 3} more coin` },
  fishery: { name: 'fishery', a: 'a fishery', road: 'purse', does: (n) => `${n} coin a turn from the catch${n === 1 ? ', and the town warms 6' : ''}.`, adds: () => '1 more coin' },
  shipyard: { name: 'shipyard', a: 'a shipyard', road: 'purse', does: (n) => `${n} coin a turn, and ${2 * n} more when goods are run past the customs.`, adds: () => '1 coin, and 2 more for run goods' },
  meeting: { name: 'meeting house', a: 'a meeting house', road: 'union', secret: true, does: (n) => `The town warms every turn${n === 3 ? ', and gives much influence' : ''}.`, adds: (n) => (n === 2 ? 'a faster warming' : 'more influence') },
  press: { name: 'press', a: 'a press', road: 'union', secret: true, extra: 'influence', does: (n) => `${['Some', 'More', 'Much'][n - 1]} influence each turn. Other colonies hear of you.`, adds: () => 'more influence and reach' },
  committee: { name: 'committee room', a: 'a committee room', road: 'union', secret: true, does: (n) => `Draws the other colonies closer${n > 1 ? ', faster' : ''}. It gives influence.`, adds: () => 'more pull on the colonies' },
  powder: { name: 'powder mill', a: 'a powder mill', road: 'arms', does: (n) => `${n} powder a turn. The regulars may come for it.`, adds: () => '1 more powder' },
  smithy: { name: 'smithy', a: 'a smithy', road: 'arms', does: (n) => `About ${n * 100} more men each time you enlist here.`, adds: () => 'about 100 more men' },
  drill: { name: 'drill ground', a: 'a drill ground', road: 'arms', does: (n) => `Men here drill ${n * 5} a turn, and more enlist.`, adds: () => '5 more drill a turn' },
  storehouse: { name: 'storehouse', a: 'a storehouse', road: 'arms', does: (n) => `Armies cost ${n} less coin a turn.`, adds: () => '1 more coin saved' },
  battery: { name: 'battery', a: 'a battery', road: 'arms', does: (n) => `Men defending here lose ${n * 10} in a hundred fewer.`, adds: () => '10 more in a hundred saved' },
  hospital: { name: 'hospital', a: 'a hospital', road: 'arms', secret: true, does: (n) => `Men here and near recover ${n * 3} in a hundred each turn.`, adds: () => '3 more in a hundred' },
  cellars: { name: 'hidden cellars', a: 'hidden cellars', road: 'arms', secret: true, does: (n) => `${by(n, [300, 600, 1000])} more men if war comes. Stores here stay hidden.`, adds: (n) => `${n === 2 ? 300 : 400} more men` },
  watch: { name: 'watch house', a: 'a watch house', road: 'arms', secret: true, does: (n) => (n === 1 ? 'Watchmen on the roads in. Secret work is not yet safer.' : `Secret work here is ${n === 3 ? 'much ' : ''}safer.`), adds: () => 'safer secret work' },
  fur: { name: 'fur post', a: 'a fur post', road: 'purse', does: (n) => `${by(n, [3, 4, 6])} coin a turn from the fur trade.`, adds: (n) => `${n === 2 ? 1 : 2} more coin` },
};

/** the size a town has earned; it never shrinks */
export function grow(w: War, town: TownId, beats: Beat[]): void {
  const t = w.towns[town];
  // only what has been added since 1765 makes it grow
  const stood = (START_BUILT[town] ?? []).reduce((n, [, lv]) => n + lv, 0);
  const worth = Math.max(0, t.built.reduce((n, b) => n + (b.id === 'works' ? 0 : b.level), 0) - stood) + (t.route ? 2 : 0);
  const size = Math.min(4, TOWNS[town].size + Math.floor(worth / 4)) as 1 | 2 | 3 | 4;
  if (size <= t.size) return;
  t.size = size;
  t.sizeName = SIZE_NAMES[size - 1]!;
  beats.push({ kind: 'grow', town, size, text: `${nameOf(town)} grows to a ${t.sizeName}.` });
  hid(w).notices.push(`r-grown:${town}`);
}

export function buildSpecs(w: War, town: TownId): Spec[] {
  const t = w.towns[town], N = nameOf(town);
  const out: Spec[] = [];
  const busy = hid(w).queue.find((q) => q.key.startsWith(`build|${town}|`));
  for (const kind of TOWNS[town].builds) {
    const have = level(w, town, kind);
    if (have >= 3) continue;
    const k = KINDS[kind], next = (have + 1) as 1 | 2 | 3;
    const cost: Partial<Stores> = { coin: PRICE[have]! };
    if (k.extra) cost[k.extra] = next;
    const title = next === 1 ? `Build ${k.a}` : next === 2 ? `Enlarge the ${k.name}` : `Finish a great ${k.name}`;
    const full = !have && t.built.length >= t.places;
    const why = t.held === 'crown' && !(town === 'boston' && k.secret) ? 'The regulars hold the town.'
      : t.lean <= -34 ? `${N} will not have you build here.`
      : full ? 'Every building place here is taken.'
      : busy && busy.key !== `build|${town}|${kind}` ? 'One building at a time here.' : null;
    const glut = k.road === 'purse' && w.income.coin >= MARKET ? ' The market is nearly full: it adds little coin now.' : '';
    out.push({
      key: `build|${town}|${kind}`, kind: 'build', group: 'Build', title, does: (next < 3 ? `${k.does(next)} Level ${next + 1} adds ${k.adds(next + 1)}.` : `${k.does(next)}${greatSays(w, k.road)}`) + glut,  cost, town, road: k.road, why,
      run(w, beats) {
        const tw = w.towns[town];
        if (tw.held === 'crown' && !(town === 'boston' && k.secret)) return void beats.push({ kind: 'word', town, text: `The regulars hold ${N}. Nothing is built.` });
        const old = tw.built.find((b) => b.id === kind);
        if (old) old.level = next; else tw.built.push({ id: kind, name: k.name, level: next });
        beats.push({ kind: 'built', town, text: `${N} has ${next === 1 ? k.a : `a bigger ${k.name}`}.` });
        if (kind === 'meeting') addLean(w, town, 8, beats, `${N} has a place to meet.`);
        if (kind === 'fishery' && next === 1) addLean(w, town, 6, beats, `The boats bring ${N} round to you.`);
        if (next === 3) { great(w, k.road, town, beats); note(w, `A great ${k.name} rose at ${N}.`); }
        grow(w, town, beats);
      },
    });
  }
  out.push(...works(w, town), ...ship(w, town));
  return out;
}

/** walls, ditches and a battery: its own place, so it never crowds out a building */
function works(w: War, town: TownId): Spec[] {
  const t = w.towns[town], N = nameOf(town), have = level(w, town, 'works');
  if (have >= 3 || town === 'ticonderoga') return [];
  const next = (have + 1) as 1 | 2 | 3;
  return [{
    key: `build|${town}|works`, kind: 'build', group: 'Build', title: next === 1 ? `Fortify ${N}` : `Strengthen the works at ${N}`,
    does: `The regulars cannot post men of their own here. Men defending lose ${next * 10} in a hundred fewer, and ${N} warms ${amt(w, 3)}.`,
    cost: { coin: WORKS_PRICE[have]! }, town, road: 'arms',
    why: t.held === 'crown' ? 'The regulars hold the town.' : !isOurs(w, town) ? `${N} must warm to you first.` : w.armies.some((a) => a.id === `post-${town}`) ? 'Their guard is in the town.' : null,
    run(w, beats) {
      const tw = w.towns[town];
      if (tw.held === 'crown') return void beats.push({ kind: 'word', town, text: `The regulars hold ${N}. Nothing is built.` });
      const old = tw.built.find((b) => b.id === 'works');
      if (old) old.level = next; else { tw.built.push({ id: 'works', name: 'works', level: next }); tw.places++; }
      beats.push({ kind: 'built', town, text: `${N} raises ${next === 1 ? 'works' : 'stronger works'}.` });
      addLean(w, town, amt(w, 3), beats, `${N} feels safer.`);
    },
  }];
}

/** an armed ship from any yard of ours */
function ship(w: War, town: TownId): Spec[] {
  if (!level(w, town, 'shipyard') || hid(w).ships.includes(town)) return [];
  const N = nameOf(town);
  return [{
    key: `build|${town}|privateer`, kind: 'build', group: 'Build', title: `Fit out an armed ship at ${N}`,
    does: w.war ? "3 coin a turn in prizes, and the regulars' food ships are harried." : "It wears London's will down every turn. In war it takes prizes and cuts off food. Temper rises 4.",
    cost: { coin: SHIP_PRICE, powder: 2 }, town, road: 'purse', heat: 4,
    why: w.towns[town].held === 'crown' ? 'The regulars hold the town.' : !isOurs(w, town) ? `${N} must warm to you first.` : hid(w).ships.length >= 3 ? 'Three ships are all you can man.' : null,
    run(w, beats) {
      if (w.towns[town].held === 'crown' || hid(w).ships.includes(town)) return void beats.push({ kind: 'word', town, text: `No ship can leave ${N}.` });
      hid(w).ships.push(town);
      addTemper(w, 4);
      beats.push({ kind: 'built', town, text: `An armed ship puts out from ${N}.` });
      note(w, `An armed ship was fitted out at ${N}.`);
    },
  }];
}
