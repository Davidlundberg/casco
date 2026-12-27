/** End the month: everything moves at once, fights, then support, then the Crown thinks again. */
import type { Beat, Force, Game, LeaderId, PlaceId } from '../types';
import { BASE, COMMITTEE_MAX, LAST_TURN, LEADERS, LUCK, MONTHS, PLACES, SURE_CHANCE, TOWN_IDS } from './data';
import { cardFor } from './cards';
import { change, choose, confirmed, fixed } from './crown';
import { crownRetreat, foeOf, ourRetreat, slips, sums, winnerShare, type Foe, type Sums } from './fight';
import { endingOf, goalOf, listed } from './goal';
import { alarmAlone, clamp, companies, companiesAt, crownAt, fmt, force, hid, nameOf, rand, removeForce, sync, type Plan } from './lib';
import { carryOut } from './orders';

/** a fight this near to even is told as a close one */
const CLOSE = 0.15;

/** stands in for luck when the month is only being foreseen */
export interface Oracle {
  /** a fight is about to be fought: who is to win it? */
  fight(g: Game, foe: Foe, s: Sums, attack: boolean, place: PlaceId): boolean;
  /** Crown men reach a town where no one stands against them */
  pass(g: Game, foe: Foe, s: Sums, place: PlaceId): void;
  /** 0..1, stands in for every roll of the losses */
  roll: number;
}

interface Month {
  beats: Beat[]; wins: PlaceId[]; ruined: PlaceId[]; taken: number; fought: Set<string>; oracle?: Oracle;
  /** what the story says of a march or a landing that no fight or raid tells of */
  tale: Map<Beat, string>;
}

const month = (oracle?: Oracle): Month => ({ beats: [], wins: [], ruined: [], taken: 0, fought: new Set(), oracle, tale: new Map() });

function setMonth(g: Game): void {
  g.month = MONTHS[g.turn]!;
  g.year = g.turn < 4 ? 1774 : 1775;
  g.turnsLeft = LAST_TURN + 1 - g.turn;
}

function breakCompany(g: Game, c: Force, m: Month): void {
  const to = ourRetreat(g, c.at);
  if (!to) {
    removeForce(g, c.id);
    m.beats.push({ kind: 'word', place: c.at, text: `${c.name} is broken and goes home.`, gone: c.id });
  } else {
    m.beats.push({ kind: 'move', piece: c.id, from: c.at, to, men: c.men, text: `${c.name} falls back to ${nameOf(to)}.` });
    c.at = to;
  }
}

/** the news of a fight: who met whom, what each side was worth, why it went so, and what it cost */
function reckoning(s: Sums, foe: Foe, won: boolean, ours: number, theirs: number): string {
  const men = s.ourMen + s.militia;
  const met = !s.companies.length ? `${fmt(s.militia)} minute men`
    : `${fmt(men)} of our men${s.militia ? `, ${fmt(s.militia)} of them minute men,` : ''}`;
  const out = [
    `${met} met ${fmt(foe.men)} regulars.`,
    `Ours were worth ${fmt(s.ours / BASE)} in the fight, theirs ${fmt(s.theirs / BASE)}.`,
  ];
  if (Math.abs(s.r - 1) <= CLOSE) out.push(`It was close, and it went ${won ? 'our way' : 'against us'}.`);
  if (!won) {
    const had = [
      s.companies.some((c) => c.tired) ? 'tired men' : '',
      s.companies.some((c) => c.training <= 1) ? 'little drill' : '',
      s.unsupplied.length ? 'no road to powder' : '',
    ].filter(Boolean);
    if (had.length) out.push(`We had ${listed(had)}.`);
    if (foe.dug) out.push('The regulars were dug in.');
    if (men > foe.men) out.push('Each regular is worth two untrained men.');
  }
  out.push(s.companies.length ? `We lost ${fmt(ours)}, they lost ${fmt(theirs)}.` : `They lost ${fmt(theirs)}.`);
  return out.join(' ');
}

