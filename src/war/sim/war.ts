/** The garrison in Boston, the first shot, and the siege. */
import type { Beat, TownId, War } from '../types';
import { MAX_ARMIES, TOWN_IDS } from './data';
import {
  addLean, addWill, backing, clamp, colonyWith, dial, garrison, garrisonSize, spiritCap, hid, isOurs, level, nameOf, newArmy, note, ourArmies, removeArmy, word, fmt,
} from './lib';
import { byGuns, firstShots, starved } from './mirrors';
import { lines } from './odds';

export function landGarrison(w: War, beats: Beat[]): void {
  if (garrison(w)) return;
  const h = hid(w), men = garrisonSize(w, w.temper);
  const g = newArmy(w, 'garrison', 'The Boston garrison', 'the general', men, 'boston', 75, 70);
  g.guns = 6;
  g.leader = w.when.year >= 1775 ? 'William Howe' : 'Thomas Gage';
  h.garrisonStart = men;
  h.calm = 0;
  w.towns.boston.held = 'crown';
  for (const a of ourArmies(w)) if (a.at === 'boston') { a.at = 'cambridge'; word(beats, `${a.leader} draws his men out of Boston.`, 'cambridge'); }
  beats.push({ kind: 'word', town: 'boston', text: `${fmt(men)} regulars land to garrison Boston.` });
  note(w, 'Regulars came to garrison Boston.');
}

export function startWar(w: War, where: TownId, beats: Beat[]): void {
  if (w.war) return;
  w.war = true;
  for (const a of w.armies.filter((x) => x.id.startsWith('post-'))) removeArmy(w, a.id);
  const h = hid(w);
  h.warMonth = w.when.month;
  w.temper = Math.max(w.temper, 90);
  landGarrison(w, beats);
  const g = garrison(w)!, short = garrisonSize(w, w.temper) - g.men;
  if (short > 0) { g.men += short; hid(w).garrisonStart += short; word(beats, `Ships bring ${fmt(short)} more regulars into Boston.`, 'boston'); }
  let men = TOWN_IDS.filter((id) => isOurs(w, id)).reduce((n, id) => n + 80 + w.towns[id].size * 60 + Math.max(0, w.towns[id].lean) + level(w, id, 'drill') * 120, 0);
  men += [0, 300, 600, 1000][level(w, 'boston', 'cellars')]! + [0, 200, 400, 600][level(w, 'concord', 'cellars')]!;
  men = Math.round(men * backing(w) / 100) * 100;
  const armies = ourArmies(w);
  const host = armies.find((a) => a.id === 'ward') ?? (armies.length < MAX_ARMIES ? newArmy(w, 'ward', "Ward's militia", 'Artemas Ward', 0, 'cambridge', 25) : armies[0]!);
  host.drill = Math.round((host.drill * host.men + 25 * men) / Math.max(1, host.men + men));
  host.men += men;
  host.at = 'cambridge';
  host.spirit = Math.min(spiritCap(w), Math.max(host.spirit, 70));
  beats.push({ kind: 'stores', coin: 0, powder: 0, influence: 0, men, text: `The country turns out. ${fmt(men)} men come in to Cambridge. ${colonyWith(w) < 5 ? 'Few colonies stand with you, so few come.' : 'Other colonies send men too.'}` });
  note(w, `War began at ${nameOf(where)}. ${fmt(men)} men turned out.`);
  firstShots(w, where);
}

export type How = 'storm' | 'guns' | 'hunger' | 'quiet';

export function garrisonLeaves(w: War, how: How, beats: Beat[]): void {
  if (!garrison(w)) return;
  removeArmy(w, 'garrison');
  removeArmy(w, 'column');
  for (const a of w.armies.filter((x) => x.id.startsWith('post-'))) removeArmy(w, a.id);
  const h = hid(w);
  h.away = w.when.month + 24;
  w.towns.boston.held = w.war ? 'us' : null;
  for (const p of Object.values(w.people)) if (p.held && p.side === 'us') { p.held = false; p.where = 'In Boston'; p.at = 'boston'; }
  if (!w.war) {
    word(beats, 'Boston has been quiet so long that the regulars are withdrawn.', 'boston');
    note(w, 'The regulars were withdrawn from Boston.');
    return;
  }
  addLean(w, 'boston', 30, beats, 'The regulars sail away. Boston is free.');
  addWill(w, -8);
  note(w, how === 'storm' ? 'Your army stormed Boston.' : how === 'guns' ? 'Your guns drove the regulars from Boston.' : 'Hungry, the regulars left Boston.');
  beats.push({ kind: 'word', town: 'boston', text: how === 'hunger' ? 'With little left to eat, the regulars take to their ships.' : 'The regulars are gone from Boston.' });
  if (how === 'guns') byGuns(w);
  if (how === 'hunger') starved(w);
}

/** armies before Boston shut it in, turn by turn */
export function siege(w: War, beats: Beat[]): void {
  const g = garrison(w);
  if (!g || !w.war) return;
  const men = lines(w).reduce((n, a) => n + a.men, 0);
  // those out with a column still count: a sortie does not lift the siege
  const all = g.men + (w.armies.find((a) => a.id === 'column')?.men ?? 0);
  // outnumbered and with the roads held, they waste away: left alone, a siege wins in about a year
  if (men < all * dial(w).hold) return;
  const hungry = Math.min(g.men, Math.round(siegeLoss(w, men, all) / 10) * 10);
  g.men -= hungry;
  g.spirit = clamp(g.spirit - 5, 20, 100);
  addWill(w, -1);
  word(beats, `Boston is shut in. The regulars lose ${fmt(hungry)} men to sickness and hunger.`, 'boston');
  if (all - hungry < siegeFloor(w)) garrisonLeaves(w, 'hunger', beats);
}

/** what the regulars lose in a month shut in by `men` */
export function siegeLoss(w: War, men: number, all: number): number {
  // food slips in by sea while the other colonies stand aside
  const help = clamp(colonyWith(w) / 6, 0.7, 1);
  return hid(w).garrisonStart * dial(w).hunger * help * (men >= all * 1.7 ? 1.3 : 1) * (1 + Math.min(4, hid(w).raids) * 0.15 + hid(w).ships.length * 0.2);
}
/** below this many they give up the town */
export const siegeFloor = (w: War): number => Math.max(1200, hid(w).garrisonStart * 0.3);
