/** A season, played in steps. A battle stops it; go() carries on from the next step. */
import type { Army, Beat, TownId, War } from '../types';
import { chooseAim, crownMoves, general, reinforce, siege, sortie } from './crown';
import { TOWN_IDS } from './data';
import { runOrder } from './effects';
import { welcome } from './welcome';
import { ending } from './ending';
import { noGuns, quit } from './mirrors';
import { startBattle } from './fight';
import { addLean, armiesAt, clamp, gain, garrison, has, hid, isOurs, LAST, nameOf, newArmy, note, ourArmies, ourTowns, rand, removeArmy, season } from './lib';
import { newsFor } from './news';
import { lines } from './odds';

const THAW = { easy: 0.15, fair: 0.45, hard: 0.6 };

const QUIT = { easy: 0.5, fair: 0.3, hard: 0.1 };
const STARVE = { easy: 0.9, fair: 0.5, hard: 0.4 };

/** whether the general goes of his own accord at the last: hunger first, then the country against him */
function quits(w: War): boolean {
  const g = garrison(w);
  if (w.season.n !== LAST || !g || !w.war || ourTowns(w).length < 6) return false;
  const starved = hid(w).raids >= 3 && lines(w).reduce((n, a) => n + a.men, 0) >= g.men;
  return rand(w) < (starved ? STARVE : QUIT)[w.level];
}

function howeQuits(w: War, beats: Beat[]): void {
  removeArmy(w, 'garrison');
  w.towns.boston.held = 'us';
  hid(w).freed = 'hunger';
  hid(w).freedAt = w.season.n;
  note(w, hid(w).raids >= 3 ? 'Hungry, the regulars left Boston.' : 'With the country against him, Howe left Boston.');
  quit(w);
  beats.push({ kind: 'word', town: 'boston', text: hid(w).raids >= 3 ? 'With nothing left to eat, the regulars take to their ships.' : 'With the whole country against them, the regulars take to their ships.' });
}

export function openSeason(w: War, beats: Beat[]): void {
  const h = hid(w);
  w.orders = [];
  h.queue = []; h.moved = []; h.warned = []; h.plan = ''; h.stage = 0;
  w.ordersMax = 4;
  for (const p of Object.values(w.people)) p.spent = false;
  if (w.war && w.season.n >= 3) w.people.washington.here = true;
  const g = garrison(w);
  if (g && w.season.n >= 4) g.leader = 'William Howe';
  reinforce(w, beats);
  chooseAim(w);
  if (w.war && w.season.n === LAST && garrison(w)) w.rumour = 'Word is Howe is weighing whether Boston is worth holding.';
  if (h.returnAt >= 0 && w.season.n >= h.returnAt) {
    const port = (['plymouth', 'gloucester', 'salem', 'portsmouth', 'newburyport', 'providence'] as TownId[]).find((t) => !armiesAt(w, t).length);
    if (port) { h.aim = { kind: 'port', town: port }; w.rumour = `Word is the fleet is coming back, to ${nameOf(port)}.`; }
    h.returnAt = -1;
  }
  w.news = newsFor(w);
  w.phase = w.news.length ? 'news' : 'orders';
}

function column(w: War, beats: Beat[]): void {
  const h = hid(w);
  if (w.war || w.season.n === 0) return;
  const town = h.aim.town;
  const men = 900;
  const plan = h.plan;
  if (plan !== 'stand' && plan !== 'road') {
    beats.push({ kind: 'move', army: 'column', from: 'boston', to: town, text: `Regulars march to ${nameOf(town)}.` });
    addLean(w, town, 8, beats, 'They find the stores gone, and march home.');
    note(w, `The regulars marched on ${nameOf(town)} and found nothing.`);
    return;
  }
  const g = garrison(w)!;
  g.men -= men;
  const col: Army = newArmy(w, 'column', "The regulars' column", general(w), null, men, town, 75, plan === 'road' ? 55 : 65);
  beats.push({ kind: 'move', army: 'column', from: 'boston', to: town, text: `${men} regulars march to ${nameOf(town)}.` });
  const here = armiesAt(w, town).map((a) => a.id);
  const militia = Math.round((700 + Math.max(0, w.towns[town].lean) * 10) / 50) * 50;
  beats.push({ kind: 'word', town, text: `${militia} townsmen turn out to meet them. A shot is fired.` });
  startBattle(w, town, 'first', 'crown', col.id, 'boston', here, militia);
}

function hill(w: War, beats: Beat[]): void {
  const h = hid(w), g = garrison(w);
  if (h.plan !== 'hill' && h.plan !== 'hillWarren') return;
  const mine = armiesAt(w, 'charlestown').concat(armiesAt(w, 'cambridge')).sort((a, b) => b.men - a.men)[0];
  const men = sortie(w);
  if (!g || !mine || men < 600 || w.towns.charlestown.held === 'crown') return void beats.push({ kind: 'word', text: 'The night passes and no one comes.' });
  mine.at = 'charlestown';
  mine.dug = true;
  g.men -= men;
  const col = newArmy(w, 'column', "The regulars' assault", general(w), null, men, 'charlestown', g.drill, g.spirit);
  beats.push({ kind: 'move', army: col.id, from: 'boston', to: 'charlestown', text: `${men} regulars cross the water at the hill.` });
  if (h.plan === 'hillWarren') {
    mine.spirit = clamp(mine.spirit + 20, 0, 100);
    if (rand(w) < 0.4) {
      w.people.warren.alive = false;
      w.people.warren.here = false;
      beats.push({ kind: 'word', town: 'charlestown', text: 'Joseph Warren is killed on the hill.' });
      note(w, 'Joseph Warren fell on the hill above Charlestown.');
    }
  }
  startBattle(w, 'charlestown', 'hill', 'crown', col.id, 'boston', [mine.id]);
}

