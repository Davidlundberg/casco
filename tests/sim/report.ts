/** How a game feels, measured: when things happen, how much is done, and how often something changes. */
import { TOWN_IDS } from '../../src/war/sim/data';
import type { War } from '../../src/war/types';
import { playBot, type BotName, type Level } from './war-bot';

export const median = (list: number[]): number => {
  const s = [...list].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2) : NaN;
};

export interface Report {
  bot: BotName; level: Level; n: number; wins: number; ends: Record<string, number>; turns: number;
  landing: number; warTurn: number; noWar: number; coin: [number, number, number];
  buildings: number; big: number; middle: number; peaceOrders: number; midOrders: number; orders: number;
  /** share of peace turns in which the map visibly changes */
  moving: number;
  /** share of turns that open with a news card */
  news: number;
  winTurn: Record<string, number>;
  /** orders to armies in a whole game, and the share of games with a battle */
  armyOrders: number; fought: number;
  /** share of peace turns with three open choices */
  open: number; longest: number;
}

interface Shot { built: number; sizes: string; lean: number[]; where: string }

const shot = (w: War): Shot => ({
  built: TOWN_IDS.reduce((n, id) => n + w.towns[id].built.reduce((m, b) => m + b.level, 0) + (w.towns[id].route ? 1 : 0), 0),
  sizes: TOWN_IDS.map((id) => w.towns[id].size).join(''),
  lean: TOWN_IDS.map((id) => w.towns[id].lean),
  where: w.armies.map((a) => `${a.id}@${a.at}`).join(),
});

const changed = (a: Shot, b: Shot): boolean => a.built !== b.built || a.sizes !== b.sizes || a.where !== b.where || a.lean.some((v, i) => Math.abs(v - b.lean[i]!) >= 5);

export function report(bot: BotName, level: Level, n: number, open?: (w: War) => boolean): Report {
  const landing: number[] = [], war: number[] = [], coin: number[][] = [[], [], []], buildings: number[] = [], big: number[] = [], middle: number[] = [];
  const peace: number[] = [], mid: number[] = [], all: number[] = [], winTurns: Record<string, number[]> = {};
  const ends: Record<string, number> = { arms: 0, purse: 0, union: 0, 'goes-on': 0, broken: 0 };
  const armies: number[] = [];
  let fought = 0, wins = 0, turns = 0, noWar = 0, peaceTurns = 0, moving = 0, newsTurns = 0, opened = 0, openOk = 0, longest = 0;
  for (let seed = 1; seed <= n; seed++) {
    let last: Shot | null = null, landed = 0, began = 0, turn = 0;
    const withNews = new Set<number>();
    let toArmies = 0, fight = false;
    const g = playBot(seed, bot, level, (w) => {
      turn++;
      const now = shot(w);
      if (last && !w.war) { peaceTurns++; if (changed(last, now)) moving++; }
      last = now;
      if (!landed && w.armies.some((a) => a.id === 'garrison')) landed = turn;
      if (!began && w.war) began = turn;
      if (turn === 10) coin[0]!.push(w.stores.coin);
      if (turn === 20) coin[1]!.push(w.stores.coin);
      if (turn === 30) coin[2]!.push(w.stores.coin);
      if (!w.war && open) { opened++; if (open(w)) openOk++; }
    }, {
      step: (w) => { if (w.phase === 'news') withNews.add(w.when.n); if (w.phase === 'battle') fight = true; },
      given: (w) => {
        const given = w.orders.filter((o) => !(w.hidden as { kept: string[] }).kept.includes(o.key));
        all.push(w.orders.length);
        toArmies += w.orders.filter((o) => /^(march|raise|drill|dig|attack|guard|escort)\|/.test(o.key)).length;
        if (!w.war) peace.push(given.length);
        if (turn >= 12 && turn <= 30) mid.push(given.length);
      },
    });
    const w = g.war, e = w.ending!;
    if (e.won) { wins++; (winTurns[e.id] ??= []).push(g.turns); }
    ends[e.id] = (ends[e.id] ?? 0) + 1;
    armies.push(toArmies);
    if (fight) fought++;
    turns += g.turns;
    longest = Math.max(longest, g.turns);
    newsTurns += [...withNews].length;
    if (landed) landing.push(landed);
    if (began) war.push(began); else noWar++;
    buildings.push(TOWN_IDS.reduce((m, id) => m + w.towns[id].built.length, 0));
    big.push(TOWN_IDS.filter((id) => w.towns[id].size === 4).length);
    middle.push(TOWN_IDS.filter((id) => w.towns[id].size === 3).length);
  }
  return {
    bot, level, n, wins: wins / n, ends, turns: turns / n, landing: median(landing), warTurn: median(war), noWar: noWar / n,
    coin: [median(coin[0]!), median(coin[1]!), median(coin[2]!)], buildings: median(buildings), big: median(big), middle: median(middle),
    peaceOrders: median(peace), midOrders: median(mid), orders: median(all), moving: moving / peaceTurns, news: newsTurns / turns,
    winTurn: Object.fromEntries(Object.entries(winTurns).map(([k, v]) => [k, median(v)])),
    open: opened ? openOk / opened : 1, longest, armyOrders: median(armies), fought: fought / n,
  };
}

const pc = (v: number): string => `${(v * 100).toFixed(0)}%`;
export const winLine = (r: Report): string => `${r.level.padEnd(5)} ${r.bot.padEnd(7)} wins ${pc(r.wins).padStart(4)}  arms ${r.ends.arms} purse ${r.ends.purse} union ${r.ends.union} goes-on ${r.ends['goes-on']} broken ${r.ends.broken}  turns ${r.turns.toFixed(0)}  median win turn ${JSON.stringify(r.winTurn)}`;
export const feelLine = (r: Report): string => `${r.level.padEnd(5)} ${r.bot.padEnd(7)} landing t${r.landing}  war t${r.warTurn} (no war ${pc(r.noWar)})  coin@10/20/30 ${r.coin.join('/')}  buildings ${r.buildings} size4 ${r.big} size3 ${r.middle}  orders/turn all ${r.orders} peace ${r.peaceOrders} mid ${r.midOrders}  map-moves ${pc(r.moving)}  army-orders ${r.armyOrders}  battle ${pc(r.fought)}  news ${pc(r.news)}`;
