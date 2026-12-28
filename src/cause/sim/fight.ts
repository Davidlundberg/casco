/** Fights: who meets whom, the sums for battle.ts, and what a result does. Preview and end share all of it. */
import type { Force, Game, PlaceId, Preview } from '../types';
import type { Setup } from './inner';
import { forecast, open } from './battle';
import { CROWN, FIGHT, FORT, GARRISON_COVER, PLACES, SPOKEN } from './data';
import { sail } from './fleet';
import {
  atWork, built, companiesAt, crownAt, fmt, force, gain, garrison, hid, lose, nameOf, plural, rand, removeForce, safeFrom, steps, storesOurs, word, working, wouldFall, type Fight,
} from './lib';
import { patience } from './london';

export function militia(g: Game, p: PlaceId): number {
  const h = hid(g);
  const turn = [p, ...PLACES[p].roads].reduce((n, q) => n + Math.max(0, g.places[q].support) * FIGHT.militia, 0);
  const committee = (working(g, p, 'committee') >= 2 ? FIGHT.committee : 0)
    + PLACES[p].roads.filter((q) => working(g, q, 'committee') >= 3).length * FIGHT.committee;
  const cellars = working(g, p, 'cellars') >= 3 ? FIGHT.cellars : 0;
  return turn * (h.warned.includes(p) ? 2 : 1) + committee + cellars;
}

/** what one man of a company counts for, before stores and leaders */
export const skill = (c: Force): number => (1 + FIGHT.drill * c.drill) * (c.armed ? FIGHT.armed : 1) * (c.guns ? FIGHT.guns : 1);

const powder = (stores: number): number => 1 + FIGHT.store * Math.min(FIGHT.stores, stores);
/** what the ground, the earthworks and the guns of a town spare its defenders */
const shelter = (g: Game, p: PlaceId): number =>
  Math.min(FIGHT.cover, PLACES[p].cover + g.places[p].works * FIGHT.works + working(g, p, 'battery') * FIGHT.battery);
/** what these men would be worth to a column that comes for this town, on the scale of a forecast, if each company grows by `more`; 0 if nobody stands there */
export const defence = (g: Game, p: PlaceId, men: Force[], more = 0): number =>
  (men.length ? ((men.reduce((n, c) => n + (c.men + more) * skill(c), 0) + militia(g, p)) * powder(storesOurs(g))) / Math.sqrt(1 - shelter(g, p)) : 0);

/** we see the plan of every wing where we have eyes: a committee room here or next door, Revere, or someone watching the garrison */
export const eyes = (g: Game, p: PlaceId): boolean =>
  hid(g).watched || (atWork(g, 'revere') && g.people.revere.at === p)
  || [p, ...PLACES[p].roads].some((q) => working(g, q, 'committee') > 0);

/** share the Crown's men lose in worth this season */
export const crownWeak = (g: Game): number => {
  const h = hid(g);
  return h.weaker.filter((w) => g.turn >= w.from && g.turn <= w.until).reduce((n, w) => n * (1 - w.share), 1);
};

const STEPS_TAKEN = 2;
/** what a column does in the town where its road ends */
function arrival(g: Game, at: PlaceId, landing = false): { store: 'none' | 'hidden' | 'cellars' | 'lost'; falls: number; stays: boolean } {
  const h = hid(g), place = g.places[at], level = CROWN[g.level];
  const store = place.store !== 'us' ? 'none' : h.hid.includes(at) || h.stash >= g.turn ? 'hidden' : built(g, at, 'cellars') ? 'cellars' : 'lost';
  const posts = g.forces.filter((f) => f.role === 'post' && f.id !== 'fort').length;
  return { store, falls: wouldFall(g, at, STEPS_TAKEN), stays: landing || (g.war && !!garrison(g) && posts < level.posts && place.support < 3 && !crownAt(g, at)) };
}
function arrivalWords(g: Game, at: PlaceId, landing: boolean): string {
  const { store, falls, stays } = arrival(g, at, landing), name = nameOf(at);
  const out = [falls ? `${name} falls ${steps(falls)}${store === 'lost' ? ', and your powder store is destroyed' : ''}.`
    : store === 'lost' ? `${name} stays with you, but your powder store is destroyed.` : `${name} stays with you.`];
  if (store === 'hidden' || store === 'cellars') out.push('The powder stays hidden.');
  if (stays) out.push('The regulars stay, and the town is not yours until they are gone.');
  return out.join(' ');
}