/** fight it out; true when we won */
function fight(g: Game, f: Force, attack: boolean, m: Month): boolean {
  const h = hid(g);
  const place = f.at;
  const foe = foeOf(g, f);
  const s = sums(g, place, foe, attack);
  const roll = (): number => m.oracle?.roll ?? rand(g);
  const luck = 1 - LUCK + roll() * 2 * LUCK;
  const won = m.oracle ? m.oracle.fight(g, foe, s, attack, place) : s.r >= 2 || (s.r > 0.5 && s.r * luck > 1);
  m.fought.add(f.id);
  let ourShare: number;
  let theirs: number;
  if (won) {
    ourShare = winnerShare(Math.max(1, s.r * luck));
    theirs = Math.round((0.25 + roll() * 0.1) * f.men);
  } else {
    ourShare = 0.25 + roll() * 0.1;
    theirs = Math.round(winnerShare(Math.max(1, 1 / (s.r * luck))) * f.men);
  }
  let ours = 0;
  for (const c of s.companies) {
    const n = Math.round(ourShare * c.men);
    c.men -= n;
    ours += n;
  }
  f.men -= theirs;
  const who = s.companies.length ? s.companies.map((c) => c.leader).join(' and ') : 'the minute men';
  const why = reckoning(s, foe, won, ours, theirs);
  m.beats.push({
    kind: 'fight', place, won, ourLoss: ours, theirLoss: theirs, why,
    text: won ? `At ${nameOf(place)}, ${who} beat the regulars.` : `At ${nameOf(place)}, the regulars beat ${who}.`,
  });
  if (won) {
    h.won++;
    m.wins.push(place);
    const to = crownRetreat(g, place, foe, s.r);
    if (foe.april) h.april = to === null ? 'cut' : 'won';
    const away = to !== null && to !== 'sea' && to !== 'home' && to !== 'boston' && slips(g, f, to);
    if (to === null || to === 'sea' || to === 'home' || to === 'boston' || away) {
      removeForce(g, f.id);
      if (f.id === 'column') h.column = null;
      delete h.ages[f.id];
      const text = to === null ? 'The regulars have no road back. They give up.' : to === 'sea' ? 'The regulars get away by sea.'
        : to === 'home' ? 'More regulars come out from Boston and cover their march home.' : away ? 'They slip away to Boston.' : 'The regulars fall back to Boston.';
      m.beats.push({ kind: 'word', place, text, gone: f.id });
    } else {
      m.beats.push({ kind: 'move', piece: f.id, from: place, to, men: f.men, text: `The regulars fall back to ${nameOf(to)}.` });
      for (const c of companiesAt(g, to)) breakCompany(g, c, m);
      f.at = to;
      /* a beaten post marches home with whatever else is on the road */
      const other = g.forces.find((x) => x.side === 'crown' && x.at === to && x.id !== f.id);
      if (other) {
        other.men += f.men;
        m.beats.push({ kind: 'word', place: to, text: `They join the regulars at ${nameOf(to)}.`, gone: f.id });
        removeForce(g, f.id);
        if (f.id === 'column') h.column = null;
      } else if (f.role === 'post') {
        delete h.ages[f.id];
        Object.assign(f, { id: 'column', role: 'column', name: 'The regulars' });
        h.column = { target: to, home: true, bySea: false, april: false };
        m.fought.add('column');
      } else if (h.column) h.column.home = true;
    }
  } else {
    h.lost++;
    for (const c of s.companies) breakCompany(g, c, m);
  }
  sync(g);
  return won;
}

function powderGone(g: Game, place: PlaceId, m: Month): boolean {
  const s = hid(g).stores;
  let gone = false;
  for (const k of ['concord', 'salem'] as const) {
    if (s[k] !== place) continue;
    s[k] = null;
    gone = true;
  }
  if (gone) {
    m.ruined.push(place);
    m.beats.push({ kind: 'store', place, text: `The regulars destroy the powder at ${nameOf(place)}.` });
    sync(g);
  }
  return gone;
}

/** for the story: Crown men have come to the end of this month's road, and no fight there tells of it */
function arrived(g: Game, f: Force, m: Month): void {
  const step = m.beats.filter((b) => b.kind === 'move' && b.piece === f.id).pop();
  if (!step || m.beats.some((b) => b.kind === 'fight' && b.place === f.at)) return;
  const april = f.role === 'column' && hid(g).column?.april;
  const unopposed = m.beats.some((b) => b.kind === 'fight') ? '' : ' unopposed';
  m.tale.set(step, f.role === 'post' ? `${fmt(f.men)} regulars took ${nameOf(f.at)}.`
    : april ? `The April column reached ${nameOf(f.at)}${unopposed}.` : `The regulars reached ${nameOf(f.at)}.`);
}

