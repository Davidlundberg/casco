/** The Crown chooses one plan a month, and shows it before we move. */
import type { Game, Intent, PlaceId } from '../types';
import { CROWN, LAST_TURN, MAX_POSTS, PLACES, SECOND, SECOND_FROM, SHUT_MEN, TOWN_IDS, WEIGHT } from './data';
import { aprilMen, crownAt, distance, fmt, hid, menAt, nameOf, path, rand, type Plan } from './lib';

const storePlaces = (g: Game): PlaceId[] => TOWN_IDS.filter((p) => g.places[p].store);

function columnTo(g: Game, target: PlaceId, april = false, officer = 'Gage'): Plan {
  const c = CROWN[g.level];
  const bySea = !april && PLACES[target].port && g.places[target].store;
  return { kind: 'column', path: bySea ? [target] : path('boston', target)!, bySea, men: april ? aprilMen(g.level) : bySea ? c.sea : c.column, april, officer };
}

function postPlans(g: Game): Plan[] {
  if (g.forces.filter((f) => f.role === 'post').length >= MAX_POSTS) return [];
  return TOWN_IDS
    .filter((p) => (PLACES[p].port || PLACES.boston.roads.includes(p)) && g.places[p].support <= 0 && !crownAt(g, p))
    .map((p) => ({ kind: 'post', path: PLACES[p].port ? [p] : path('boston', p)!, bySea: PLACES[p].port, men: CROWN[g.level].post }) as Plan);
}

/** every plan open to the general this month, with its weight */
export function plans(g: Game): { plan: Plan; w: number }[] {
  const out: { plan: Plan; w: number }[] = [];
  const stores = storePlaces(g).sort((a, b) => distance('boston', a) - distance('boston', b));
  if (g.turn > 0) {
    for (const s of stores) {
      if (crownAt(g, s)) continue;
      const w = distance('boston', s) === 1 ? WEIGHT.columnNear : menAt(g, s) < SHUT_MEN + 100 ? WEIGHT.columnOpen : WEIGHT.columnHeld;
      out.push({ plan: columnTo(g, s), w: w / Math.max(1, stores.length) });
    }
  }
  const posts = postPlans(g);
  for (const plan of posts) out.push({ plan, w: WEIGHT.post / posts.length });
  if (Object.values(g.leaders).some((l) => !l.held && l.at === 'boston')) out.push({ plan: { kind: 'arrest' }, w: WEIGHT.arrest });
  if (g.turn > 0 || !out.length) out.push({ plan: { kind: 'stay' }, w: WEIGHT.stay });
  return out;
}

function pick(g: Game, list: { plan: Plan; w: number }[]): Plan {
  let n = rand(g) * list.reduce((s, x) => s + x.w, 0);
  for (const x of list) if ((n -= x.w) <= 0) return x.plan;
  return list[list.length - 1]!.plan;
}

/** dates the story keeps, and marches already under way, are never changed at the last moment */
export function fixed(g: Game): boolean {
  const p = hid(g).plan;
  return g.turn === 0 || p.kind === 'march' || (p.kind === 'column' && (p.april || p.officer === 'Leslie'));
}

/** a column sets out, so a post may land as well, somewhere off the column's road */
function beside(g: Game, plan: Plan): Plan[] {
  if (g.turn < SECOND_FROM || plan.kind !== 'column' || plan.april || plan.officer === 'Leslie') return [];
  return postPlans(g).filter((x) => x.kind === 'post' && !plan.path.includes(x.path[x.path.length - 1]!));
}