function setup(g: Game, f: Fight): Setup {
  const h = hid(g), place = g.places[f.place], us = f.attacker === 'us';
  const men = f.ours.map((id) => force(g, id)!).filter(Boolean);
  const theirs = force(g, f.theirs)!;
  const companyMen = men.reduce((n, c) => n + c.men, 0);
  const led = atWork(g, 'washington') && g.people.washington.at === f.place;
  const stores = Math.min(FIGHT.stores, h.stores), base = garrison(g), march = h.marches.find((m) => m.id === theirs.id);
  const sum = men.reduce((n, c) => n + c.men * skill(c), 0) * (led ? FIGHT.washington : 1) + f.militia;
  const oursMen = companyMen + f.militia;
  const weak = crownWeak(g);
  const cover = us ? (theirs.id === 'fort' ? FORT.cover : theirs.role === 'garrison' ? GARRISON_COVER : PLACES[f.place].cover / 2) : shelter(g, f.place);
  const sees = eyes(g, f.place);
  const good: string[] = [], bad: string[] = [];
  if (f.militia) good.push(`${fmt(f.militia)} townsmen turn out to help`);
  if (stores) good.push(`Your powder stores: your men fight ${stores * 10}% better`);
  if (men.some((c) => c.drill)) good.push('Drilled men');
  if (men.some((c) => c.armed)) good.push('Armed at your armory');
  if (men.some((c) => c.guns)) good.push('Cannon');
  if (led) good.push('Washington commands: they fight 25% better');
  if (!us && place.works) good.push('Earthworks');
  if (!us && working(g, f.place, 'battery')) good.push('The gun battery');
  if (sees) good.push('You know all their plans');
  if (weak < 1) good.push('The regulars are weaker this season');
  bad.push('One regular fights as well as one and a half ordinary men');
  if (!sees) bad.push('The plan of one of their wings is hidden');
  if (us && cover > 0.15) bad.push(theirs.id === 'fort' ? 'They fight from behind walls' : 'They hold the ground');
  if (!oursMen || (f.militia && !companyMen)) bad.push('You have no company there, only townsmen');
  const fort = place.fort;
  const ifWon = us ? (theirs.role === 'garrison' ? `The regulars sail and ${place.name} is free.`
    : fort ? 'Ticonderoga and its cannon are yours.' : `${place.name} is free of the Crown.`)
    : march?.landing ? 'They are driven back to their ships.' : base ? `The column is beaten and goes back to ${nameOf(base.at)}.` : 'The column is beaten and leaves by sea.';
  const last = march?.path.at(-1) ?? f.place;
  const ifLost = us ? 'Your men fall back to safe ground.' : f.place === last ? arrivalWords(g, f.place, !!march?.landing) : `They march on to ${nameOf(last)}.`;
  return {
    place: f.place,
    title: us ? (fort ? 'The fort on the lake' : `The attack on ${place.name}`) : march?.landing ? `The landing at ${place.name}` : `The regulars come to ${place.name}`,
    ground: fort ? 'fort' : f.place === 'boston' ? 'town' : f.place === 'charlestown' ? 'hill' : g.season === 'spring' ? 'spring' : g.season === 'summer' ? 'summer' : 'road',
    attacker: f.attacker,
    ours: { men: oursMen, worth: (sum / Math.max(1, oursMen)) * powder(stores) },
    theirs: { men: theirs.men, worth: FIGHT.regular * weak },
    cover: [cover, cover, cover], eyes: sees,
    names: fort ? ['The water gate', 'The wall', 'The landing'] : f.place === 'concord' ? ['The left', 'The bridge', 'The right']
      : f.place === 'salem' ? ['The left', 'The drawbridge', 'The right'] : ['The left', 'The road', 'The right'],
    militia: f.militia, ifWon, ifLost, for: good, against: bad,
  };
}

