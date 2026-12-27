/** The honest forecast of a fight: the month is played out on a copy, once for each way the luck can fall. */
import type { Force, Game, PlaceId, Preview } from '../types';
import { BASE, LUCK, PLACES } from './data';
import { chanceOf, crownRetreat, ourRetreat, slips, verdictOf, winnerShare, type Foe, type Sums } from './fight';
import { clamp, companies, distance, fmt, force, hid, nameOf } from './lib';
import { options } from './options';
import { carryOut, copy } from './orders';
import { foresee } from './turn';

interface Look { p: Game; foe: Foe; attack: boolean; s: Sums }
type Loss = [number, number];

/** the fight as it stands at the place in one way the month can go */
interface Seen {
  /** how likely it is that the month gets this far this way */
  w: number; chance: number;
  /** the lowest and highest chance with light and heavy losses on the way here */
  span: [number, number];
  ours: number; theirs: number; militia: number;
  strength: [number, number];
  win: { ourLoss: Loss; theirLoss: Loss; after: string };
  lose: { ourLoss: Loss; theirLoss: Loss; after: string };
  for: string[]; against: string[];
}

const range = (a: number, b: number): Loss => [Math.round(Math.min(a, b)), Math.round(Math.max(a, b))];

function reasons(x: Look, place: PlaceId): { for: string[]; against: string[] } {
  const s = x.s;
  const good: string[] = [];
  const bad: string[] = [];
  const men = s.ourMen + s.militia;
  if (men > x.foe.men) good.push('More men');
  else bad.push(men ? 'Fewer men' : 'No one stands there');
  if (s.militia) good.push(`${fmt(s.militia)} minute men`);
  if (!x.attack && s.companies.length && x.p.places[place].works) good.push('Earthworks');
  if (s.companies.some((c) => c.training >= 2)) good.push('Well drilled men');
  if (s.companies.some((c) => c.training === 0)) bad.push('Men not yet drilled');
  if (s.companies.some((c) => c.tired)) bad.push('Tired from a long march');
  if (s.unsupplied.length) bad.push('No open road to powder');
  if (x.foe.dug) bad.push('The regulars are dug in');
  if (men) bad.push('Each regular is worth two untrained men');
  return { for: good, against: bad };
}

function after(x: Look, place: PlaceId, winning: boolean): string {
  if (winning) {
    const q = copy(x.p);
    const to = crownRetreat(q, place, x.foe, x.s.r);
    if (to === null) return 'They have no road back: they give up.';
    if (to === 'sea') return 'They get away by sea.';
    if (to === 'home') return 'More regulars come out from Boston and cover their march home.';
    if (to === 'boston') return 'They fall back to Boston.';
    const beaten = force(q, x.foe.id);
    if (beaten && slips(q, beaten, to)) return 'They slip away to Boston.';
    const pushed = companies(q).filter((c) => c.at === to).map((c) => {
      const on = ourRetreat(q, to);
      return on ? ` ${c.name} is pushed on to ${nameOf(on)}.` : ` ${c.name} is broken.`;
    }).join('');
    return `They fall back to ${nameOf(to)}.${pushed}`;
  }
  if (!companies(x.p).some((c) => c.at === place)) return `${x.s.militia ? 'The minute men go home. ' : ''}${onward(x, place)}`;
  const to = ourRetreat(x.p, place);
  /* whoever beats a company goes no further that month; a post we strike was not going anywhere */
  const stops = !x.attack || x.foe.id === 'column' ? ' They get no further this month.' : '';
  if (!to) return `We have no road back: the company is broken.${stops}`;
  return stops ? `We fall back to ${nameOf(to)}, but they get no further this month.` : `We fall back to ${nameOf(to)}.`;
}

/** where no company of ours stands in their way: what they do when they have beaten whoever turned out */
function onward(x: Look, place: PlaceId): string {
  const { plan, second } = hid(x.p);
  const passing = [plan, second].some((q) => q && 'path' in q && q.path.includes(place) && q.path[q.path.length - 1] !== place);
  if (passing) return 'They march on.';
  if (force(x.p, x.foe.id)?.role === 'post') return 'They hold the town.';
  return x.p.places[place].store ? 'They destroy the powder there.' : 'They stop there for the month.';
}

