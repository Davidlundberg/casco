/** Plays the bots of cause-bots.ts through whole games and counts what happened. */
import { sim } from '../../src/cause/sim';
import { cardsOf } from '../../src/cause/sim/cards';
import { LAST_TURN } from '../../src/cause/sim/data';
import type { Game, Level } from '../../src/cause/types';
import { answerOf, BOTS, chosen, giveOrders, roller, type BotName } from './cause-bots';

export const SLOW = !!process.env.SLOW;

export interface Played {
  name: BotName; level: Level; won: boolean; held: number;
  /** the season war began, or null */
  war: number | null; fights: number; fightsWon: number; orders: number; coin: number; built: number;
  /** towns held at the end of each season */
  path: number[];
  /** the forecast's chance and what came of it, for fights left to play out */
  forecasts: [number, boolean][];
  answers: Record<string, string>;
  /** the forecast's chance of every fight, how many were lost, and how often what it cost was inside the range told */
  lost: number; inside: [ours: number, theirs: number];
  /** seasons with no fight, no town won or lost and no regulars on the move; and the longest run of war seasons with no fight and none in sight */
  empty: number; calmest: number;
  /** seasons of the first year with less income than at the start */
  poorer: number;
  /** a fleet put its men ashore after Boston was freed, and the deepest fall in towns held after it */
  landed: number; deepest: number;
  posts: number; mostPosts: number; mostGarrison: number; freed: boolean; freedAt: number | null; hints: string[];
  g: Game;
}

/** one answer forced, to see what it is worth */
export interface Forced { card: string; answer: string }

export function play(name: BotName, seed: number, level: Level, forced?: Forced, watch?: (g: Game) => void, fight?: (g: Game) => void): Played {
  const bot = BOTS[name], r = roller(seed * 31 + name.length * 7 + name.charCodeAt(0)), g = sim.create(seed, level);
  const out: Played = { name, level, won: false, held: 0, war: null, fights: 0, fightsWon: 0, orders: 0, coin: 0, built: 0, path: [], forecasts: [], lost: 0, inside: [0, 0], empty: 0, calmest: 0, poorer: 0, landed: 0, deepest: 0, answers: {}, posts: 0, mostPosts: 0, mostGarrison: 0, freed: false, freedAt: null, hints: [], g };
  const income = g.income;
  let fought = false, quiet = 0, threat = false, had = '';
  for (let step = 0; step < 400 && g.phase !== 'end'; step++) {
    if (g.phase === 'card') {
      if (g.card!.answers.length && !g.card!.after) {
        const own = answerOf(g, bot, r);
        const want = forced?.card === g.card!.id ? g.card!.answers.find((a) => a.id === forced.answer && !a.blocked) : undefined;
        out.answers[g.card!.id] = (want ?? own).id;
        sim.answer(g, (want ?? own).id);
      }
      sim.read(g);
    } else if (g.phase === 'pick') sim.choose(g, chosen(g, r));
    else if (g.phase === 'battle') {
      const { chance, ourLoss, theirLoss } = g.battle!.preview;
      fight?.(g);
      sim.leave(g);
      const won = g.battle!.over!.won, w = g.battle!.wings;
      const us = w.reduce((n, x) => n + x.oursAtFirst - x.ours, 0), them = w.reduce((n, x) => n + x.theirsAtFirst - x.theirs, 0);
      if (us >= ourLoss[0] && us <= ourLoss[1]) out.inside[0]++;
      if (them >= theirLoss[0] && them <= theirLoss[1]) out.inside[1]++;
      out.fights++;
      fought = true;
      if (won) out.fightsWon++;
      else out.lost++;
      out.forecasts.push([chance, won]);
      sim.leaveField(g);
    } else if (g.phase === 'news') {
      out.path.push(g.goal.held);
      const now = Object.values(g.places).filter((p) => p.held).map((p) => p.id).join();
      if (g.turn < 3 && g.income < income) out.poorer++;
      if (!fought && now === had && !g.beats.some((b) => 'text' in b && /regulars (set out|march into)|regulars ashore/.test(b.text))) out.empty++;
      had = now;
      quiet = !g.war || fought || threat ? 0 : quiet + 1;
      out.calmest = Math.max(out.calmest, quiet);
      out.landed += g.beats.filter((b) => /regulars ashore/.test(b.text)).length;
      if (g.war && out.war === null) out.war = g.turn;
      if (out.freedAt === null && out.mostGarrison && !g.forces.some((f) => f.role === 'garrison') && g.war) out.freedAt = g.turn;
      const posts = g.forces.filter((f) => f.role === 'post' && f.at !== 'ticonderoga').length;
      out.posts += posts;
      out.mostPosts = Math.max(out.mostPosts, posts);
      out.mostGarrison = Math.max(out.mostGarrison, g.forces.find((f) => f.role === 'garrison')?.men ?? 0);
      sim.read(g);
    } else {
      if (g.goal.hint) out.hints.push(g.goal.hint.text);
      watch?.(g);
      fought = false;
      threat = !!g.fleet || g.intents.some((i) => i.kind === 'march');
      const builds = g.buildsLeft;
      giveOrders(g, bot, r);
      out.orders += g.orders.length;
      out.built += builds - g.buildsLeft;
      sim.end(g);
    }
  }
  if (out.freedAt !== null) for (let i = out.freedAt; i < out.path.length; i++) for (let j = i + 1; j < out.path.length; j++) out.deepest = Math.max(out.deepest, out.path[i] - out.path[j]);
  out.won = g.ending!.won;
  out.held = g.goal.held;
  out.coin = g.coin;
  out.freed = !g.forces.some((f) => f.role === 'garrison') && g.war;
  return out;
}