/** the column's next fight along its path from step `from`, or null when it reaches the end unmet */
export function columnFight(g: Game, id: string, from: number): Fight | null {
  const h = hid(g), m = h.marches.find((x) => x.id === id)!;
  for (let i = from; i < m.path.length; i++) {
    const p = m.path[i], ours = companiesAt(g, p).map((c) => c.id), goal = i === m.path.length - 1;
    const alone = goal && !ours.length && (h.warned.includes(p) || working(g, p, 'committee') >= 2) ? militia(g, p) : 0;
    if (ours.length || alone >= 200) return { place: p, attacker: 'crown', ours, theirs: id, militia: militia(g, p), march: i };
  }
  return null;
}

/** every fight of this season, in order: our attacks first, then the columns */
export function fights(g: Game): Fight[] {
  const out: Fight[] = [];
  for (const enemy of g.forces) {
    if (enemy.side !== 'crown' || enemy.role === 'column') continue;
    const ours = companiesAt(g, enemy.at).map((c) => c.id);
    if (ours.length) out.push({ place: enemy.at, attacker: 'us', ours, theirs: enemy.id, militia: 0, march: 0 });
  }
  for (const { id, landing } of hid(g).marches) {
    const f = hid(g).columns.includes(id) ? columnFight(g, id, landing ? 0 : 1) : null;
    if (f) out.push(f);
  }
  return out;
}

export function openFight(g: Game, f: Fight): void {
  const column = force(g, f.theirs);
  if (column?.role === 'column') column.at = f.place;
  g.battle = open(setup(g, f), () => rand(g));
  g.phase = 'battle';
}

export const forecastFor = (g: Game, f: Fight): Preview => forecast(setup(g, f));

/** men of a column go back to the base they came from; with no base left they leave by sea */
export function goHome(g: Game, id: string): void {
  const column = force(g, id)!, base = garrison(g);
  removeForce(g, id);
  if (base) base.men += column.men;
}
const homeWords = (g: Game, who: string): string => { const base = garrison(g); return base ? `${who} goes back to ${nameOf(base.at)}.` : `${who} leaves by sea.`; };

/** the men a fleet put ashore make the town their base */
function settleIn(g: Game, column: Force, at: PlaceId): void {
  const post = crownAt(g, at);
  if (post) { column.men += post.men; removeForce(g, post.id); }
  Object.assign(column, { role: 'garrison', name: at === 'boston' ? 'The Boston garrison' : `The regulars at ${nameOf(at)}`, short: 'Garrison' });
  g.shut = at === 'boston';
  word(g, at, false, `The regulars hold ${nameOf(at)}. Their columns now march from there.`);
}

/** a column reaches the end of its road */
export function arrive(g: Game, id: string): void {
  const h = hid(g), column = force(g, id), m = h.marches.find((x) => x.id === id);
  if (!column || !m) return;
  const at = m.path[m.path.length - 1], place = g.places[at];
  if (!m.landing) g.beats.push({ kind: 'move', piece: id, from: column.at, to: at, men: column.men, text: `${fmt(column.men)} regulars march into ${place.name}.` });
  column.at = at;
  if (companiesAt(g, at).length && !m.landing) {
    word(g, at, true, `The column finds your men at ${place.name} and turns back.`, id);
    return goHome(g, id);
  }
  const { store, stays } = arrival(g, at, m.landing), stay = CROWN[g.level].stay;
  if (store === 'hidden') word(g, at, true, `The powder at ${place.name} was hidden. The column finds nothing.`);
  else if (store === 'cellars') word(g, at, true, `The cellars at ${place.name} keep the powder safe.`);
  else if (store === 'lost') { place.store = null; word(g, at, false, `The regulars destroy the powder store at ${place.name}.`); }
  h.raided.push(at);
  lose(g, at, STEPS_TAKEN, m.landing ? 'The regulars land' : 'The regulars march in');
  if (m.landing) settleIn(g, column, at);
  else if (stays) {
    h.posts[id] = g.turn + stay;
    Object.assign(column, { role: 'post', name: `The post at ${place.name}`, short: 'Post' });
    word(g, at, false, `The column stays at ${place.name} for ${plural(stay, 'season')}.`);
  } else {
    word(g, at, null, homeWords(g, 'The column'), id);
    goHome(g, id);
  }
}

/** word of a fight won: the town comes a step, and so does every neighbor that is not ours yet */
function cheer(g: Game, p: PlaceId): void {
  if (!crownAt(g, p)) gain(g, p, 1, 'Word of the victory');
  for (const q of PLACES[p].roads) if (!crownAt(g, q)) gain(g, q, 1, 'Word of the victory', SPOKEN);
}

