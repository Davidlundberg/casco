/** Keeps the words and bars on screen true after every call, and says when the war is over. */
import type { Ending, Road, War } from '../types';
import { FORCE_AT, TROOPS_AT, WAR_AT } from './crown';
import { KNOX_FROM, SIZE_NAMES, TOWN_IDS } from './data';
import { colonyWith, congressMet, dial, fmt, garrison, garrisonSize, hid, inWords, isOurs, nameOf, ourArmies, ourMen, ourTowns, sting, warns } from './lib';
import { siegeFloor, siegeLoss } from './war';
import { LAST_MONTH, monthIndex, share } from './time';
import { lines } from './odds';
import { forecast, policyOn } from './upkeep';

const POLICY_HEAT = [
  ['smuggle', 'More coin every turn. Temper rises, and a cargo may be seized.', 2],
  ['muster', 'Armies learn faster. Temper rises and powder is used.', 3],
] as const;

function temperSays(w: War): string {
  if (w.war) return 'Open war.';
  const size = garrisonSize(w, Math.max(TROOPS_AT, w.temper));
  if (w.temper < TROOPS_AT) return garrison(w) ? 'Regulars stay in Boston, though the town is quieter.' : `Customs men and letters only. At ${TROOPS_AT} about ${fmt(size)} regulars come; a hotter temper brings more.`;
  if (w.temper < FORCE_AT) return garrison(w) ? `Regulars hold Boston. They watch and wait. At ${FORCE_AT} they may arrest and seize.` : `About ${fmt(size)} regulars are being sent to Boston.`;
  return `The general may seize stores and arrest leaders. At ${WAR_AT} it is war.`;
}

function willSays(w: War): string {
  const wears = [policyOn(w, 'boycott') && 'the boycott', garrison(w) && 'the cost of the garrison', w.war && 'the cost of the war'].filter((x): x is string => !!x);
  const list = wears.join(' and ');
  const wear = wears.length ? `${list[0]!.toUpperCase()}${list.slice(1)} ${wears.length > 1 ? 'wear' : 'wears'} it down.` : 'Boycotts, lost cargoes and Franklin wear it down. London gets its nerve back over time, faster with no boycott.';
  const ships = w.will >= 70 ? 'London is firm: in the first year of a war, more regulars will sail.'
    : w.will >= 40 ? 'London wavers: fewer regulars will be sent.' : 'London is tiring: few more regulars will come.';
  return `${wear} ${ships}`;
}

const gunsOf = (w: War): number => ourArmies(w).reduce((n, a) => n + a.guns, 0);
const drillOf = (w: War): number => Math.round(ourArmies(w).reduce((n, a) => n + a.drill * a.men, 0) / Math.max(1, ourMen(w)));

const enlistAt = (w: War): string => {
  const a = ourArmies(w).filter((x) => isOurs(w, x.at) || x.at === 'boston').sort((x, y) => y.men - x.men)[0];
  const price = w.war ? 6 : 4;
  if (!a) return 'Next: call a new company to arms.';
  if (w.stores.powder < 1) return 'Next: get powder from a mill or by sea.';
  return w.stores.coin < price ? `Next: save ${price} coin, then enlist.` : `Next: enlist at ${nameOf(a.at)} (needs ${price} coin).`;
};

