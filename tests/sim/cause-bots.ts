/**
 * Plain players for "The Cause, 1773". Each uses only the Sim interface and what the screen shows: no
 * look at `hidden`, no search, no trying things out. `troops` plays like the owner and sets the difficulty.
 */
import { sim } from '../../src/cause/sim';
import type { Answer, BuildKind, Force, Game, PersonId, PlaceId } from '../../src/cause/types';

type Roll = () => number;
export interface Bot {
  name: string;
  /** how much the player likes what a card's words promise */
  likes: Likes;
  seats: PersonId[];
  orders(g: Game, r: Roll): void;
}
/** worth of one town stepping, one coin, one step of London's patience and a hundred men, and how much is whim */
interface Likes { town: number; coin: number; london: number; men: number; whim: number }

const TOWNS: PlaceId[] = ['boston', 'charlestown', 'cambridge', 'concord', 'salem', 'gloucester', 'newburyport', 'worcester', 'plymouth', 'providence', 'portsmouth', 'springfield'];
const NUMBERS: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5 };

export function roller(seed: number): Roll {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- cards: read the words, as a player does ----------
function townsIn(g: Game, line: string): number {
  if (/every port/i.test(line)) return 8;
  if (/every inland/i.test(line)) return 4;
  if (/against you/i.test(line)) return TOWNS.filter((p) => g.places[p].support <= -1).length;
  if (/leaning/i.test(line)) return TOWNS.filter((p) => g.places[p].support >= 1).length;
  if (/with a press/i.test(line)) return TOWNS.filter((p) => g.places[p].built.some((b) => b.kind === 'press')).length;
  const chosen = /^(\w+) towns? of your choice/i.exec(line);
  if (chosen) return NUMBERS[chosen[1].toLowerCase()] ?? 1;
  return TOWNS.filter((p) => line.includes(g.places[p].name)).length;
}
function worth(g: Game, line: string, like: Likes): number {
  const n = (re: RegExp): number => { const m = re.exec(line); return m ? (NUMBERS[m[1].toLowerCase()] ?? Number(m[1].replace(/,/g, ''))) : 0; };
  if (/patience falls/.test(line)) return -like.london * n(/falls (\w+) step/) - (/it is war/.test(line) ? like.london : 0);
  if (/patience rises/.test(line)) return like.london * n(/rises (\w+) step/);
  if (/coin each season/.test(line)) return like.coin * n(/^(\d+) coin/) * n(/for (\w+) seasons/) * 0.8;
  if (/coin/.test(line)) return like.coin * (n(/^(\d+) coin/) - n(/pay (\d+) coin/));
  if (/goes up a level, free/.test(line)) return like.town * 1.5 + like.coin * 8;
  if (/drill level/.test(line)) return like.men * 1.5;
  if (/works? on no town/.test(line)) return like.town * 1.5;
  if (/No regulars march|a third fewer|lands a season later|held off/.test(line)) return like.men;
  if (/ men/.test(line) && /\d/.test(line)) return like.men * n(/([\d,]+)( of their)? men/) / 100;
  if (/step/.test(line)) return like.town * townsIn(g, line) * (/two steps/.test(line) ? 1.6 : 1) * (/fall/.test(line) ? -1 : 1);
  if (/gain a powder store|get the cannon/.test(line)) return like.men * 2;
  return /leaves London/.test(line) ? -like.london : 0.5;
}
export function answerOf(g: Game, bot: Bot, r: Roll): Answer {
  const open = g.card!.answers.filter((a) => !a.blocked);
  const score = (a: Answer): number => [...a.gains, ...a.costs].reduce((n, l) => n + worth(g, l, bot.likes), 0) + r() * bot.likes.whim;
  return open.map((a) => ({ a, v: score(a) })).sort((x, y) => y.v - x.v)[0].a;
}

// ---------- what every player can see ----------
const ours = (g: Game): Force[] => g.forces.filter((f) => f.side === 'us');
const oursAt = (g: Game, p: PlaceId): Force[] => ours(g).filter((f) => f.at === p);
const crownIn = (g: Game, p: PlaceId): boolean => g.forces.some((f) => f.side === 'crown' && f.at === p);
const ordered = (g: Game, piece: string): boolean => g.orders.some((o) => o.piece === piece && !o.again);
const aimed = (g: Game, p: PlaceId): boolean => g.orders.some((o) => o.place === p && o.act === 'march');
const people = (g: Game): PersonId[] => sim.pieces(g).filter((id) => id in g.people) as PersonId[];
const near = (g: Game, id: string): PlaceId[] => {
  const act = sim.acts(g, id).find((a) => a.act === 'march');
  return (act?.places ?? []) as PlaceId[];
};
const can = (g: Game, piece: string, act: string, place: string): boolean => sim.options(g, piece).some((o) => o.act === act && o.place === place && !o.blocked);
const give = (g: Game, piece: string, act: string, place: string): boolean => sim.give(g, `${piece}:${act}:${place}`) === null;
const put = (g: Game, place: PlaceId, kinds: BuildKind[], top = 3): boolean => {
  for (const kind of kinds) {
    if ((g.places[place].built.find((b) => b.kind === kind)?.level ?? 0) >= top || !g.places[place].can.includes(kind)) continue;
    if (sim.build(g, place, kind) === null) return true;
  }
  return false;
};
const held = (g: Game): PlaceId[] => TOWNS.filter((p) => g.places[p].held);
const shuffled = <T>(a: T[], r: Roll): T[] => a.map((x) => ({ x, v: r() })).sort((p, q) => p.v - q.v).map((p) => p.x);
/** towns that are not ours by their own will, nearest to it first */
const wavering = (g: Game, r: Roll): PlaceId[] => shuffled(TOWNS, r).filter((p) => g.places[p].support < 2 && !(p !== 'boston' && crownIn(g, p)))
  .sort((a, b) => g.places[b].support - g.places[a].support);
const inDanger = (g: Game): PlaceId[] => g.intents.filter((i) => i.kind === 'march').map((i) => i.path[i.path.length - 1]);
const pressedTowns = (g: Game): PlaceId[] => g.intents.filter((i) => i.kind === 'pressure').map((i) => i.path[0]);

/** John Adams steadies a town in danger, the others speak where one more word makes it ours */
function speakers(g: Game, r: Roll, who: PersonId[]): void {
  const said = new Map<PlaceId, number>();
  for (const id of who) {
    if (ordered(g, id)) continue;
    const act = id === 'jadams' ? 'steady' : 'speak';
    const danger = act === 'steady' ? shuffled(pressedTowns(g), r).filter((p) => g.places[p].support === 2 && !oursAt(g, p).length) : [];
    for (const p of [...danger, ...wavering(g, r)]) {
      if (g.places[p].support + (said.get(p) ?? 0) >= 2 && !danger.includes(p)) continue;
      if (give(g, id, act, p)) { said.set(p, (said.get(p) ?? 0) + 1); break; }
    }
  }
}

/** companies stand in towns that would not be ours without them, and move on once the town is won */
function stand(g: Game, r: Roll, bold: boolean): void {
  for (const c of shuffled(ours(g), r)) {
    if (ordered(g, c.id)) continue;
    if (g.places[c.at].support < 2 && !crownIn(g, c.at)) { give(g, c.id, 'stay', c.at); continue; }
    const open = near(g, c.id);
    if (bold) {
      const foe = open.find((p) => crownIn(g, p) && (sim.preview(g, p, [c.id])?.chance ?? 0) >= 0.6);
      if (foe && give(g, c.id, 'march', foe)) continue;
    }
    const goal = shuffled(open, r).filter((p) => !crownIn(g, p) && !g.places[p].held && !aimed(g, p) && !g.places[p].fort)
      .sort((a, b) => g.places[b].support - g.places[a].support)[0];
    if (goal) give(g, c.id, 'march', goal);
    else give(g, c.id, 'stay', c.at);
  }
}
const muster = (g: Game, r: Roll): void => { for (const p of shuffled(held(g), r)) if (give(g, 'muster', 'raise', p)) return; };

function table(g: Game, want: PersonId[]): void {
  const sits = (): PersonId[] => (Object.values(g.people)).filter((p) => p.seated && !p.fallen).map((p) => p.id);
  for (const id of want) {
    const p = g.people[id];
    if (!p.known || p.seated || p.fallen) continue;
    const out = sits().length < 5 ? null : sits().reverse().sort((a, b) => (want.indexOf(b) < 0 ? 99 : want.indexOf(b)) - (want.indexOf(a) < 0 ? 99 : want.indexOf(a)))[0];
    if (out && want.includes(out) && want.indexOf(out) < want.indexOf(id)) return;
    sim.seat(g, id, out);
  }
}
/** a meeting house where the governor's friends are at work */
const guard = (g: Game, r: Roll): void => { for (const p of shuffled(pressedTowns(g), r)) if (g.places[p].support >= 2 && put(g, p, ['meeting'], 2)) return; };
const calm = (g: Game, below: number): void => { if (g.patience < below && !g.war && people(g).includes('franklin')) give(g, 'franklin', 'calm', 'london'); };
const spread = (g: Game, r: Roll, plan: BuildKind[], top = 3): void => {
  for (let i = 0; i < 2; i++) if (!plan.some((k) => shuffled(held(g), r).some((p) => put(g, p, [k], top)))) return;
};

// ---------- the players ----------
/** The owner: raises men, gathers them, takes towns, fights when it looks good, and never reads a hint. */
const troops: Bot = {
  name: 'troops', likes: { town: 1, coin: 0.05, london: -0.8, men: 1.5, whim: 3 }, seats: ['warren', 'washington', 'knox', 'revere', 'adams'],
  orders(g, r) {
    muster(g, r);
    for (const c of shuffled(ours(g), r)) {
      const open = near(g, c.id);
      const foes = open.filter((p) => crownIn(g, p));
      // he looks at the forecast of a fight he could have, alone or with whoever is beside him
      const pair = oursAt(g, c.at).map((x) => x.id);
      const foe = foes.find((p) => (sim.preview(g, p, [c.id])?.chance ?? 0) >= 0.6);
      if (foe) { give(g, c.id, 'march', foe); continue; }
      const both = pair.length > 1 ? foes.find((p) => (sim.preview(g, p, pair)?.chance ?? 0) >= 0.6) : undefined;
      if (both) { for (const id of pair) give(g, id, 'march', both); continue; }
      const threat = inDanger(g).find((p) => p !== c.at && open.includes(p) && g.places[p].held && !oursAt(g, p).length && !aimed(g, p) && (sim.preview(g, p, [c.id])?.chance ?? 0) >= 0.6);
      if (threat && r() < 0.6) { give(g, c.id, 'march', threat); continue; }
      if (c.men < 500 && g.places[c.at].held) { give(g, c.id, 'stay', c.at); continue; }
      if (g.places[c.at].support < 2 && oursAt(g, c.at).length === 1) { give(g, c.id, g.places[c.at].works ? 'stay' : r() < 0.2 ? 'dig' : 'stay', c.at); continue; }
      const goal = shuffled(open, r).find((p) => !crownIn(g, p) && !g.places[p].held && !aimed(g, p) && !g.places[p].fort);
      if (goal) give(g, c.id, 'march', goal);
      else if (g.places.ticonderoga.store === 'crown' && open.includes('springfield') && r() < 0.5) give(g, c.id, 'march', 'springfield');
      else give(g, c.id, 'stay', c.at);
    }
    for (const c of ours(g)) if (g.places[c.at].store === 'crown' && !c.at.startsWith('ticon')) give(g, c.id, 'seize', c.at);
    // people: he forgets them two times in five, and otherwise says the simple thing
    for (const id of people(g)) {
      if (ordered(g, id) || r() < 0.4) continue;
      if (id === 'warren' && ours(g).length) { give(g, id, 'raise', shuffled(ours(g), r)[0].at); continue; }
      if (id === 'knox' && ours(g).some((c) => !c.guns && give(g, id, 'guns', c.at))) continue;
      if (id === 'washington') { const at = g.orders.find((o) => o.act === 'march')?.place ?? ours(g)[0]?.at; if (at) give(g, id, 'command', at); continue; }
      const town = wavering(g, r)[0];
      if (town) give(g, id, 'speak', town);
    }
    for (let i = 0; i < 2; i++) {
      const camps = shuffled(ours(g).map((c) => c.at).filter((p) => g.places[p].held), r);
      const war = (): boolean => camps.some((p) => put(g, p, ['drill', 'armory', 'battery'], 2));
      const trade = (): boolean => shuffled(held(g), r).some((p) => put(g, p, ['market'], 2));
      if (!(r() < 0.5 ? war() || trade() : trade() || war())) break;
    }
  },
};

/** Trade first, then presses and meeting houses. Never does anything London would mind. */
const builder: Bot = {
  name: 'builder', likes: { town: 1, coin: 0.12, london: 3, men: 0.2, whim: 2 }, seats: ['franklin', 'hancock', 'jadams', 'adams', 'revere'],
  orders(g, r) {
    calm(g, 4);
    if (people(g).includes('hancock')) for (const p of shuffled(held(g), r)) if (give(g, 'hancock', 'route', p)) break;
    const free = people(g).filter((id) => !ordered(g, id));
    if (free.length && r() < 0.3) for (const n of ['stockbridge', 'oneida'] as const) if (!g.nations[n].trade && give(g, free[0], 'envoy', n)) break;
    speakers(g, r, people(g).filter((id) => r() < 0.75 && (id !== 'franklin' || g.people.franklin.at !== 'london')));
    stand(g, r, false);
    if (g.war || (g.patience === 4 && r() < 0.3)) muster(g, r);
    const early = g.turn < 4;
    if (!early) guard(g, r);
    spread(g, r, early ? ['fishery', 'market', 'fur', 'wharf', 'press'] : ['press', 'meeting', 'wharf', 'market', 'fishery', 'fur', 'shipyard', 'committee'], early ? 1 : 3);
  },
};

/** People first: words in the towns, London kept calm, and trade with the nations. */
const talker: Bot = {
  name: 'talker', likes: { town: 1, coin: 0.05, london: 3, men: 0.1, whim: 2 }, seats: ['franklin', 'adams', 'jadams', 'hancock', 'revere'],
  orders(g, r) {
    calm(g, 4);
    if (g.patience === 4 || g.war) { const t = wavering(g, r).find((p) => g.places[p].support === 0); if (t && r() < 0.35) give(g, 'adams', 'rouse', t); }
    speakers(g, r, people(g).filter((id) => id !== 'franklin' || g.people.franklin.at !== 'london'));
    for (const id of people(g)) if (!ordered(g, id)) for (const n of ['stockbridge', 'oneida'] as const) if (give(g, id, 'envoy', n)) break;
    stand(g, r, false);
    if (g.war) muster(g, r);
    guard(g, r);
    spread(g, r, ['press', 'meeting', 'market', 'committee', 'wharf'], 2);
  },
};

/** A little of everything. */
const mixer: Bot = {
  name: 'mixer', likes: { town: 1, coin: 0.08, london: 1.2, men: 0.6, whim: 3 }, seats: ['adams', 'warren', 'jadams', 'franklin', 'revere'],
  orders(g, r) {
    calm(g, 3);
    stand(g, r, true);
    if (g.war || g.patience > 2) muster(g, r);
    if (people(g).includes('warren') && r() < 0.5 && ours(g).length) give(g, 'warren', 'raise', shuffled(ours(g), r)[0].at);
    speakers(g, r, people(g).filter((id) => r() < 0.8 && (id !== 'franklin' || g.people.franklin.at !== 'london')));
    if (r() < 0.5) guard(g, r);
    spread(g, r, shuffled<BuildKind>(['market', 'press', 'drill', 'meeting', 'wharf', 'armory', 'fishery'], r), 2);
  },
};

/** Revere and his friends: powder carried off, ships burned, guns spiked, quiet work in doubtful towns. */
const secret: Bot = {
  name: 'secret', likes: { town: 1, coin: 0.05, london: 0.2, men: 0.5, whim: 3 }, seats: ['revere', 'adams', 'jadams', 'hancock', 'knox'],
  orders(g, r) {
    const doing = (act: string): boolean => g.orders.some((o) => o.act === act && !o.again);
    for (const id of people(g)) {
      const wants: [string, string][] = [];
      if (id === 'revere') {
        wants.push(['steal', 'portsmouth'], ['steal', 'ticonderoga']);
        if (inDanger(g).length) wants.push(['watch', 'boston']);
        if (g.war && r() < 0.4) wants.push(['burn', 'salem']);
        if (r() < 0.5) wants.push(['spike', 'boston']);
      }
      for (const p of inDanger(g)) if (g.places[p].store === 'us') wants.push(['hide', p]);
      for (const p of wavering(g, r)) if (g.places[p].support <= 0) wants.push(['sway', p]);
      for (const [act, place] of wants) if (!(doing(act) && act !== 'sway') && !g.orders.some((o) => o.place === place && !o.again) && can(g, id, act, place) && give(g, id, act, place)) break;
    }
    speakers(g, r, people(g).filter((id) => id !== 'franklin' || g.people.franklin.at !== 'london'));
    stand(g, r, true);
    if (r() < 0.6) muster(g, r);
    if (r() < 0.4) guard(g, r);
    spread(g, r, ['press', 'cellars', 'market', 'committee', 'wharf'], 2);
  },
};

/** Builds presses and nothing else. */
const press: Bot = {
  name: 'press', likes: { town: 1, coin: 0.1, london: 1, men: 0, whim: 6 }, seats: [],
  orders(g, r) { spread(g, r, ['press']); },
};

/** Does exactly what the hint says until it says to end the season, then something plain with whoever is left. */
const hinter: Bot = {
  name: 'hinter', likes: { town: 1, coin: 0.08, london: 1, men: 0.5, whim: 4 }, seats: [],
  orders(g, r) {
    let last = '';
    for (let i = 0; i < 16; i++) {
      const h = g.goal.hint;
      if (!h || h.text === last) break;
      last = h.text;
      if (!follow(g)) break;
    }
    speakers(g, r, people(g).filter((id) => !g.orders.some((o) => o.piece === id)));
  },
};
/** find what the hint names on the screen: a seat, a building, or an order of a piece at a place */
export function follow(g: Game): boolean {
  const h = g.goal.hint!, text = h.text.toLowerCase(), place = h.places[0];
  if (/seat|table/.test(text)) {
    const who = Object.values(g.people).find((p) => p.known && !p.seated && h.text.includes(p.name));
    const out = Object.values(g.people).find((p) => p.seated && !p.fallen && h.text.includes(p.name));
    return !!who && sim.seat(g, who.id, out?.id ?? null) === null;
  }
  if (/^(build|enlarge)/.test(text)) {
    const b = sim.town(g, place).build.find((x) => !x.blocked && text.includes(` ${x.title.toLowerCase().split(',')[0]} in `));
    return !!b && sim.build(g, place, b.kind) === null;
  }
  if (!h.piece) return false;
  if (h.piece === 'muster') return give(g, 'muster', 'raise', place);
  const rows = sim.options(g, h.piece).filter((o) => !o.blocked && (!place || o.place === place));
  const said = rows.filter((o) => text.includes(o.act) || text.includes(o.title.toLowerCase()));
  const pick = (said.length ? said : rows)[0];
  return !!pick && sim.give(g, pick.key) === null;
}

/** Answers the cards and ends the season. */
const idle: Bot = { name: 'idle', likes: { town: 1, coin: 0.05, london: 0.5, men: 0, whim: 6 }, seats: [], orders() { /* nothing at all */ } };

/** Taps anything. */
const random: Bot = {
  name: 'random', likes: { town: 0, coin: 0, london: 0, men: 0, whim: 1 }, seats: [],
  orders(g, r) {
    for (const piece of sim.pieces(g)) {
      const open = sim.options(g, piece).filter((o) => !o.blocked);
      if (open.length && r() < 0.8) sim.give(g, open[Math.floor(r() * open.length)].key);
    }
    for (let i = 0; i < 3; i++) {
      const p = TOWNS[Math.floor(r() * TOWNS.length)], kinds = g.places[p].can;
      sim.build(g, p, kinds[Math.floor(r() * kinds.length)]);
    }
  },
};

/** The two strangers who read everything: men first, two companies together, Boston when it reads well, words for the wavering towns. */
const careful: Bot = {
  name: 'careful', likes: { town: 1.2, coin: 0.07, london: 1, men: 0.8, whim: 2 }, seats: ['adams', 'jadams', 'warren', 'washington', 'revere', 'franklin'],
  orders(g, r) {
    if (!g.war && g.patience < 4) calm(g, 4);
    for (const p of [...(['cambridge', 'concord', 'worcester'] as PlaceId[]), ...shuffled(held(g), r)]) if (give(g, 'muster', 'raise', p)) break;
    const busy = (c: Force): boolean => ordered(g, c.id);
    const base = g.forces.find((f) => f.role === 'garrison')?.at, big = [...ours(g)].sort((a, b) => b.men - a.men);
    // the strongest two go together, for the regulars' base and then for any other of the Crown's men
    if (g.war || g.turn >= 5) for (const p of [...(base ? [base] : []), ...TOWNS.filter((t) => t !== base && crownIn(g, t))]) {
      const able = big.filter((c) => !busy(c) && near(g, c.id).includes(p));
      const go = [able.slice(0, 1), able.slice(0, 2), able].find((l) => l.length && (sim.preview(g, p, l.map((c) => c.id))?.chance ?? 0) >= 0.75);
      if (go) for (const c of go) give(g, c.id, 'march', p);
    }
    for (const p of [...inDanger(g), ...(g.fleet && g.fleet.turns <= 1 ? [g.fleet.to] : [])]) {
      const here = oursAt(g, p).filter((c) => !busy(c));
      const help = big.find((c) => !busy(c) && c.at !== p && near(g, c.id).includes(p) && (sim.preview(g, p, [c.id])?.chance ?? 0) >= 0.6);
      if ((sim.preview(g, p, [])?.chance ?? 0) >= 0.5) for (const c of here) give(g, c.id, 'stay', p);
      else if (help && g.places[p].held) { give(g, help.id, 'march', p); for (const c of here) give(g, c.id, 'stay', p); }
    }
    for (const c of big) {
      if (busy(c)) continue;
      const open = near(g, c.id), pay = g.war && g.coin >= 24 && c.men < 1200;
      if (g.places[c.at].support < 2) { if (!(pay && give(g, c.id, 'enlist', c.at))) give(g, c.id, 'stay', c.at); continue; }
      const goal = shuffled(open, r).filter((p) => !crownIn(g, p) && !g.places[p].held && !aimed(g, p) && !g.places[p].fort).sort((a, b) => g.places[b].support - g.places[a].support)[0];
      if (goal) give(g, c.id, 'march', goal);
      else if (!(pay && give(g, c.id, 'enlist', c.at))) give(g, c.id, 'stay', c.at);
    }
    if (people(g).includes('warren') && ours(g).length) give(g, 'warren', 'raise', big.find((c) => c.men < 1300)?.at ?? big[0].at);
    const lead = g.orders.find((o) => o.act === 'march' && crownIn(g, o.place as PlaceId))?.place ?? inDanger(g).find((p) => oursAt(g, p).length);
    if (lead && people(g).includes('washington')) give(g, 'washington', 'command', lead);
    speakers(g, r, people(g).filter((id) => r() < 0.85 && (id !== 'franklin' || g.people.franklin.at !== 'london')));
    guard(g, r);
    spread(g, r, g.turn < 4 ? ['market', 'press', 'wharf'] : ['press', 'drill', 'market', 'meeting', 'armory'], 2);
  },
};

/** In a hurry: two orders, the boldest answer, one building, and on. Never reads a warning. */
const careless: Bot = {
  name: 'careless', likes: { town: 1.5, coin: 0.04, london: -0.5, men: 1, whim: 2 }, seats: ['warren', 'adams', 'washington'],
  orders(g, r) {
    let left = 2;
    const did = (ok: boolean): boolean => { if (ok) left--; return ok; };
    for (const c of shuffled(ours(g), r)) {
      if (left < 2) break;
      const open = near(g, c.id), foe = open.find((p) => crownIn(g, p) && (sim.preview(g, p, [c.id])?.chance ?? 0) >= 0.5);
      const goal = foe ?? (g.places[c.at].support >= 2 ? shuffled(open, r).find((p) => !crownIn(g, p) && !g.places[p].held && !g.places[p].fort) : undefined);
      if (goal) did(give(g, c.id, 'march', goal));
    }
    if (left && r() < 0.5) for (const p of shuffled(held(g), r)) if (did(give(g, 'muster', 'raise', p))) break;
    for (const id of shuffled(people(g), r)) {
      if (!left) break;
      const town = wavering(g, r)[0];
      if (town) did(give(g, id, id === 'adams' ? 'rouse' : id === 'jadams' ? 'steady' : 'speak', town));
    }
    if (left && r() < 0.7) for (const p of shuffled(held(g), r)) if (did(give(g, 'muster', 'raise', p))) break;
    const kind = shuffled<BuildKind>(['market', 'press', 'drill', 'market', 'wharf'], r)[0];
    for (const p of shuffled(held(g), r)) if (put(g, p, [kind], 3)) break;
  },
};

export const BOTS = { careful, careless, troops, builder, talker, mixer, secret, hinter, press, random, idle };
export type BotName = keyof typeof BOTS;

/** all that one season of orders needs, with the table first */
export function giveOrders(g: Game, bot: Bot, r: Roll): void {
  table(g, bot.seats);
  bot.orders(g, r);
}
/** the towns a player taps for "towns of your choice": the ones one step from being ours, then any */
export function chosen(g: Game, r: Roll): PlaceId {
  const open = g.pick!.places.filter((p) => !g.pick!.chosen.includes(p));
  return shuffled(open, r).sort((a, b) => Math.abs(g.places[a].support - 1) - Math.abs(g.places[b].support - 1))[0];
}