/** write the battle's result into the campaign */
export function settle(g: Game): void {
  const h = hid(g), f = h.fight!, b = g.battle!, won = b.over!.won;
  const place = g.places[f.place], enemy = force(g, f.theirs)!;
  const first = b.wings.reduce((n, w) => n + w.oursAtFirst, 0), now = b.wings.reduce((n, w) => n + w.ours, 0);
  const theirNow = b.wings.reduce((n, w) => n + w.theirs, 0);
  const ourLoss = Math.max(0, first - now), theirLoss = Math.max(0, enemy.men - theirNow);
  g.beats.push({ kind: 'fight', place: f.place, won, ourLoss, theirLoss, text: `${b.title}: ${won ? 'you won' : 'you lost'}. We lost ${fmt(ourLoss)} men and they lost ${fmt(theirLoss)}.` });
  enemy.men = Math.max(0, theirNow);
  const share = first ? ourLoss / first : 0;
  const ours = f.ours.map((id) => force(g, id)!).filter(Boolean);
  for (const c of ours) c.men -= Math.round(c.men * share);
  if (!won) {
    const origin = (id: string): PlaceId => {
      const from = h.marched[id];
      return f.attacker === 'us' && from && !crownAt(g, from) ? from : safeFrom(g, f.place);
    };
    for (const c of ours) {
      const to = origin(c.id);
      g.beats.push({ kind: 'move', piece: c.id, from: c.at, to, men: c.men, text: `${c.name} fall back to ${nameOf(to)}.` });
      c.at = to;
    }
  }
  for (const c of ours) {
    if (c.men >= 50) continue;
    removeForce(g, c.id);
    word(g, c.at, false, `${c.name} are broken up and go home.`, c.id);
  }
  h.fought[won ? 'won' : 'lost'] += 1;
  const { warren, washington } = g.people;
  if (!won && atWork(g, 'warren') && warren.at === f.place && rand(g) < 1 / 3) {
    warren.fallen = true;
    warren.seated = false;
    g.beats.push({ kind: 'person', id: 'warren', good: false, text: `Joseph Warren is killed at ${place.name}.` });
    g.story.push(`Joseph Warren was killed at ${place.name}.`);
  }
  // whoever led the men goes back with them
  if (!won && ours.length) for (const p of [warren, washington]) if (atWork(g, p.id) && p.at === f.place) p.at = ours[0].at;
  // the ending lists what was won from them; how many fights there were is in its text
  if (won && (f.attacker === 'us' || enemy.id.startsWith('land'))) g.story.push(`${b.title}, ${g.when}: you won.`);
  if (won) cheer(g, f.place);
  if (f.attacker === 'us') {
    if (won) {
      removeForce(g, enemy.id);
      if (enemy.role === 'garrison') freed(g, enemy, 'The regulars sail away.');
      else {
        const fort = enemy.id === 'fort';
        word(g, f.place, true, fort ? 'Ticonderoga is yours, with its powder and cannon.' : `No regulars are left at ${place.name}.`, enemy.id);
        if (fort) {
          place.support = 2;
          if (place.store === 'crown') place.store = 'us';
          patience(g, -1, 'You took a fort of the King');
        }
      }
    }
  } else if (won && enemy.id.startsWith('land')) {
    removeForce(g, enemy.id);
    word(g, f.place, true, 'The fleet takes its men aboard and turns back to sea.', enemy.id);
    sail(g);
  } else if (won || enemy.men < 50) {
    word(g, f.place, won ? true : null, homeWords(g, 'What is left of the column'), enemy.id);
    goHome(g, enemy.id);
  } else {
    const next = columnFight(g, enemy.id, f.march + 1);
    if (next) h.queue.unshift(next);
  }
  g.battle = null;
  h.fight = null;
}

/** the regulars give up their base for good */
export function freed(g: Game, base: Force, how: string): void {
  removeForce(g, base.id);
  g.shut = false;
  word(g, base.at, true, `${how} ${nameOf(base.at)} is free.`, base.id);
  g.story.push(`${nameOf(base.at)} was freed in ${g.when}.`);
  sail(g);
}