/** the next thing to do by arms: the sums first, then one short line */
function byArms(w: War): string {
  const g = garrison(w), men = ourMen(w);
  const them = (g?.men ?? garrisonSize(w, Math.max(TROOPS_AT, w.temper))) + (w.armies.find((a) => a.id === 'column')?.men ?? 0);
  const storm = Math.ceil((them * 1.5) / 100) * 100;
  if (!w.war) return `There is no war. You have ${fmt(men)} men under arms, drilled to ${drillOf(w)}, with ${gunsOf(w)} guns. A war for Boston needs about ${fmt(storm)} men. You can also win by another road. ${enlistAt(w)}`;
  const before = lines(w), L = before.reduce((n, a) => n + a.men, 0), G = before.reduce((n, a) => n + a.guns, 0);
  const D = Math.round(before.reduce((n, a) => n + a.drill * a.men, 0) / Math.max(1, L));
  const hold = Math.ceil((them * dial(w).hold) / 100) * 100;
  const shut = L >= them * dial(w).hold && !!g;
  const months = shut ? Math.max(1, Math.ceil((them - siegeFloor(w)) / Math.max(1, siegeLoss(w, L, them)))) : 0;
  const hunger = shut ? `They are shut in and starving: about ${months} more ${months === 1 ? 'month' : 'months'} if you hold.`
    : `Hold the roads with ${fmt(hold)} men or more and they starve.`;
  const next = !before.length ? 'Next: march a company to Cambridge.'
    : w.stores.powder < 1 ? 'Next: get powder from a mill or by sea.'
    : G >= 8 && shut ? 'Next: put your guns on the Heights.'
    : L >= storm && D >= 40 && w.stores.powder >= 4 && colonyWith(w) >= 6 ? 'Next: storm Boston.'
    : shut ? 'Next: hold the lines while they starve.'
    : enlistAt(w);
  return `${fmt(them)} regulars hold Boston. You have ${fmt(L)} before the town, drilled to ${D}, with ${G} guns. ${hunger} To storm it you need about ${fmt(storm)} drilled men, 4 powder and 6 colonies. Or put 8 guns on the Heights. ${next}`;
}

const nextColony = (w: War): string => w.colonies.filter((c) => !c.with).sort((a, b) => b.lean - a.lean)[0]?.name ?? '';
const boycotting = (w: War): boolean => policyOn(w, 'boycott');

function byPurse(w: War): string {
  const next = !boycotting(w) ? 'Next: switch on the boycott.'
    : w.people.franklin.here && w.stores.influence >= 3 ? 'Next: have Franklin argue in London.'
    : 'Next: turn back a taxed cargo at a port.';
  const boycott = dial(w).boycott * dial(w).sting * share(w), per = w.when.pace === 'month' ? 'month' : 'season';
  const bites = boycott >= 0.75 ? `The boycott takes about ${Math.round(boycott)} a ${per}` : `The boycott takes about 1 every ${inWords(Math.round(1 / boycott))} ${per}s`;
  return `London gives up at 0. It stands at ${Math.ceil(w.will)}. ${bites}; a turned-back cargo ${sting(w, 2)}; Franklin ${sting(w, 1)}. ${next}`;
}

function byUnion(w: War): string {
  const n = colonyWith(w), will = Math.ceil(w.will), to = nextColony(w), met = congressMet(w);
  const have = `${n} of 13 colonies stand with you. London's will is ${will}.`;
  const writer = w.people.jadams.held ? 'Samuel Adams' : 'John Adams';
  if (!met) return `${have} No Congress has met. Six colonies bring one, from September 1774. ${n < 13 ? `${writer} can write to them. Next: write to ${to}.` : 'Next: wait for a Congress.'}`;
  if (n < 13) return `${have} ${writer} can write, or speak in Congress. Next: write to ${to}.`;
  return `${have} All are with you. ${boycotting(w) ? `Next: bring London's will under ${dial(w).unionWill}.` : 'Next: switch on the boycott.'}`;
}

function roads(w: War): Road[] {
  const g = garrison(w), h = hid(w);
  const armsDone = w.war && !g && w.towns.boston.held !== 'crown';
  const armsPart = armsDone ? 1 : w.war && g ? 0.3 + 0.65 * Math.max(0, 1 - g.men / Math.max(1, h.garrisonStart)) : Math.min(0.29, 0.15 * Math.min(1, ourMen(w) / garrisonSize(w, Math.max(TROOPS_AT, w.temper))) + 0.07 * drillOf(w) / 100 + 0.07 * Math.min(1, gunsOf(w) / 8));
  const withUs = colonyWith(w);
  const unionDone = withUs === 13 && w.will < dial(w).unionWill && congressMet(w);
  return [
    { id: 'arms', title: 'By arms', need: 'Drive the regulars out of Boston.', done: armsDone, part: Math.min(1, armsPart),
      now: armsDone ? 'The regulars are gone from Boston.' : byArms(w) },
    { id: 'purse', title: 'By the purse', need: "Break London's will to hold on.", done: w.will <= 0, part: (100 - w.will) / 100, now: w.will <= 0 ? 'London has given up.' : byPurse(w) },
    { id: 'union', title: 'By union', need: `Bring all thirteen colonies together in a Congress, with London's will under ${dial(w).unionWill}.`, done: unionDone,
      part: unionDone ? 1 : Math.min(congressMet(w) ? 0.99 : 0.9, (Math.max(0, withUs - 1) / 12) * 0.7 + Math.min(1, (100 - w.will) / (100 - dial(w).unionWill)) * 0.3),
      now: byUnion(w) },
  ];
}

