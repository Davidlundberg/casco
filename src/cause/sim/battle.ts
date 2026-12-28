/**
 * The battle: three wings, up to five rounds (docs/BUILD-V4.md "Fighting"). Pure but for the battle
 * handed in, which stays plain JSON because it is saved mid-fight.
 *
 * One change to the written sum: the men a side loses are divided by its own worth, so one number
 * (men x worth) says who is the stronger however it is made up. Only `edge` is then needed.
 */
import type { Battle, Preview, Rnd, Setup, Tactic } from './inner';
import type { Wing } from '../types';

const DAMAGE = 0.09;
/** we always answer a plan we have seen, so his blows weigh more: left to play out, equal sides are even */
const WEIGHT = 1.22;
const MOST = 0.17;          // of a wing's men, the most one round can take: losses alone need three rounds to break a wing
const LUCK = 0.15;          // each blow lands 0.85..1.15 of its weight
const HEART = 0.7;          // how much the day can favor one side, for the whole fight
const UNEVEN = 0.6;         // how unevenly he may spread his men, so there is a wing to reinforce
const STRONGER = 1.5;       // how much stronger a wing must be before it is left to charge a volley
const ROUNDS = 5;
const BREAK = 0.35;
const OUTNUMBERED = 3;
/** share of its fallen each side gets back: more for the side that holds the field and can pick them up */
const BACK_WON = 0.6, BACK_LOST = 0.25;
const FALL_BACK = 0.05;
const TRIALS = 200;
/** share of the trials left out at each end of a forecast's losses */
const RANGE = 0.03;
/** rows mine, columns theirs */
const TABLE: Record<Tactic, Record<Tactic, number>> = {
  volley: { volley: 1, hold: 0.6, charge: 1.2 },
  hold: { volley: 0.5, hold: 0.2, charge: 1.6 },
  charge: { volley: 1.6, hold: 0.7, charge: 1.1 },
};

type Three = [number, number, number];
type Side = 'us' | 'them';
const WINGS = [0, 1, 2] as const;
/** what is kept beyond the contract: `moved` this round, and how the day runs (ours against theirs) */
type Live = Battle & { moved: boolean; heart: number };

const other = (s: Side): Side => s === 'us' ? 'them' : 'us';
const men = (w: Wing, s: Side) => s === 'us' ? w.ours : w.theirs;
const sum = (b: Battle, f: (w: Wing) => number) => b.wings.reduce((n, w) => n + f(w), 0);
const lost = (b: Battle, s: Side) => sum(b, w => s === 'us' ? w.oursAtFirst - w.ours : w.theirsAtFirst - w.theirs);
const call = (w: Wing) => w.name.charAt(0).toLowerCase() + w.name.slice(1);

function split(total: number, shares: Three): Three {
  const a = Math.round(total * shares[0]), c = Math.round(total * shares[2]);
  return [a, total - a - c, c];
}

/** He charges when the wing is his, stands when it is not, and is never quite predictable. */
function planFor(b: Battle, w: Wing, rnd: Rnd): Tactic {
  const ratio = w.theirs / Math.max(1, w.ours * b.edge);
  let volley = 0.7, hold = 0.12, charge = 0.18;
  if (ratio > 1.2) { charge += 0.25; hold -= 0.1; }
  if (ratio < 0.8) { hold += 0.2; charge -= 0.15; }
  if (b.attacker === 'us' && w.cover > 0.15) { hold += 0.15; charge -= 0.15; }
  const r = rnd() * (volley + hold + charge);
  return r < volley ? 'volley' : r < volley + hold ? 'hold' : 'charge';
}