/** walk a Crown force along its way, stopping at the first fight */
function walk(g: Game, f: Force, route: PlaceId[], m: Month): void {
  for (const [i, to] of route.entries()) {
    const step: Beat = { kind: 'move', piece: f.id, from: f.at, to, men: f.men, text: to === 'boston' ? 'The regulars march into Boston.' : `The regulars reach ${nameOf(to)}.` };
    m.beats.push(step);
    f.at = to;
    if (to === 'boston') {
      m.tale.set(step, 'The regulars marched back to Boston.');
      removeForce(g, f.id);
      if (f.id === 'column') hid(g).column = null;
      return;
    }
    sync(g);
    const held = companiesAt(g, to).length > 0;
    /* minute men on their own let a column pass when a company of ours waits further along */
    const waiting = route.slice(i + 1).some((p) => companiesAt(g, p).length > 0);
    if (held || (!waiting && alarmAlone(g, to) && sums(g, to, foeOf(g, f), false).militia > 0)) {
      const won = fight(g, f, false, m);
      /* beaten men fall back, and burn nothing on the way */
      if (won) return;
      if (held) break;
    } else if (!waiting && !crownAt(g, to, f.id)) m.oracle?.pass(g, foeOf(g, f), sums(g, to, foeOf(g, f), false), to);
  }
  if (!force(g, f.id) || companiesAt(g, f.at).length) return;
  arrived(g, f, m);
  if (f.role === 'column') {
    const c = hid(g).column;
    powderGone(g, f.at, m);
    if (c && f.at === c.target) c.home = true;
  }
}

function crownMoves(g: Game, plan: Plan, m: Month): void {
  const h = hid(g);
  const off = (place: PlaceId): void => { m.beats.push({ kind: 'word', place, text: 'The march is put off.' }); };
  if (plan.kind === 'march') {
    const col = force(g, 'column');
    if (!col) return;
    if (m.fought.has('column')) return;
    if (h.column?.bySea && PLACES[col.at].port && plan.path[0] === 'boston') {
      removeForce(g, 'column');
      h.column = null;
      const sail: Beat = { kind: 'word', place: col.at, text: 'The regulars sail back to Boston.', gone: 'column' };
      m.beats.push(sail);
      m.tale.set(sail, 'The regulars sailed back to Boston.');
      return;
    }
    walk(g, col, plan.path, m);
    return;
  }
  if (plan.kind !== 'post' && plan.kind !== 'column') {
    if (plan.kind === 'stay') m.beats.push({ kind: 'word', place: 'boston', text: 'The garrison keeps to its barracks.' });
    return;
  }
  const target = plan.path[plan.path.length - 1]!;
  const april = plan.kind === 'column' && plan.april;
  const old = force(g, 'column');
  if (april && old) {
    removeForce(g, 'column');
    h.column = null;
    m.beats.push({ kind: 'word', place: old.at, text: `The regulars at ${nameOf(old.at)} slip back to Boston.`, gone: 'column' });
  }
  if (!april && (crownAt(g, target) || (plan.kind === 'column' && old))) return off(target);
  const post = plan.kind === 'post';
  const id = post ? `post${++h.posts}` : 'column';
  const f: Force = {
    id, side: 'crown', role: post ? 'post' : 'column', men: plan.men, at: 'boston', training: 0, tired: false, supplied: true,
    name: post ? `The ${nameOf(target)} post` : `The ${nameOf(target)} column`, leader: plan.kind === 'column' ? plan.officer : 'Gage',
  };
  g.forces.push(f);
  if (post) h.ages[id] = 0;
  else h.column = { target, home: false, bySea: plan.bySea, april };
  if (plan.bySea) m.beats.push({ kind: 'word', place: target, text: `${fmt(plan.men)} regulars sail from Boston for ${nameOf(target)}.` });
  walk(g, f, plan.path, m);
}

/** the fighting part of a month: our strikes, then the Crown's march */
function resolve(g: Game, plan: Plan, second: Plan | null, m: Month): void {
  /* our strikes come first: a force we attack is pinned where it stands */
  for (const id of g.forces.filter((f) => f.side === 'crown' && f.role !== 'garrison').map((f) => f.id)) {
    const f = force(g, id);
    if (f && companiesAt(g, f.at).length) fight(g, f, true, m);
  }
  crownMoves(g, plan, m);
  if (second) crownMoves(g, second, m);
}

/** play out the Crown's plan on a copy of the board, orders already carried out, with the luck decided */
export const foresee = (g: Game, oracle: Oracle): void => resolve(g, hid(g).plan, hid(g).second, month(oracle));

/** how a town's news is worded: by where it ends up */
function turned(from: number, to: number): string {
  if (to > from) return to >= 1 ? 'comes toward us' : 'warms to us';
  if (to >= 1) return 'cools, but is still with us';
  return to === 0 ? 'is no longer with us' : 'leans to the Crown';
}