function upkeep(w: War, beats: Beat[]): void {
  const h = hid(w);
  const press = TOWN_IDS.filter((t) => has(w, t, 'press')).length;
  const drift = w.level === 'easy' ? 1 : w.level === 'hard' ? 5 : 3;
  for (const id of TOWN_IDS) {
    if (id === 'ticonderoga') continue;
    const t = w.towns[id], here = armiesAt(w, id).length > 0;
    let d = press * 2 + (has(w, id, 'meeting') ? 4 : 0) + (here ? 4 : 0);
    if (t.held === 'crown' && id !== 'boston') d -= 7;
    else if (w.war && !here && !has(w, id, 'meeting') && !w.towns[id].route && !h.steady.includes(id)) d -= drift;
    if (d) addLean(w, id, d);
  }
  let coin = 3, powder = 1;
  const from: string[] = [];
  for (const t of ourTowns(w)) {
    if (t.id === 'boston' && !t.held) coin += 2;
    coin += 0.5;
    if (t.route) { coin += 2; powder += 1; }
    if (has(w, t.id, 'wharf')) { coin += 2; from.push(`the ${nameOf(t.id)} wharf`); }
    if (has(w, t.id, 'powder')) { powder += 2; from.push(`the ${nameOf(t.id)} mill`); }
    if (has(w, t.id, 'storehouse')) { coin += 1; powder += 1; from.push(`the ${nameOf(t.id)} storehouse`); }
  }
  // the watch and the hospitals must be paid
  coin = Math.floor(coin) - TOWN_IDS.reduce((n, id) => n + Number(has(w, id, 'watch')) + Number(has(w, id, 'hospital')), 0);
  let back = 0;
  for (const a of ourArmies(w)) {
    const near = a.at === 'cambridge' || a.at === 'charlestown';
    if (has(w, a.at, 'hospital') || (near && has(w, 'boston', 'hospital'))) {
      const n = Math.round(a.men / 15);
      a.men += n;
      back += n;
    }
  }
  gain(w, coin, powder);
  const said = [`Towns send ${coin} coin and ${powder} powder.`, from.length ? `Some from ${from.slice(0, 2).join(' and ')}.` : '', back ? `The hospital returns ${back} men.` : ''];
  beats.push({ kind: 'stores', coin, powder, men: back, text: said.filter(Boolean).join(' ') });
  for (const a of ourArmies(w)) {
    if (has(w, a.at, 'drill')) a.drill = clamp(a.drill + 10, 0, 100);
    a.spirit = clamp(a.spirit + (a.spirit < 70 ? 8 : 0), 0, 100);
  }
  const at = armiesAt(w, 'cambridge').concat(armiesAt(w, 'charlestown')).sort((a, b) => b.men - a.men)[0];
  if (h.gunsDue >= 0 && w.season.n >= h.gunsDue && at && w.season.n === 5 && !h.seen.includes('thaw') && rand(w) < THAW[w.level]) {
    h.seen.push('thaw');
    h.gunsDue = 6;
    beats.push({ kind: 'word', town: 'springfield', text: 'A thaw. The ice will not bear the sleds, and the guns wait.' });
    note(w, 'A thaw held up the guns.');
  } else if (h.gunsDue >= 0 && w.season.n >= h.gunsDue && at) {
    at.guns += 10;
    h.gunsDue = -1;
    beats.push({ kind: 'word', town: 'cambridge', text: `Ten guns come in from the lake to ${at.leader}.` });
    note(w, 'The guns from Ticonderoga reached Cambridge.');
  }
  if (h.cautious > 0) h.cautious--;
  if (h.gloom > 0) h.gloom--;
  for (const t of Object.values(w.towns)) if (t.held === 'us' && !isOurs(t) && !armiesAt(w, t.id).length) t.held = null;
}

/** run on until the season ends or something needs the player */
export function run(w: War, beats: Beat[]): void {
  const h = hid(w);
  for (;;) {
    welcome(w, beats);
    if (w.battle) { w.phase = 'battle'; return; }
    if (h.pending.length) { w.mirrors.push(h.pending.shift()!); w.phase = 'mirror'; return; }
    if (h.stage === 0) {
      const o = h.queue.shift();
      if (o) runOrder(w, o.key, beats); else h.stage = 1;
    } else if (h.stage === 1) { h.stage = 2; column(w, beats); hill(w, beats); }
    else if (h.stage === 2) { h.stage = 3; crownMoves(w, beats); }
    else if (h.stage === 3) { h.stage = 4; siege(w, beats); }
    else if (h.stage === 4) { h.stage = 5; upkeep(w, beats); }
    else if (h.stage === 5) {
      h.stage = 6;
      const g = garrison(w);
      if (g && g.men < 1500 && w.war) {
        removeArmy(w, 'garrison');
        w.towns.boston.held = 'us';
        h.freed = 'hunger';
        h.freedAt = w.season.n;
        note(w, 'Starved out, the regulars left Boston.');
        quit(w);
        beats.push({ kind: 'word', town: 'boston', text: 'Starved out, the regulars take to their ships.' });
      }
      if (quits(w)) howeQuits(w, beats);
      if (w.season.n === 5 && w.war && w.towns.ticonderoga.held === 'crown') noGuns(w);
    } else {
      const end = ending(w);
      if (end) { w.ending = end; w.phase = 'end'; w.news = []; return; }
      if (w.season.n >= LAST) return;
      w.season = season(w.season.n + 1);
      openSeason(w, beats);
      return;
    }
  }
}