function start(s: Setup, preview: Preview, rnd: Rnd): Live {
  const lean: Three = [rnd(), rnd(), rnd()];
  const all = lean[0] + lean[1] + lean[2] || 1;
  const theirShare = lean.map(x => 1 / 3 + UNEVEN * (x / all - 1 / 3)) as Three;
  const ours = split(s.ours.men, [1 / 3, 1 / 3, 1 / 3]), theirs = split(s.theirs.men, theirShare);
  // one wing of three is hidden from us, unless we have eyes there
  const dark = s.eyes ? -1 : Math.floor(rnd() * 3);
  const b: Live = {
    place: s.place, title: s.title, ground: s.ground, attacker: s.attacker, stage: 'ask', round: 0, rounds: ROUNDS,
    wings: WINGS.map(i => ({
      name: s.names[i], ours: ours[i], theirs: theirs[i], oursAtFirst: ours[i], theirsAtFirst: theirs[i],
      cover: s.cover[i], plan: 'volley', seen: i !== dark, order: 'volley', broken: null, fell: [0, 0],
    })) as Battle['wings'],
    preview, edge: s.ours.worth / s.theirs.worth, told: [], over: null,
    moved: false, heart: Math.exp(HEART * (rnd() + rnd() - 1)),
  };
  for (const w of b.wings) w.plan = planFor(b, w, rnd);
  return b;
}

export function open(s: Setup, rnd: Rnd): Battle {
  return start(s, forecast(s), rnd);
}

