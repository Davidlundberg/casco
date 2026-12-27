/** What a turn nets, and everything that happens to the country while it passes. */
import type { Beat, Stores, War } from '../types';
import { COLONIES, TOWNS, TOWN_IDS } from './data';
import {
  fmt, addColonies, addColony, addLean, addTemper, addWill, armiesAt, clamp, dial, gain, garrison, hid, isOurs, level, levels,
  mood, nameOf, note, ourArmies, ourTowns, rand, spiritCap, word,
} from './lib';
import { share } from './time';

export const policyOn = (w: War, id: War['policies'][number]['id']): boolean => !!w.policies.find((p) => p.id === id)?.on;
const tier = (n: number, list: number[]): number => (n ? list[n - 1]! : 0);

/** in peace the militia live at home and cost little; in war they are paid as soldiers */
export const payOf = (w: War): number => {
  const men = ourArmies(w);
  const wage = w.war ? men.reduce((n, a) => n + Math.ceil(a.men / 550), 0) : Math.floor(men.reduce((n, a) => n + a.men, 0) / 1200);
  return Math.max(0, wage - levels(w, 'storehouse'));
};

/** the home market is only so big: past this, little more of the trade reaches you */
export const MARKET = 16, PAST = 0.2;

/** what a loan from the merchants gives, and what it costs for how long */
export const LOAN = 8, REPAY = 2, TERM = 5;

export function forecast(w: War): Stores {
  let trade = 0, made = 1, voice = 2;
  for (const id of TOWN_IDS) {
    const t = w.towns[id];
    const boston = id === 'boston' && t.held === 'crown';
    if (!isOurs(w, id) && !boston) continue;
    const half = boston ? 0.5 : 1;
    const watched = w.armies.some((a) => a.id === `post-${id}`);
    if (!watched) trade += half * (t.size * 0.4 + (t.route ? 2 : 0) + tier(level(w, id, 'wharf'), [2, 4, 7]) + level(w, id, 'fishery') + level(w, id, 'shipyard') + tier(level(w, id, 'fur'), [3, 4, 6]));
    made += half * level(w, id, 'powder') + (t.route ? 0.5 : 0);
    voice += half * (tier(level(w, id, 'meeting'), [0.5, 0.5, 1]) + tier(level(w, id, 'press'), [0.5, 1, 1.5]) + tier(level(w, id, 'committee'), [0.5, 1, 1.5]));
  }
  trade += w.nations.filter((n) => n.trade).length;
  if (trade > MARKET) trade = MARKET + (trade - MARKET) * PAST;
  if (w.war) trade += 3 * hid(w).ships.length;
  if (policyOn(w, 'boycott')) trade *= 0.7;
  const smuggle = policyOn(w, 'smuggle') ? 4 + 2 * levels(w, 'shipyard') : 0;
  if (policyOn(w, 'muster')) made -= 1;
  const k = share(w);
  return { coin: Math.round((3 + trade + smuggle - payOf(w)) * k) - (hid(w).debt > 0 ? REPAY : 0), powder: Math.round(made * k), influence: Math.round(Math.min(10, voice) * k) + (ourTowns(w).length <= 4 ? 1 : 0) };
}

function pay(w: War, income: Stores, beats: Beat[]): void {
  const short = w.stores.coin + income.coin < 0;
  gain(w, income.coin, income.powder, income.influence);
  const own = income.coin >= 0 ? `Trade brings ${income.coin} coin.` : `Pay takes ${-income.coin} coin more than trade brings.`;
  beats.push({ kind: 'stores', coin: income.coin, powder: income.powder, influence: income.influence, men: 0, text: own });
  if (!short) return;
  let gone = 0;
  for (const a of ourArmies(w)) {
    const n = Math.round(a.men * 0.12);
    a.men -= n;
    gone += n;
    a.spirit = clamp(a.spirit - 10, 20, 100);
  }
  if (!gone) return;
  hid(w).notices.push('r-unpaid');
  beats.push({ kind: 'stores', coin: 0, powder: 0, influence: 0, men: -gone, text: `${fmt(gone)} unpaid men go home.` });
}

function standing(w: War, beats: Beat[]): void {
  const k = share(w);
  if (policyOn(w, 'boycott')) {
    addWill(w, -dial(w).boycott * dial(w).sting * k);
    addColonies(w, 0.1 * k);
    for (const id of TOWN_IDS) if (TOWNS[id].port && w.towns[id].lean > 36) addLean(w, id, -1);
    w.people.hancock.trust = clamp(w.people.hancock.trust - 0.5, 0, 100);
  }
  if (policyOn(w, 'smuggle')) {
    addTemper(w, 1 * k);
    if (rand(w) < 0.14) hid(w).notices.push('r-seized');
  }
  if (policyOn(w, 'muster')) {
    addTemper(w, 1.5 * k);
    for (const a of ourArmies(w)) a.drill = clamp(a.drill + 6, 0, 100);
    word(beats, 'Companies drill on the commons for all to see.');
  }
}