function seen(x: Look, place: PlaceId, w: number): Seen {
  const s = x.s;
  const them = x.foe.men;
  /* rounded company by company, as the fight does it */
  const lose = (k: number): number => s.companies.reduce((n, c) => n + Math.round(k * c.men), 0);
  return {
    w, chance: chanceOf(s.r), span: [chanceOf(s.r), chanceOf(s.r)],
    /* worth in raw militia: one man with no drill counts one */
    strength: [Math.round(s.ours / BASE), Math.round(s.theirs / BASE)], ours: s.ourMen + s.militia, theirs: them, militia: s.militia,
    win: {
      ourLoss: [lose(winnerShare(Math.max(1, s.r * (1 + LUCK)))), lose(winnerShare(Math.max(1, s.r * (1 - LUCK))))],
      theirLoss: range(0.25 * them, 0.35 * them),
      after: after(x, place, true),
    },
    lose: {
      ourLoss: [lose(0.25), lose(0.35)],
      theirLoss: !s.ours ? [0, 0] : range(winnerShare(1 / (s.r * (1 - LUCK))) * them, winnerShare(Math.max(1, 1 / (s.r * (1 + LUCK)))) * them),
      after: after(x, place, false),
    },
    ...reasons(x, place),
  };
}

/** the board with our orders, plus `extra` sent to the place, played through every turn of luck */
function look(g: Game, place: PlaceId, extra: string[]): { list: Seen[]; missed: boolean; hinge: PlaceId | null } {
  const base = copy({ ...g, beats: [], story: [] });
  /* the extra pieces are given the same order the player would give, so the card and the turn agree */
  for (const id of extra) {
    const c = force(base, id);
    if (!c || c.side !== 'us') continue;
    const to = base.orders.find((o) => o.piece === id && !o.key.startsWith('act:'))?.key.split(':')[2];
    if (to === place || (!to && c.at === place)) continue;
    base.orders = base.orders.filter((o) => o.piece !== id);
    if (c.at !== place) base.orders.push({ key: `move:${id}:${place}`, piece: id, title: '' });
  }
  carryOut(base, []);
  const found = new Map<string, Seen>();
  /* the same road walked with light and heavy losses on the way, to widen the loss ranges */
  const widen = (into: Seen, x: Seen): void => {
    into.span = [Math.min(into.span[0], x.chance), Math.max(into.span[1], x.chance)];
    for (const side of ['win', 'lose'] as const) {
      for (const k of ['ourLoss', 'theirLoss'] as const) into[side][k] = range(Math.min(into[side][k][0], x[side][k][0]), Math.max(into[side][k][1], x[side][k][1]));
    }
  };
  let missed = false;
  /* the first fight elsewhere that could go either way: what comes later may hang on it */
  let hinge: PlaceId | null = null;
  const script: { won: boolean; turned: boolean }[] = [];
  for (;;) {
    let used = 0;
    for (const roll of [0.5, 0, 1]) {
      let i = 0;
      let w = 1;
      let got = false;
      /* the first fight here, once it has been met, and how it went */
      let first: { card: Seen; won: boolean } | null = null;
      const note = (p: Game, foe: Foe, s: Sums, attack: boolean): Seen => {
        got = true;
        const key = script.slice(0, i).map((x) => x.won).join();
        const now = seen({ p, foe, attack, s }, place, w);
        const old = found.get(key);
        if (old) widen(old, now);
        else found.set(key, now);
        return old ?? now;
      };
      foresee(copy(base), {
        roll,
        fight(p, foe, s, attack, at) {
          const card = at === place && !got ? note(p, foe, s, attack) : null;
          const c = chanceOf(s.r);
          let won = c >= 1;
          if (c > 0 && c < 1) {
            if (at !== place && !got) hinge ??= at;
            if (i === script.length) script.push({ won: c >= 0.5, turned: false });
            won = script[i++]!.won;
            w *= won ? c : 1 - c;
          }
          if (card) first = { card, won };
          else if (at === place && first) {
            /* a second body of regulars comes to the same place: the card says so */
            const side = first.card[first.won ? 'win' : 'lose'];
            const more = ` Then ${fmt(foe.men)} more regulars reach ${nameOf(place)}.`;
            if (!side.after.includes(more)) side.after += more;
          }
          return won;
        },
        pass(p, foe, s, at) {
          if (at === place && !got) note(p, foe, s, false);
        },
      });
      missed ||= !got;
      used = Math.max(used, i);
    }
    script.length = used;
    /* turn over the last choice not yet tried both ways */
    while (script.length && script[script.length - 1]!.turned) script.pop();
    const last = script[script.length - 1];
    if (!last) break;
    last.won = !last.won;
    last.turned = true;
  }
  const list = [...found.values()];
  /* where light and heavy losses on the way change the odds, neither is certain */
  for (const x of list) if (x.span[0] !== x.span[1]) x.chance = clamp((x.span[0] + x.span[1]) / 2, 0.01, 0.99);
  return { list, missed, hinge };
}

