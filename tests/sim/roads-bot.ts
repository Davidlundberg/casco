/** Seven test players, and the count of how their games end. */
import { sim } from '../../src/roads/sim';
import { aprilMen, hid, path, sync } from '../../src/roads/sim/lib';
import type { Game, Option, PlaceId } from '../../src/roads/types';

export type BotName = 'army' | 'sensible' | 'random' | 'follow' | 'stand' | 'deep' | 'troops';

const open = (g: Game, piece: string): Option[] => sim.options(g, piece).filter((o) => !o.blocked);
const give = (g: Game, o: Option | undefined): boolean => !!o && sim.give(g, o.key) === null;
const ours = (g: Game): string[] => g.forces.filter((f) => f.side === 'us').map((f) => f.id);
const at = (g: Game, id: string): PlaceId => g.forces.find((f) => f.id === id)!.at;

/** a small generator of the player's own, so the game's luck is left alone */
function dice(seed: number): () => number {
  let s = seed * 2654435761 >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** where each arrow runs, if it brings men */
const ways = (g: Game): PlaceId[][] => g.intents.filter((i) => i.men > 0).map((i) => i.path.filter((p) => p !== 'boston'));
const posts = (g: Game): PlaceId[] => g.forces.filter((f) => f.role === 'post' || f.role === 'column').map((f) => f.at);

/** how good the board is once these orders are given, judged only from what the screen forecasts */
function score(g: Game, careful: boolean): number {
  let v = 0;
  for (const path of ways(g)) {
    let met = false;
    for (const p of path) {
      const pv = sim.preview(g, p, []);
      // minute men on their own only stop a column if they beat it
      const held = ours(g).some((id) => (g.orders.find((o) => o.piece === id && !o.key.startsWith('act:'))?.key.split(':')[2] ?? at(g, id)) === p);
      if (!pv || !pv.ours || (!held && pv.chance < 0.5)) continue;
      v += pv.chance * 100 + (careful && pv.after.includes('give up') ? pv.chance * 30 : 0) + (p === path[0] ? 2 : 0);
      if (careful) v += pv.chance >= 0.5 ? 0 : -15;
      met = true;
      break;
    }
    if (!met) v -= 5;
  }
  for (const p of posts(g)) {
    if (ways(g).some((w) => w.includes(p))) continue;
    if (!g.orders.some((o) => o.key.startsWith('move:') && o.key.endsWith(`:${p}`))) continue;
    const pv = sim.preview(g, p, []);
    if (pv) v += pv.chance >= 0.75 ? pv.chance * 80 : -60;
  }
  return v;
}

/** the value of a month's work when nothing is at stake */
function work(g: Game, o: Option): number {
  const c = g.forces.find((f) => f.id === o.piece)!;
  if (o.key.endsWith(':muster')) return c.men < 1200 ? 8 : 2;
  if (o.key.endsWith(':drill')) return c.training < 3 ? 7 : 0;
  if (o.key.endsWith(':dig')) return g.places[c.at].store ? 3 : 1;
  return 0;
}

/** try every pair of orders for the companies and keep the best */
function companiesMove(g: Game, careful: boolean): void {
  const ids = ours(g);
  const lists = ids.map((id) => [null, ...open(g, id).filter((o) => !o.key.startsWith('carry:'))]);
  let best: (Option | null)[] = [];
  let top = -1e9;
  const tryAll = (i: number, picked: (Option | null)[]): void => {
    if (i === ids.length) {
      let v = score(g, careful);
      picked.forEach((o) => {
        if (!o) return;
        v += o.kind === 'act' ? work(g, o) : o.far ? -3 : -1;
        if (o.kind === 'move') {
          const home = ['worcester', 'concord', 'cambridge'].indexOf(o.place);
          if (home >= 0) v += 0.5;
        }
      });
      if (v > top) { top = v; best = picked; }
      return;
    }
    for (const o of lists[i]!) {
      sim.undo(g, ids[i]!);
      if (o && !give(g, o)) continue;
      tryAll(i + 1, [...picked, o]);
    }
    sim.undo(g, ids[i]!);
  };
  tryAll(0, []);
  best.forEach((o) => o && give(g, o));
}

/** powder that cannot be held is better moved */
function carry(g: Game): void {
  const i = g.intents[0];
  if (!i || i.men === 0) return;
  const goal = i.path[i.path.length - 1]!;
  if (!g.places[goal].store) return;
  if (i.path.some((p) => (sim.preview(g, p, [])?.chance ?? 0) >= 0.5)) return;
  for (const id of ours(g)) {
    if (at(g, id) !== goal) continue;
    const o = open(g, id).filter((x) => x.key.startsWith('carry:') && !i.path.includes(x.place))[0];
    if (give(g, o)) return;
  }
}

const towardOf = (g: Game, piece: string, to: PlaceId): Option | undefined => open(g, piece).find((o) => o.kind === 'move' && o.place === to);

function leadersMove(g: Game): void {
  const taken = new Set<PlaceId>();
  const arrest = g.intents[0]?.text.startsWith('Arrest');
  for (const l of Object.values(g.leaders)) {
    if (l.held) continue;
    const acts = open(g, l.id).filter((o) => o.kind === 'act');
    const speak = acts.find((o) => o.key.endsWith(':speak'));
    const found = acts.find((o) => o.key.endsWith(':committee'));
    if (l.id === 'revere') {
      if (l.at === 'cambridge') give(g, found ?? speak);
      else give(g, towardOf(g, l.id, 'cambridge') ?? towardOf(g, l.id, 'charlestown'));
      continue;
    }
    const weak = (['charlestown', 'cambridge', 'concord', 'salem', 'worcester', 'plymouth', 'providence'] as PlaceId[])
      .filter((p) => !taken.has(p) && !g.forces.some((f) => f.side === 'crown' && f.at === p))
      .sort((a, b) => g.places[a].support - g.places[b].support);
    const here = g.places[l.at];
    if (l.at !== 'boston' && found && (l.at === 'cambridge' || l.at === 'providence' || here.support >= 2)) { give(g, found); taken.add(l.at); continue; }
    if (l.at !== 'boston' && speak && (here.support < 1 || (here.support < 3 && (g.places[weak[0]!].support >= 1)))) { give(g, speak); taken.add(l.at); continue; }
    const goal = weak.find((p) => p !== l.at && !!towardOf(g, l.id, p));
    if (goal && (g.places[goal].support < 1 || l.at === 'boston' || arrest)) { give(g, towardOf(g, l.id, goal)); taken.add(goal); continue; }
    give(g, speak ?? found ?? (goal ? towardOf(g, l.id, goal) : undefined));
  }
}

/** the plain players' month at home */
const rest = (g: Game, id: string, first: string[]): void => {
  const acts = open(g, id).filter((o) => o.kind === 'act');
  for (const what of first) if (give(g, acts.find((o) => o.key.endsWith(`:${what}`)))) return;
};

/** out of Boston at once, then speak where support is lowest */
function talk(g: Game): void {
  const taken = new Set<PlaceId>();
  for (const l of Object.values(g.leaders)) {
    if (l.held) continue;
    const speak = open(g, l.id).find((o) => o.key.endsWith(':speak'));
    const goal = open(g, l.id)
      .filter((o) => o.kind === 'move' && o.place !== 'boston' && !taken.has(o.place))
      .sort((a, b) => g.places[a.place].support - g.places[b.place].support)[0];
    const here = l.at === 'boston' ? 9 : g.places[l.at].support;
    const o = goal && g.places[goal.place].support < Math.min(here, 1) ? goal : speak ?? goal;
    give(g, o);
    taken.add(o?.place ?? l.at);
  }
}

/** both companies march onto the arrow, and muster once there */
function follow(g: Game): void {
  const way = ways(g)[0] ?? [];
  for (const id of ours(g)) {
    if (!way.includes(at(g, id)) && way.some((p) => give(g, towardOf(g, id, p)))) continue;
    rest(g, id, ['muster', 'drill', 'dig']);
  }
}

/** both companies to Concord, to dig in and wait */
function stand(g: Game): void {
  for (const id of ours(g)) {
    if (at(g, id) !== 'concord') {
      const next = path(at(g, id), 'concord')![0]!;
      if (give(g, towardOf(g, id, 'concord') ?? towardOf(g, id, next))) continue;
    }
    rest(g, id, ['dig', 'drill', 'muster']);
  }
}

/** April as it would be with the powder at `to` and both companies beside it: how good is that? */
function ifAt(g: Game, to: PlaceId): number {
  const q = structuredClone(g);
  const h = hid(q);
  h.stores.concord = to;
  h.plan = { kind: 'column', path: path('boston', to)!, bySea: false, men: aprilMen(q.level), april: true, officer: 'Gage' };
  h.second = null;
  for (const f of q.forces) if (f.side === 'us') f.at = to;
  sync(q);
  const pv = sim.preview(q, to, []);
  return pv ? pv.chance + (pv.after.includes('give up') ? pv.chance : 0) : 0;
}

/** like follow, but lets the April column come all the way when that cuts it off */
function deep(g: Game): void {
  if (g.turn === 6 && g.places.concord.store && ifAt(g, 'worcester') > ifAt(g, 'concord') + 0.05) {
    const id = ours(g).find((x) => at(g, x) === 'concord');
    if (id && give(g, open(g, id).find((o) => o.key === `carry:${id}:worcester`))) {
      for (const other of ours(g)) if (other !== id && !give(g, towardOf(g, other, 'worcester'))) rest(g, other, ['muster', 'drill']);
      return;
    }
  }
  const to = hid(g).stores.concord;
  if (g.turn === 7 && to) {
    for (const id of ours(g)) if (at(g, id) !== to) give(g, towardOf(g, id, to));
    if (sim.preview(g, to, [])?.after.includes('give up')) {
      for (const id of ours(g)) if (at(g, id) === to) rest(g, id, ['muster', 'drill']);
      return;
    }
    for (const id of ours(g)) sim.undo(g, id);
  }
  follow(g);
}

/** leaders walked out of Boston on the first turn and then left alone */
function walkOut(g: Game): void {
  if (g.turn !== 0) return;
  for (const [id, to] of [['adams', 'worcester'], ['warren', 'providence'], ['revere', 'cambridge']] as const) give(g, towardOf(g, id, to));
}

/** troops first: both companies go together where the card gives an even chance, and muster otherwise */
function troops(g: Game): void {
  for (const p of [...ways(g).flat(), ...posts(g)]) {
    const can = ours(g).filter((id) => at(g, id) === p || towardOf(g, id, p));
    if (!can.length || (sim.preview(g, p, can)?.chance ?? 0) < 0.5) continue;
    for (const id of ours(g)) if (at(g, id) === p || !give(g, towardOf(g, id, p))) rest(g, id, ['muster', 'drill', 'dig']);
    return;
  }
  for (const id of ours(g)) rest(g, id, ['muster', 'drill', 'dig']);
}

export function move(g: Game, bot: BotName, roll: () => number): void {
  if (bot === 'random') {
    for (const id of sim.idle(g)) {
      const list = open(g, id);
      give(g, list[Math.floor(roll() * list.length)]);
    }
    return;
  }
  if (bot === 'army' || bot === 'troops') {
    walkOut(g);
    if (bot === 'army') companiesMove(g, false);
    else troops(g);
    return;
  }
  if (bot === 'follow' || bot === 'stand' || bot === 'deep') {
    talk(g);
    if (bot === 'follow') follow(g);
    else if (bot === 'stand') stand(g);
    else deep(g);
    return;
  }
  leadersMove(g);
  companiesMove(g, true);
  carry(g);
}

export interface Report { n: number; great: number; won: number; drawn: number; lost: number; turns: number; thin: number }

export function playGame(seed: number, bot: BotName, level: Game['level'], see?: (g: Game) => void): Game {
  const g = sim.create(seed, level);
  const roll = dice(seed + 17);
  while (g.phase !== 'end') {
    sim.read(g);
    see?.(g);
    move(g, bot, roll);
    sim.play(g);
  }
  return g;
}

export function report(bot: BotName, level: Game['level'], n: number): Report {
  const r: Report = { n, great: 0, won: 0, drawn: 0, lost: 0, turns: 0, thin: 0 };
  for (let seed = 1; seed <= n; seed++) {
    const g = playGame(seed, bot, level, (x) => {
      r.turns++;
      const changes = sim.idle(x).flatMap((p) => open(x, p));
      if (changes.length < 3) r.thin++;
    });
    r[g.ending!.id]++;
  }
  return r;
}

export const line = (bot: BotName, level: string, r: Report): string => {
  const pct = (k: number): string => `${Math.round((k / r.n) * 100)}%`;
  return `${bot} on ${level} (${r.n}): wins ${pct(r.won + r.great)}, great ${pct(r.great)}, drawn ${pct(r.drawn)}, lost ${pct(r.lost)}`;
};