export interface Tally {
  games: number; wins: number; held: number; fights: number; fightsWon: number; war: number; warTurn: number; orders: number; coin: number; built: number;
  posts: number; garrison: number; freed: number; path: number[];
  /** share of fights that read 97 or more, fights lost a game, share inside the ranges told, seasons with nothing in them, share of games with an income below the start's in the first year */
  sure: number; lost: number; inside: [number, number]; empty: number; poorer: number;
  /** games with four seasons left after Boston was freed: how many, and the share with a landing and with a fall of two towns; share of war games with more than two quiet seasons in a row */
  after: [games: number, landed: number, fell: number]; quiet: number;
  /** those with nine or more after season 6 (and 9): how many there were and how many won */
  lead6: [number, number]; lead9: [number, number]; behind9: [number, number];
}
export function tally(all: Played[]): Tally {
  const mean = (f: (p: Played) => number): number => all.reduce((n, p) => n + f(p), 0) / Math.max(1, all.length);
  const share = (list: Played[]): [number, number] => [list.length, list.filter((p) => p.won).length / Math.max(1, list.length)];
  const wars = all.filter((p) => p.war !== null);
  const fights = all.flatMap((p) => p.forecasts), late = all.filter((p) => p.freedAt !== null && p.freedAt <= LAST_TURN - 4);
  const part = <T>(list: T[], f: (x: T) => boolean): number => list.filter(f).length / Math.max(1, list.length);
  return {
    sure: part(fights, ([c]) => c >= 0.97), lost: mean((p) => p.lost), empty: mean((p) => p.empty), poorer: part(all, (p) => p.poorer > 0),
    inside: [0, 1].map((i) => all.reduce((n, p) => n + p.inside[i], 0) / Math.max(1, fights.length)) as [number, number],
    after: [late.length, part(late, (p) => p.landed > 0), part(late, (p) => p.deepest >= 2)], quiet: part(wars, (p) => p.calmest > 2),
    games: all.length, wins: mean((p) => (p.won ? 1 : 0)), held: mean((p) => p.held), fights: mean((p) => p.fights), fightsWon: mean((p) => p.fightsWon),
    war: wars.length / all.length, warTurn: wars.reduce((n, p) => n + p.war!, 0) / Math.max(1, wars.length),
    orders: mean((p) => p.orders / 13), coin: mean((p) => p.coin), built: mean((p) => p.built),
    posts: mean((p) => p.mostPosts), garrison: mean((p) => p.mostGarrison), freed: mean((p) => (p.freed ? 1 : 0)),
    path: Array.from({ length: 13 }, (_, i) => Math.round(mean((p) => p.path[i] ?? 0) * 10) / 10),
    lead6: share(all.filter((p) => p.path[5] >= 9)), lead9: share(all.filter((p) => p.path[8] >= 9)), behind9: share(all.filter((p) => p.path[8] < 9)),
  };
}
export const run = (name: BotName, level: Level, games: number, first = 1, forced?: Forced): Played[] =>
  Array.from({ length: games }, (_, i) => play(name, first + i, level, forced));

/** share won in each band of ten of the forecast: [fights, forecast, won] */
export function honesty(all: Played[]): [number, number, number][] {
  const bands = Array.from({ length: 10 }, () => [0, 0, 0] as [number, number, number]);
  for (const p of all) for (const [chance, won] of p.forecasts) { const b = bands[Math.min(9, Math.floor(chance * 10))]; b[0]++; b[1] += chance; b[2] += won ? 1 : 0; }
  return bands.map(([n, c, w]) => [n, c / Math.max(1, n), w / Math.max(1, n)]);
}

/** what every answer is worth to every player when it is forced: wins in 100 by card, answer and player */
export function forced(part: number, parts: number, games: number): Map<string, Map<string, Map<BotName, number>>> {
  const cards = new Map<string, Set<string>>(), out = new Map<string, Map<string, Map<BotName, number>>>();
  for (let t = 0; t <= LAST_TURN; t++) for (const c of cardsOf(t)) cards.set(c.id, new Set(c.answers.map((a) => a.id)));
  for (const [card, answers] of [...cards].filter((_, i) => i % parts === part)) {
    const by = new Map([...answers].map((a) => [a, new Map<BotName, number>()]));
    for (const name of ['troops', 'builder', 'talker', 'mixer', 'secret'] as const) for (const answer of answers) {
      const all = run(name, 'fair', games, 1, { card, answer }).filter((p) => p.answers[card] === answer);
      // a card this player hardly ever meets says nothing
      if (all.length >= games / 3) by.get(answer)!.set(name, tally(all).wins * 100);
    }
    out.set(card, by);
  }
  return out;
}

/** no answer may beat every other one by more than fifteen points for all players at once */
export function fairAnswers(part: number, parts: number, games = 100): void {
  for (const [card, by] of forced(part, parts, games)) {
    console.log(card, [...by].map(([a, wins]) => `${a}: ${[...wins].map(([n, w]) => `${n} ${Math.round(w)}`).join(', ')}`).join(' | '));
    for (const [answer, wins] of by) {
      if (wins.size < 3) continue;
      const lead = Math.min(...[...wins].map(([n, w]) => w - Math.max(0, ...[...by].filter(([a]) => a !== answer).map(([, o]) => o.get(n) ?? 0))));
      if (lead > 15) throw new Error(`${card}: ${answer} is better by ${Math.round(lead)} for every player`);
    }
  }
}
