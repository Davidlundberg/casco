/** Keeps the words and bars on screen true after every call, and says when the war is over. */
import type { Ending, Road, War } from '../types';
import { FORCE_AT, TROOPS_AT, WAR_AT } from './crown';
import { KNOX_FROM, SIZE_NAMES, TOWN_IDS } from './data';
import { colonyWith, congressMet, dial, garrison, garrisonSize, hid, ourArmies, ourMen, ourTowns, warns } from './lib';
import { LAST_MONTH, monthIndex } from './time';
import { lines } from './odds';
import { forecast, policyOn } from './upkeep';

const POLICY_HEAT = [
  ['smuggle', 'More coin every turn. Temper rises, and a cargo may be seized.', 2],
  ['muster', 'Armies learn faster. Temper rises and powder is used.', 3],
] as const;

function temperSays(w: War): string {
  if (w.war) return 'Open war.';
  const size = garrisonSize(w, Math.max(TROOPS_AT, w.temper));
  if (w.temper < TROOPS_AT) return garrison(w) ? 'Regulars stay in Boston, though the town is quieter.' : `Customs men and letters only. At ${TROOPS_AT} about ${size} regulars come; a hotter temper brings more.`;
  if (w.temper < FORCE_AT) return garrison(w) ? `Regulars hold Boston. They watch and wait. At ${FORCE_AT} they may arrest and seize.` : `About ${size} regulars are being sent to Boston.`;
  return `The general may seize stores and arrest leaders. At ${WAR_AT} it is war.`;
}

function willSays(w: War): string {
  const wears = [policyOn(w, 'boycott') && 'the boycott', garrison(w) && 'the cost of the garrison', w.war && 'the cost of the war'].filter((x): x is string => !!x);
  const list = wears.join(' and ');
  const wear = wears.length ? `${list[0]!.toUpperCase()}${list.slice(1)} ${wears.length > 1 ? 'wear' : 'wears'} it down.` : 'Boycotts, lost cargoes and Franklin wear it down. London gets its nerve back over time, faster with no boycott.';
  const ships = w.will >= 70 ? 'London is firm: in war, more regulars sail each spring and after each defeat.'
    : w.will >= 40 ? 'London wavers: fewer regulars will be sent.' : 'London is tiring: few more regulars will come.';
  return `${wear} ${ships}`;
}

const gunsOf = (w: War): number => ourArmies(w).reduce((n, a) => n + a.guns, 0);
const drillOf = (w: War): number => Math.round(ourArmies(w).reduce((n, a) => n + a.drill * a.men, 0) / Math.max(1, ourMen(w)));

/** the next thing to do by arms, in plain numbers */
function byArms(w: War): string {
  const g = garrison(w), men = ourMen(w);
  const them = (g?.men ?? garrisonSize(w, Math.max(TROOPS_AT, w.temper))) + (w.armies.find((a) => a.id === 'column')?.men ?? 0);
  const storm = Math.ceil((them * 1.5) / 100) * 100;
  if (!w.war) return `There is no war. You have ${men} men under arms, drilled to ${drillOf(w)}, with ${gunsOf(w)} guns. A war for Boston needs about ${storm} men. Next: enlist and drill, or win by another road.`;
  const before = lines(w), L = before.reduce((n, a) => n + a.men, 0), G = before.reduce((n, a) => n + a.guns, 0);
  const D = Math.round(before.reduce((n, a) => n + a.drill * a.men, 0) / Math.max(1, L));
  const next = !before.length ? 'march a company to Cambridge.'
    : L < them ? 'enlist more men at Cambridge.'
    : D < 40 ? 'drill the men in the lines.'
    : G < 8 && L < storm ? 'get cannon, from Knox or through Hancock, or enlist more.'
    : w.stores.powder < 4 ? 'get powder: build a mill, or buy it by sea through Hancock.'
    : G >= 8 ? 'put your guns on the Heights.'
    : L >= storm && colonyWith(w) >= 6 ? 'storm Boston.'
    : colonyWith(w) < 6 ? 'bring six colonies over, or shut them in and wait.' : 'enlist more men, and let hunger work.';
  return `${them} regulars hold Boston. To storm it you need about ${storm} drilled men, 4 powder and 6 colonies; you have ${L} before the town, drilled to ${D}. Or put 8 guns on the Heights (you have ${G}). Or shut them in with ${them} men or more and they go hungry. Next: ${next}`;
}

const nextColony = (w: War): string => w.colonies.filter((c) => !c.with).sort((a, b) => b.lean - a.lean)[0]?.name ?? '';
const boycotting = (w: War): boolean => policyOn(w, 'boycott');

function byPurse(w: War): string {
  const next = !boycotting(w) ? 'switch on the boycott in The cause.'
    : w.people.franklin.here && w.stores.influence >= 3 ? 'have Franklin argue our case in London.'
    : 'pledge the merchants of a port, turn back a taxed cargo, or fit out an armed ship.';
  return `London's will stands at ${Math.ceil(w.will)}. Next: ${next}`;
}

function byUnion(w: War): string {
  const n = colonyWith(w), will = Math.ceil(w.will), to = nextColony(w), met = congressMet(w);
  const have = `${n} of 13 colonies stand with you. London's will is ${will}.`;
  const writer = w.people.jadams.held ? 'Samuel Adams' : 'John Adams';
  if (!met) return `${have} No Congress has met. Six colonies bring one, from September 1774. Next: ${n < 6 || n < 13 ? `send ${writer} to write to ${to}.` : 'wait for it.'}`;
  if (n < 13) return `${have} Next: send ${writer} to write to ${to}, or to speak in Congress.`;
  return `${have} All are with you. Next: ${boycotting(w) ? 'wear London down until its will is under ' + dial(w).unionWill + '.' : 'switch on the boycott in The cause.'}`;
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
  const said = [`By arms: ${arms.now}`, `By the purse: ${purse.now}`, `By union: ${union.now}`];
  const tail = `${towns} towns stand with you, with ${men} men under arms.`;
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
  if (w.when.month + span <= LAST_MONTH) return null;
  const where = w.war && garrison(w) ? 'Boston is still theirs.' : 'Nothing is settled.';
  return make('goes-on', false, 'The war goes on', `December 1776 has come with no road finished. ${where}`, 'Another year, and another try.');
}