function supportAll(g: Game, m: Month): void {
  const h = hid(g);
  const before = Object.fromEntries(TOWN_IDS.map((p) => [p, g.places[p].support])) as Record<PlaceId, number>;
  const why: Partial<Record<PlaceId, string[]>> = {};
  const add = (p: PlaceId, d: number, reason: string, lo = -3): void => {
    if (p === 'boston') return;
    const v = g.places[p].support;
    const next = clamp(v + d, Math.min(v, lo), 3);
    if (next !== v) {
      g.places[p].support = next;
      (why[p] ??= []).push(reason);
    }
  };
  for (const o of g.orders) {
    const [, piece, what] = o.key.split(':') as [string, LeaderId, string];
    const l = g.leaders[piece];
    if (!l || l.held || (what !== 'speak' && what !== 'committee')) continue;
    if (crownAt(g, l.at)) {
      m.beats.push({ kind: 'word', place: l.at, text: `The regulars are watching ${nameOf(l.at)}, so ${l.name} holds back.` });
      continue;
    }
    if (what === 'speak') add(l.at, piece === 'adams' ? 2 : 1, `${LEADERS[piece].name} spoke there`);
    if (what === 'committee' && !g.places[l.at].committee) {
      g.places[l.at].committee = true;
      h.committees++;
      m.beats.push({ kind: 'word', place: l.at, text: `A committee is founded at ${nameOf(l.at)}.` });
    }
  }
  for (const c of TOWN_IDS) {
    if (!g.places[c].committee || crownAt(g, c)) continue;
    const to = PLACES[c].roads
      .filter((p) => p !== 'boston' && !crownAt(g, p) && g.places[p].support < COMMITTEE_MAX)
      .sort((a, b) => g.places[a].support - g.places[b].support)[0];
    if (to) add(to, 1, `the committee at ${nameOf(c)}`);
  }
  for (const f of g.forces.filter((x) => x.role === 'post')) {
    const age = h.ages[f.id] ?? 0;
    add(f.at, -1, 'the regulars hold the town', -2);
    if (age % 2 === 1) for (const p of PLACES[f.at].roads) add(p, 1, `anger at the post in ${nameOf(f.at)}`);
    h.ages[f.id] = age + 1;
  }
  for (const p of TOWN_IDS) if (before[p] <= 0 && companiesAt(g, p).length && !crownAt(g, p)) add(p, 1, 'our men keep order there');
  for (const p of m.wins) add(p, 1, 'our victory there');
  for (const p of m.ruined) {
    add(p, -1, 'the powder was lost');
    for (const q of PLACES[p].roads) if (g.places[q].support >= 1) add(q, 1, `anger at the raid on ${nameOf(p)}`);
  }
  if (m.taken) for (const p of TOWN_IDS) if (g.places[p].support >= 1) add(p, 1, 'outrage at the arrest');
  for (const p of TOWN_IDS) {
    const from = before[p];
    const to = g.places[p].support;
    if (from !== to) m.beats.push({ kind: 'support', place: p, from, to, text: `${nameOf(p)} ${turned(from, to)}: ${why[p]!.join(', ')}.` });
  }
}

export function play(g: Game): void {
  if (g.phase !== 'orders') return;
  const h = hid(g);
  const m = month();
  const sure = confirmed(g) || fixed(g);
  let plan = h.plan;
  let second = h.second;
  carryOut(g, m.beats);
  if (!sure && rand(g) >= SURE_CHANCE) {
    ({ plan, second } = change(g));
    if (plan !== h.plan) m.beats.push({ kind: 'word', place: null, text: 'The general changed his mind.' });
  }
  resolve(g, plan, second, m);
  if (plan.kind === 'arrest') {
    /* one leader a warrant, in this order */
    const l = [g.leaders.adams, g.leaders.warren, g.leaders.revere].find((x) => !x.held && x.at === 'boston');
    if (l) {
      l.held = true;
      m.taken++;
      m.beats.push({ kind: 'taken', leader: l.id, text: `${l.name} is arrested in Boston.` });
    } else {
      const none: Beat = { kind: 'word', place: 'boston', text: 'The warrants find no one in Boston.' };
      m.beats.push(none);
      m.tale.set(none, none.text);
    }
  }
  supportAll(g, m);
  sync(g);
  g.orders = [];
  g.beats = m.beats;
  const told = m.beats.flatMap((b) => m.tale.get(b) ?? (b.kind === 'fight' || b.kind === 'taken' || b.kind === 'store' ? b.text : []));
  g.story.push(`${g.month} ${g.year}: ${told.join(' ') || 'A quiet month.'}`);
  g.goal = goalOf(g);
  const held = Object.values(g.leaders).filter((l) => l.held).length;
  const broken = held >= 2 ? 'leaders' : companies(g).length === 0 ? 'companies' : null;
  if (broken || g.turn >= LAST_TURN) {
    g.phase = 'end';
    g.card = null;
    g.intents = [];
    g.turnsLeft = 0;
    g.goal.danger = null;
    g.ending = endingOf(g, broken);
    return;
  }
  g.turn++;
  setMonth(g);
  choose(g);
  g.card = cardFor(g.turn, g);
  g.phase = g.card ? 'card' : 'orders';
  g.goal = goalOf(g);
}

export { setMonth };
