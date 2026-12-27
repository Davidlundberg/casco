/** The regulars on the map short of war: detachments posted to ports, patrols, and a march the general is pushed into. */
import type { Army, Beat, TownId, War } from '../types';
import { TOWNS, TOWN_IDS } from './data';
import { fmt, addLean, addTemper, addWill, amt, armiesAt, dial, garrison, hid, level, nameOf, newArmy, note, rand, removeArmy, sting, word } from './lib';
import { landGarrison } from './war';

export const MOST_POSTS = 2;
/** our men must be this many times theirs before they turn back without a shot */
export const CLEARLY = 1.2;
const PORTS = TOWN_IDS.filter((t) => TOWNS[t].port && t !== 'boston');

export const posts = (w: War): Army[] => w.armies.filter((a) => a.id.startsWith('post-'));
export const postAt = (w: War, town: TownId): Army | undefined => posts(w).find((a) => a.at === town);
export const menAt = (w: War, town: TownId): number => armiesAt(w, town).reduce((n, a) => n + a.men, 0);
export const needed = (men: number): number => Math.ceil((men * CLEARLY) / 50) * 50;
export const columnSize = (w: War): number => Math.min(900, Math.max(300, (garrison(w)?.men ?? 2000) - 600));

function pick(w: War, list: TownId[]): TownId | null {
  return list.length ? list[Math.floor(rand(w) * list.length)]! : null;
}

/** a port that boycotts, runs goods or trades on its own is the first to be watched */
function toWatch(w: War): TownId | null {
  const loud = (t: TownId): boolean => w.policies.some((p) => p.on && p.id !== 'muster') || w.towns[t].route || w.when.month < (hid(w).cool[`refuse|${t}`] ?? 0);
  const open = PORTS.filter((t) => w.towns[t].held === null && !postAt(w, t) && !armiesAt(w, t).length && level(w, t, 'works') === 0);
  const first = open.filter(loud);
  return pick(w, first.length && rand(w) < 0.8 ? first : open);
}

/** what the general sets in train as a turn opens; the talk of it reaches the player at once */
export function planPosts(w: War): string {
  const h = hid(w);
  h.post = null;
  h.patrol = false;
  if (w.war || !garrison(w)) return '';
  let talk = '';
  if (posts(w).length < MOST_POSTS && rand(w) < 0.6) {
    h.post = toWatch(w);
    if (h.post) talk += ` Men are to be posted at ${nameOf(h.post)} to watch the port. A company standing there would keep them out.`;
  }
  if (rand(w) < 0.3) {
    h.patrol = true;
    talk += ' Patrols are on the roads out of Boston, and secret work near Boston is riskier.';
  }
  return talk;
}

/** once in a war, London may push the general to march on our companies */
export function pushed(w: War): TownId | null {
  const h = hid(w);
  if (w.war || h.pushed || w.will >= 70) return null;
  h.pushed = true;
  if (rand(w) >= dial(w).push) return null;
  const held = TOWN_IDS.filter((t) => t !== 'boston' && menAt(w, t) > 0 && w.towns[t].held === null).sort((a, b) => menAt(w, b) - menAt(w, a));
  const town = held[0] ?? 'concord';
  if (!garrison(w)) landGarrison(w, h.beats);
  return town;
}

export function recallPost(w: War, a: Army, beats: Beat[], why: string): void {
  removeArmy(w, a.id);
  delete hid(w).cool[a.id];
  word(beats, why, a.at);
}

export function movePosts(w: War, beats: Beat[]): void {
  const h = hid(w);
  for (const a of posts(w)) {
    if (w.war || !garrison(w) || w.when.month >= (h.cool[a.id] ?? 0)) recallPost(w, a, beats, `The regulars posted at ${nameOf(a.at)} are called back.`);
    else addLean(w, a.at, -3, beats, `The regulars in the street wear on ${nameOf(a.at)}.`);
  }
  const town = h.post;
  h.post = null;
  if (!town || w.war || !garrison(w) || postAt(w, town)) return;
  if (menAt(w, town) || level(w, town, 'works') > 0) {
    word(beats, `The regulars find ${nameOf(town)} guarded and do not land.`, town);
    note(w, `Your guard kept the regulars out of ${nameOf(town)}.`);
    return;
  }
  const men = 200 + Math.round(w.temper / 25) * 50;
  newArmy(w, `post-${town}`, `The guard at ${nameOf(town)}`, 'a British captain', men, town, 70);
  h.cool[`post-${town}`] = w.when.month + 9;
  beats.push({ kind: 'move', army: `post-${town}`, from: 'boston', to: town, text: `${fmt(men)} regulars are posted at ${nameOf(town)}. Its trade stops.` });
  addLean(w, town, -6, beats, `${nameOf(town)} is watched.`);
  note(w, `The regulars posted men at ${nameOf(town)}.`);
}

/** our company is clearly the larger: the guard packs up and goes */
export function faceDown(w: War, town: TownId, beats: Beat[]): void {
  const a = postAt(w, town);
  if (!a || w.war) return word(beats, 'There is no one to face there now.', town);
  if (menAt(w, town) < needed(a.men)) return word(beats, 'Our men are too few, and hold back.', town);
  recallPost(w, a, beats, `Our men face the regulars at ${nameOf(town)}, and the regulars march back to Boston.`);
  addTemper(w, 4);
  addWill(w, -sting(w, 1));
  addLean(w, town, amt(w, 8), beats, `${nameOf(town)} cheers.`);
  note(w, `Your men faced down the regulars at ${nameOf(town)}.`);
}