function country(w: War): void {
  const k = share(w), press = levels(w, 'press'), drift = w.level === 'easy' ? 0 : 0.6;
  for (const id of TOWN_IDS) {
    if (id === 'ticonderoga') continue;
    const t = w.towns[id], here = armiesAt(w, id).length > 0, meeting = level(w, id, 'meeting');
    let d = Math.min(3, press * 0.5) + meeting * 2 + (here ? 2 : 0);
    if (t.held === 'crown' && id !== 'boston') d -= 4;
    else if (w.war && !here && !meeting && !t.route) d -= drift;
    d = Math.round(d * k);
    if (d > 0 && t.lean >= 80) d = 0;
    if (d) addLean(w, id, d);
  }
  const voices = Math.min(0.8, levels(w, 'committee') * 0.12 + press * 0.06);
  if (voices) addColonies(w, voices * 0.6 * k);
  for (const [id, , start] of COLONIES) {
    const c = w.colonies.find((x) => x.id === id)!;
    if (id !== 'ma' && c.lean > start) addColony(w, id, -(c.lean - start) * dial(w).drift * (2 - mood(w)) ** 3 * k);
  }
}

function armiesMend(w: War): void {
  for (const a of ourArmies(w)) {
    const boston = a.at === 'cambridge' || a.at === 'charlestown' ? level(w, 'boston', 'hospital') : 0;
    const beds = Math.max(level(w, a.at, 'hospital'), boston);
    if (beds) a.men += Math.round(a.men * beds * 0.03);
    a.drill = clamp(a.drill + level(w, a.at, 'drill') * 5, 0, 100);
    const cap = spiritCap(w);
    a.spirit = clamp(a.spirit > cap ? Math.max(cap, a.spirit - 8) : a.spirit < Math.min(70, cap) ? a.spirit + 6 : a.spirit, 0, 100);
  }
}

/** a leader who no longer trusts you goes his own way */
function ownAccord(w: War, beats: Beat[]): void {
  const adams = w.people.adams;
  if (!w.war && adams.alive && !adams.held && adams.trust < 30 && rand(w) < 0.3) {
    addTemper(w, 4);
    word(beats, 'Samuel Adams does not wait for you, and rouses the town on his own.', 'boston');
  }
}

export function upkeep(w: War, beats: Beat[]): void {
  const k = share(w), h = hid(w);
  const shown = h.shown ?? { ...forecast(w), debt: h.debt > 0 };
  pay(w, shown, beats);
  if (shown.debt && h.debt > 0) h.debt--;
  h.shown = null;
  standing(w, beats);
  country(w);
  if (!w.war && h.ships.length) addWill(w, -0.4 * h.ships.length * k);
  armiesMend(w);
  ownAccord(w, beats);
  if (!w.war) addTemper(w, -dial(w).settle * k);
  // London finds its nerve again unless something keeps wearing at it
  // London gets its nerve back, more slowly under a boycott. Once broken, it stays broken
  if (w.will > 0 && w.will < 95) addWill(w, dial(w).recover * (2 - mood(w)) ** 2 * (policyOn(w, 'boycott') ? dial(w).stubborn : 1) * k);
  if (garrison(w)) addWill(w, -0.3 * k);
  if (w.war) addWill(w, -0.4 * k);
  if (h.cool.guns !== undefined && w.when.month >= h.cool.guns) {
    const a = ourArmies(w).filter((x) => x.at === 'cambridge' || x.at === 'charlestown').sort((x, y) => y.men - x.men)[0] ?? ourArmies(w)[0];
    if (a) {
      a.guns += 10;
      delete h.cool.guns;
      word(beats, `Ten guns come in from the west to ${a.leader}.`, a.at);
      note(w, 'The guns from Ticonderoga reached your army.');
    }
  }
  for (const id of TOWN_IDS) {
    const t = w.towns[id];
    if (t.held === 'us' && id !== 'boston' && !isOurs(w, id) && !armiesAt(w, id).length) t.held = null;
    if (isOurs(w, id) && !h.seen.includes(`over:${id}`)) {
      h.seen.push(`over:${id}`);
      h.notices.push(`r-over:${id}`);
      note(w, `${nameOf(id)} came over to us.`);
    }
  }
  if (ourTowns(w).length <= 4) word(beats, 'The faithful towns send word that they are still with you.');
}