/** the chance over every way the month can go; it is never certain while some way has no fight at all */
function odds(list: Seen[], missed: boolean): number {
  if (!missed && list.every((x) => x.chance === list[0]!.chance)) return list[0]!.chance;
  return clamp(list.reduce((n, x) => n + x.w * x.chance, 0) / list.reduce((n, x) => n + x.w, 0), 0.01, 0.99);
}

const chanceAt = (g: Game, place: PlaceId, extra: string[]): number | null => {
  const x = look(g, place, extra);
  return x.list.length ? odds(x.list, x.missed) : null;
};

export function preview(g: Game, place: PlaceId, extra: string[]): Preview | null {
  if (place === 'boston') return null;
  const { list, missed, hinge } = look(g, place, extra);
  if (!list.length) return null;
  const chance = odds(list, missed);
  const winning = chance >= 0.5;
  /* the likeliest way that agrees with the verdict, so the numbers shown never argue with it */
  const agree = list.filter((x) => x.chance >= 0.5 === winning);
  const likely = (agree.length ? agree : list).reduce((a, b) => (b.w > a.w ? b : a));
  const side = (x: Seen) => (winning ? x.win : x.lose);
  const both = list.filter((x) => (winning ? x.chance > 0 : x.chance < 1));
  const span = (k: 'ourLoss' | 'theirLoss'): Loss => (both.length
    ? [Math.min(...both.map((x) => side(x)[k][0])), Math.max(...both.map((x) => side(x)[k][1]))]
    : side(likely)[k]);
  const same = !missed && list.every((x) => side(x).after === side(likely).after);
  return {
    place, ours: likely.ours, theirs: likely.theirs, strength: likely.strength, militia: likely.militia, chance, verdict: verdictOf(chance),
    ourLoss: span('ourLoss'), theirLoss: span('theirLoss'),
    after: same || !hinge ? side(likely).after : `${side(likely).after} That hangs on the fight at ${nameOf(hinge)}.`,
    for: likely.for, against: likely.against, better: better(g, place, extra, chance),
  };
}

function better(g: Game, place: PlaceId, extra: string[], chance: number): string | null {
  if (chance >= 1) return null;
  let best: { c: Force; n: number } | null = null;
  for (const c of companies(g)) {
    if (extra.includes(c.id) || c.at === place || g.orders.some((o) => o.piece === c.id && o.key.split(':')[2] === place)) continue;
    if (distance(c.at, place) > 2 || !options(g, c.id).some((o) => o.key === `move:${c.id}:${place}` && !o.blocked)) continue;
    const n = chanceAt(g, place, [...extra, c.id]);
    if (n !== null && n >= chance + 0.1 && (!best || n > best.n)) best = { c, n };
  }
  const pct = (n: number): string => `${Math.round(n * 100)}%`;
  return best ? `Bring ${best.c.leader} from ${PLACES[best.c.at].name} too: your chance goes from ${pct(chance)} up to ${pct(best.n)}.` : null;
}