export function refresh(w: War): void {
  for (const id of TOWN_IDS) { const t = w.towns[id]; t.sizeName = SIZE_NAMES[t.size - 1]!; }
  for (const c of w.colonies) c.with = c.lean >= 60;
  const p = w.people;
  if (!p.knox.here && p.knox.alive && !p.knox.held && (w.when.month >= KNOX_FROM || w.war)) { p.knox.here = true; p.knox.at = 'boston'; p.knox.where = 'In Boston'; }
  if (!p.washington.here && p.washington.alive && w.war && congressMet(w)) {
    p.washington.here = true;
    p.washington.at = 'cambridge';
    p.washington.where = 'With the army at Cambridge';
  }
  p.gage.here = !!garrison(w);
  p.gage.where = garrison(w) ? 'In Boston' : 'Away with the army';
  const muster = w.policies.find((x) => x.id === 'muster')!;
  // a standing choice that heats the Crown says so before it is made
  for (const [id, does, rise] of POLICY_HEAT) {
    const p = w.policies.find((x) => x.id === id)!;
    p.does = `${does}${p.on ? '' : warns(w, rise)}`;
  }
  muster.blocked = w.war ? 'There is war. Everyone drills now.' : null;
  if (w.war) muster.on = false;
  w.income = forecast(w);
  w.temperSays = temperSays(w);
  w.willSays = willSays(w);
  w.roads = roads(w);
}

export function ending(w: War): Ending | null {
  const towns = ourTowns(w).length, men = ourMen(w), h = hid(w);
  const span = w.when.pace === 'month' ? 1 : 3;
  const [arms, purse, union] = roads(w) as [Road, Road, Road];
  // the game is over: say how far each road got, not what to do next on it
  const far = (r: Road) => { const at = r.now.indexOf('Next:'); return (at < 0 ? r.now : r.now.slice(0, at)).trim(); };
  const said = [`By arms: ${far(arms)}`, `By the purse: ${far(purse)}`, `By union: ${far(union)}`];
  const tail = `${towns} towns stand with you, with ${fmt(men)} men under arms.`;
  const make = (id: Ending['id'], won: boolean, title: string, text: string, next: string): Ending => ({ id, won, title, text: `${text} ${tail}`, next, roads: said });
  if (arms.done) return make('arms', true, 'Boston is free', 'Your war drove the regulars out of Boston.', 'The rest of the continent is watching.');
  if (purse.done) return make('purse', true, 'London gives up', 'It cost more to hold you than it was worth. London has let go.', 'Now you must govern what you have won.');
  if (union.done) return make('union', true, 'A continent stands together', 'Thirteen colonies speak with one voice, and London is offering terms.', 'What you do with the terms is the next story.');
  // two years of war with no army to speak of and the country standing aside: it cannot be won now
  const lost = w.war && w.when.month - h.warMonth >= 24 && men < (garrison(w)?.men ?? 0) * 0.25 && colonyWith(w) < 6 && w.will > 50;
  const taken = w.people.adams.held && w.people.hancock.held;
  const spent = w.war && w.when.month - h.warMonth >= 2 && men < 500;
  // short of war, the cause is not lost in its first years
  const young = w.level !== 'hard' && !w.war && w.when.month < monthIndex(1770, 1);
  if (!young && (towns <= 3 || taken || spent || lost)) {
    const why = taken ? 'Samuel Adams and John Hancock are both taken.' : spent ? 'The army has melted away.' : lost ? 'After two years your army is too small, and the other colonies stand aside.' : `Only ${towns} towns still stand with you.`;
    return make('broken', false, 'The cause is broken', why, 'Others may take it up another day.');
  }
  // a war is judged after three years, and everything by December 1776
  const long = w.war && w.when.month - h.warMonth >= 35;
  if (!long && w.when.month + span <= LAST_MONTH) return null;
  const where = w.war && garrison(w) ? 'Boston is still theirs.' : 'Nothing is settled.';
  return make('goes-on', false, 'The war goes on', `${long ? 'Three years of war have passed' : 'December 1776 has come'} with no road finished. ${where}`, 'Another year, and another try.');
}