export function choose(g: Game): void {
  const h = hid(g);
  const col = g.forces.find((f) => f.id === 'column');
  h.second = null;
  if (g.turn === LAST_TURN) {
    /* April always marches: whatever is still out in the country goes home first */
    if (col) {
      g.beats.push({ kind: 'word', place: col.at, text: `The regulars at ${nameOf(col.at)} slip back to Boston.`, gone: 'column' });
      g.forces = g.forces.filter((f) => f.id !== 'column');
    }
    h.column = null;
    h.plan = columnTo(g, h.stores.concord ?? 'concord', true);
  } else if (col && h.column) {
    if (!h.column.home) {
      const want = g.places[h.column.target].store ? h.column.target : null;
      if (!want || col.at === want) h.column.home = true;
    }
    const home = h.column.home;
    const route = h.column.bySea && PLACES[col.at].port ? (['boston'] as PlaceId[]) : path(col.at, home ? 'boston' : h.column.target)!;
    h.plan = { kind: 'march', path: route.slice(0, 2), home };
  } else if (g.turn === 0) {
    /* the story opens the same way every time: nothing drawn before the first order can decide the game */
    h.plan = { kind: 'arrest' };
  } else if (g.turn === 5 && h.stores.salem === 'salem' && !crownAt(g, 'salem')) {
    h.plan = columnTo(g, 'salem', false, 'Leslie');
  } else {
    h.plan = pick(g, plans(g));
  }
  const posts = beside(g, h.plan);
  if (posts.length && rand(g) < SECOND[g.level]) h.second = posts[Math.floor(rand(g) * posts.length)]!;
  show(g);
}

/**
 * What the general does in the end, when we could not be sure of him. A second post goes with a
 * column only: it is kept when the new plan is still a column that leaves its road clear.
 */
export function change(g: Game): { plan: Plan; second: Plan | null } {
  const h = hid(g);
  const shown = JSON.stringify(h.plan);
  const other = plans(g).filter((x) => x.plan.kind !== 'arrest' && JSON.stringify(x.plan) !== shown);
  const plan = other.length ? pick(g, other) : h.plan;
  const kept = beside(g, plan).some((x) => JSON.stringify(x) === JSON.stringify(h.second));
  return { plan, second: kept ? h.second : null };
}

export function confirmed(g: Game): boolean {
  const r = g.leaders.revere;
  return (!r.held && (r.at === 'boston' || PLACES.boston.roads.includes(r.at)))
    || PLACES.boston.roads.some((p) => g.places[p].committee);
}

function intent(g: Game, plan: Plan, sure: boolean): Intent | null {
  const base = { from: 'boston' as PlaceId, bySea: false, sure };
  if (plan.kind === 'arrest') {
    return { ...base, force: 'garrison', path: ['boston'], men: 0, text: 'Arrest warrants in Boston.', why: 'One leader still in Boston when the month ends will be taken. If two are taken, the cause is lost.' };
  }
  if (plan.kind === 'post') {
    const to = plan.path[plan.path.length - 1]!;
    return { ...base, force: 'new', path: plan.path, bySea: plan.bySea, men: plan.men, text: `${fmt(plan.men)} regulars to hold ${nameOf(to)}.`, why: `Few in ${nameOf(to)} are with us. A post there would turn the town further toward the Crown.` };
  }
  if (plan.kind === 'column') {
    const to = plan.path[plan.path.length - 1]!;
    const powder = g.places[to].store;
    const [first, relief] = CROWN[g.level].april;
    const wants = powder ? `The general wants the powder at ${nameOf(to)}.` : `The general means to show his strength at ${nameOf(to)}.`;
    return {
      ...base, force: 'new', path: plan.path, bySea: plan.bySea, men: plan.men,
      text: `${fmt(plan.men)} regulars ${plan.bySea ? 'by sea to' : 'from Boston to'} ${nameOf(to)}${powder ? ', for the powder' : ''}.`,
      why: plan.april ? `The general has his orders. ${fmt(first)} march and ${fmt(relief)} come behind them in relief, and they fight as one.` : wants,
    };
  }
  if (plan.kind === 'march') {
    const col = g.forces.find((f) => f.id === 'column')!;
    const to = plan.path[plan.path.length - 1]!;
    const bySea = !!hid(g).column?.bySea && PLACES[col.at].port;
    const sails = bySea && plan.home;
    return {
      ...base, from: col.at, force: 'column', path: plan.path, men: col.men, bySea,
      text: sails ? `${fmt(col.men)} regulars sail back to Boston.` : plan.home ? `${fmt(col.men)} regulars march back toward Boston.` : `${fmt(col.men)} regulars press on to ${nameOf(to)}.`,
      why: sails ? 'They go by sea. Only a strike where they stand can catch them.' : plan.home ? 'Men across their road can stop them.' : 'They have not yet reached the powder.',
    };
  }
  return null;
}

export function show(g: Game): void {
  const h = hid(g);
  const sure = fixed(g) || confirmed(g);
  g.intents = [h.plan, h.second].flatMap((p) => (p ? intent(g, p, sure) ?? [] : []));
}