function seeded(seed: number): Rnd {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const verdict = (chance: number) => chance >= 0.9 ? 'You will almost certainly win.' : chance >= 0.65 ? 'You should win.'
  : chance >= 0.35 ? 'It could go either way.' : chance >= 0.1 ? 'You will probably lose.' : 'You will almost certainly lose.';

const known = new Map<string, Pick<Preview, 'chance' | 'verdict' | 'ourLoss' | 'theirLoss'>>();
/** the same fight is asked for again and again while the player thinks, and its forecast never changes */
export function forecast(s: Setup): Preview {
  const cover = (s.cover[0] + s.cover[1] + s.cover[2]) / 3;
  // cover counts for its square root: losses spared are worth less than the same share more men
  const worth = (side: { men: number; worth: number }, defends: boolean) => Math.round(side.men * side.worth / (defends ? Math.sqrt(1 - cover) : 1));
  const p: Preview = {
    place: s.place, ours: s.ours.men, theirs: s.theirs.men, militia: s.militia,
    worth: [worth(s.ours, s.attacker === 'crown'), worth(s.theirs, s.attacker === 'us')],
    chance: 0, verdict: '', ourLoss: [0, 0], theirLoss: [0, 0],
    ifWon: s.ifWon, ifLost: s.ifLost, for: [...s.for], against: [...s.against],
  };
  const key = [s.ours.men, s.ours.worth, s.theirs.men, s.theirs.worth, cover, s.attacker, s.eyes].join();
  const had = known.get(key);
  if (had) return { ...p, ...had, ourLoss: [...had.ourLoss], theirLoss: [...had.theirLoss] };
  const ourLosses: number[] = [], theirLosses: number[] = [];
  let wins = 0;
  // one run of luck for all of them: many short runs from neighboring seeds come out lopsided
  const rnd = seeded(7919);
  for (let n = 0; n < TRIALS; n++) {
    const b = start(s, p, rnd);
    leaveIt(b, rnd);
    if (b.over?.won) wins++;
    ourLosses.push(lost(b, 'us'));
    theirLosses.push(lost(b, 'them'));
  }
  // wide enough that nineteen fights in twenty end inside it, in round tens
  const range = (a: number[], most: number): [number, number] => {
    a.sort((x, y) => x - y);
    return [Math.floor(a[Math.floor(TRIALS * RANGE)] / 10) * 10, Math.min(most, Math.ceil(a[Math.floor(TRIALS * (1 - RANGE))] / 10) * 10)];
  };
  const chance = Math.max(0.01, Math.min(0.99, wins / TRIALS));
  const out = { chance, verdict: verdict(chance), ourLoss: range(ourLosses, s.ours.men), theirLoss: range(theirLosses, s.theirs.men) };
  if (known.size > 4000) known.clear();
  known.set(key, out);
  return { ...p, ...out, ourLoss: [...out.ourLoss], theirLoss: [...out.theirLoss] };
}

export function setOrder(b: Battle, wing: 0 | 1 | 2, t: Tactic): void {
  if (b.stage !== 'over' && !b.wings[wing].broken) b.wings[wing].order = t;
}

/** Move men of one side between wings. Their count at first goes with them, so a wing's losses stay true. */
function move(from: Wing, to: Wing, side: Side, n: number) {
  const [now, first] = side === 'us' ? ['ours', 'oursAtFirst'] as const : ['theirs', 'theirsAtFirst'] as const;
  const had = Math.round(n * from[first] / from[now]);
  from[now] -= n; from[first] -= had;
  to[now] += n; to[first] += had;
}

export function shiftMen(b: Battle, from: 0 | 1 | 2, to: 0 | 1 | 2): string | null {
  const live = b as Live, a = b.wings[from], z = b.wings[to];
  if (b.stage === 'over') return 'The fight is over.';
  if (Math.abs(from - to) !== 1) return 'Men can only move to the next wing.';
  if (live.moved) return 'You have moved men already this round.';
  if (a.broken === 'us') return `Your men on ${call(a)} have given way.`;
  if (z.broken) return `The fight on ${call(z)} is finished.`;
  const n = Math.round(a.ours / 3);
  if (n < 1) return `There are too few men on ${call(a)}.`;
  move(a, z, 'us', n);
  live.moved = true;
  b.told = [`${n} of your men move from ${call(a)} to ${call(z)}.`];
  return null;
}

/** Who gives way on a wing after the blows, if anyone: the one that has suffered more, should both be spent. */
function givesWay(b: Battle, w: Wing): Side | null {
  const spent = (s: Side) => {
    const first = s === 'us' ? w.oursAtFirst : w.theirsAtFirst, now = men(w, s);
    const mine = s === 'us' ? now * b.edge : now, his = s === 'us' ? w.theirs : w.ours * b.edge;
    if (now <= 0) return 2;
    const share = (first - now) / first;
    return share >= BREAK || his >= OUTNUMBERED * mine ? 1 + share : 0;
  };
  const u = spent('us'), t = spent('them');
  if (!u && !t) return null;
  return u > t || (u === t && b.attacker === 'us') ? 'us' : 'them';
}

const DID: Record<Tactic, string> = { volley: 'fired volleys', hold: 'stood and held', charge: 'charged' };
/** why a wing went as it did, when one plan was clearly better than the other */
function because(w: Wing): string | null {
  const on = `On ${call(w)}`;
  if (w.order === w.plan) return w.seen ? null : `${on} they ${DID[w.plan]} too.`;
  switch (`${w.order} ${w.plan}`) {
    case 'hold charge': return `${on} they charged, and your men held. It cost them dear.`;
    case 'charge hold': return `${on} your men charged into a line that held. It cost you dear.`;
    case 'charge volley': return `${on} your charge broke into their volleys.`;
    case 'volley charge': return `${on} they charged through your volleys. To hold would have stopped them.`;
    case 'volley hold': return `${on} they held, and your volleys did less.`;
    default: return `${on} they fired volleys while your men only held.`;
  }
}
const weight = (w: Wing): number => Math.abs(Math.log(TABLE[w.order][w.plan] / TABLE[w.plan][w.order])) * (w.fell[0] + w.fell[1]);

/** Half of those who broke a wing turn on the wing beside it. */
function turnOn(b: Battle, at: 0 | 1 | 2) {
  const w = b.wings[at], winner = other(w.broken as Side);
  const open = WINGS.filter(i => Math.abs(i - at) === 1 && !b.wings[i].broken);
  const n = Math.round(men(w, winner) / 2);
  if (!open.length || n < 1) return;
  const to = b.wings[open.reduce((x, y) => men(b.wings[y], winner) < men(b.wings[x], winner) ? y : x)];
  move(w, to, winner, n);
  b.told.push(winner === 'us' ? `${n} of your men turn on ${call(to)}.` : `${n} of theirs turn on ${call(to)}.`);
}

function finish(b: Battle, won: boolean, how: string) {
  b.stage = 'over';
  let back = 0;
  for (const w of b.wings) {
    const us = Math.round((won ? BACK_WON : BACK_LOST) * (w.oursAtFirst - w.ours));
    w.ours += us; back += us;
    w.theirs += Math.round((won ? BACK_LOST : BACK_WON) * (w.theirsAtFirst - w.theirs));
  }
  const hurt = back ? ` ${back} of your wounded can fight again.` : '';
  b.over = { won, text: `${how}${hurt} We lost ${lost(b, 'us')} men and they lost ${lost(b, 'them')}.` };
}

export function playRound(b: Battle, rnd: Rnd): void {
  if (b.stage === 'over') return;
  const live = b as Live, defender: Side = b.attacker === 'us' ? 'them' : 'us';
  b.stage = 'fight';
  b.round++;
  b.told = [];
  live.moved = false;
  const blow = (n: number, mine: Tactic, theirs: Tactic, scale: number, w: Wing, to: Side) =>
    n * scale * DAMAGE * TABLE[mine][theirs] * (1 - LUCK + 2 * LUCK * rnd()) * (to === defender ? 1 - w.cover : 1);
  const broke: (0 | 1 | 2)[] = [], fought = b.wings.filter((w) => !w.broken), why = new Map<Wing, string | null>();
  for (const i of WINGS) {
    const w = b.wings[i];
    w.fell = [0, 0];
    if (w.broken) continue;
    const most = (now: number, first: number, n: number) => Math.min(now, Math.round(Math.min(n, MOST * first)));
    const us = most(w.ours, w.oursAtFirst, blow(w.theirs, w.plan, w.order, WEIGHT / (b.edge * live.heart), w, 'us'));
    const them = most(w.theirs, w.theirsAtFirst, blow(w.ours, w.order, w.plan, b.edge * live.heart, w, 'them'));
    w.ours -= us; w.theirs -= them;
    w.fell = [us, them];
    why.set(w, because(w));
    b.told.push(`On ${call(w)} we lost ${us} and they lost ${them}.`);
    w.broken = givesWay(b, w);
    if (w.broken) {
      broke.push(i);
      b.told.push(w.broken === 'us' ? `Your men give way on ${call(w)}.` : `They give way on ${call(w)}.`);
    }
  }
  // one reason a round: the wing we could not read, or the one where the plans mattered most
  const told = fought.find((w) => !w.seen && why.get(w)) ?? [...fought].filter((w) => why.get(w)).sort((x, y) => weight(y) - weight(x))[0];
  if (told) b.told.splice(fought.length, 0, why.get(told)!);
  for (const i of broke) turnOn(b, i);
  const gave = (s: Side) => b.wings.filter(w => w.broken === s).length;
  const u = gave('us'), t = gave('them');
  if (u >= 2) finish(b, false, 'Two of your wings are broken. You lose the field.');
  else if (t >= 2) finish(b, true, 'Two of their wings are broken. You hold the field.');
  else if (b.round >= b.rounds) {
    const won = t > u || (t === u && defender === 'us');
    finish(b, won, won ? defender === 'us' ? 'Night falls and you still hold the ground.' : 'Night falls and they withdraw. You hold the field.'
      : defender === 'them' ? 'Night falls and they still hold the ground.' : 'Night falls and you withdraw. The field is lost.');
  } else for (const w of b.wings) if (!w.broken) w.plan = planFor(b, w, rnd);
}

export function fallBack(b: Battle): void {
  if (b.stage === 'over') return;
  for (const w of b.wings) w.ours -= Math.round(FALL_BACK * w.ours);
  b.stage = 'over';
  b.told = [];
  b.over = { won: false, text: `You fall back and save the men. We lost ${lost(b, 'us')} and they lost ${lost(b, 'them')}.` };
}

/** Our side played with fair sense: hold against a charge, charge a volley if much the stronger, else volley, also where we cannot see. */
export function leaveIt(b: Battle, rnd: Rnd): void {
  while (b.stage !== 'over') {
    for (const i of WINGS) {
      const w = b.wings[i];
      setOrder(b, i, !w.seen ? 'volley' : w.plan === 'charge' ? 'hold' : w.plan === 'volley' && w.ours * b.edge > STRONGER * w.theirs ? 'charge' : 'volley');
    }
    playRound(b, rnd);
  }
}
