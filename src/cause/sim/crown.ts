/** The Crown: what it settles on for a season, what you are shown of it, and its columns setting out. */
import type { Force, Game, Intent, PlaceId } from '../types';
import { ALARM, COMPANY, CROWN, FEWEST, FIGHT, FIRST_YEAR, GARRISON_COVER, HOLDS, MARCHES_OUT, RAID, RAIDS, PLACES, ROADS_A_SEASON, SAILED, SPOKEN, TOWN_IDS, UNCERTAIN, WINTER } from './data';
import { defence, skill } from './fight';
import { landingWords } from './fleet';
import { companies, companiesAt, crownAt, fmt, garrison, heldIds, hid, nameOf, path, rand, steps, word, working, type March, type Pressed } from './lib';

/** towns held, halfway between the last count and this one: the governor's friends are slow to gather and slow to give up */
const lately = (g: Game): number => (heldIds(g).length + hid(g).before.length) / 2;

function pressureTargets(g: Game, turn: number): PlaceId[] {
  const h = hid(g), held = lately(g), base = garrison(g);
  if (h.quiet >= turn) return [];
  const level = CROWN[g.level].press, there = g.war || !!base || h.evacuated;
  const count = turn <= FIRST_YEAR ? level.first : Math.max(0, (there ? level.regulars : level.free)[held >= 9 ? 2 : held >= 7 ? 1 : 0]
    + Math.floor((turn - FIRST_YEAR) / level.grows) - (h.evacuated && !base ? SAILED : 0));
  const open = TOWN_IDS.filter((p) => g.places[p].support > -3 && !crownAt(g, p));
  const rank = (p: PlaceId): number => {
    const s = g.places[p].support;
    if (companiesAt(g, p).length) return -1;
    if (s === SPOKEN) return turn <= FIRST_YEAR ? 0 : working(g, p, 'meeting') ? 0 : 3;
    return s > 0 ? 1 : 0;
  };
  // the same town twice running only when there are too few others
  return open
    .map((p) => ({ p, v: rank(p) * 2 + rand(g) * 3 - (h.pressed.includes(p) ? 20 : 0) }))
    .sort((a, b) => b.v - a.v)
    .slice(0, count)
    .map((x) => x.p);
}

/** our companies that could be in a place this season, the strongest first */
const near = (g: Game, p: PlaceId): Force[] =>
  companies(g).filter((c) => (path(c.at, p)?.length ?? 9) <= ROADS_A_SEASON).sort((a, b) => b.men * skill(b) - a.men * skill(a));

/**
 * Columns march in war, but not in winter; before war only in the season after London lost a step. Each goes
 * for a store or a town of ours, with as many men as it takes to have a fair chance against those who stand
 * there or could be there in time. Enough stay behind to hold the base against the companies around it.
 */
function marches(g: Game, turn: number, base: Force): March[] {
  const h = hid(g), held = heldIds(g).length, level = CROWN[g.level];
  const reason = g.war || h.provoked || held >= ALARM;
  if (!reason || turn % 4 === WINTER || h.truce >= turn) return [];
  const count = Math.min(level.columns, held >= 10 ? 3 : held >= 8 ? 2 : 1);
  const fewer = h.letters !== null && turn <= h.letters ? 2 / 3 : 1;
  const least = g.war ? level.column.war + level.column.grows * (turn - (h.warSince ?? turn)) : level.column.peace;
  const siege = near(g, base.at).slice(0, 2).reduce((n, c) => n + c.men * skill(c), 0) * Math.sqrt(1 - GARRISON_COVER) / FIGHT.regular;
  let ready = Math.min(base.men * MARCHES_OUT, base.men - siege * HOLDS);
  const goals = TOWN_IDS
    .filter((p) => p !== base.at && !crownAt(g, p) && (g.places[p].store === 'us' || g.places[p].held))
    .map((p) => {
      const there = companiesAt(g, p), need = (defence(g, p, there.length ? there : near(g, p).slice(0, 1), COMPANY.gain) * level.dares) / FIGHT.regular;
      return { p, need, v: rand(g) * (g.places[p].store === 'us' ? 2 : 1) * (there.length ? 1.6 : 1) };
    })
    .sort((a, b) => b.v - a.v);
  const out: March[] = [];
  const send = (p: PlaceId, men: number, bySea: boolean, road: PlaceId[] | null): void => {
    out.push({
      id: `col${turn}-${out.length + 1}`, path: [base.at, ...(bySea ? [p] : road!)], bySea, guess: men,
      men: Math.min(base.men, men + Math.round((rand(g) * UNCERTAIN * men) / 10) * 10),
      why: g.places[p].store === 'us' ? 'for the powder' : 'to break the town',
    });
  };
  for (const { p, need } of goals) {
    if (out.length >= count) break;
    // it goes with fewer than it would like, but not where it has hardly a chance
    if (need * FEWEST > ready || least * FEWEST > ready) continue;
    const men = Math.round((Math.min(ready, Math.max(least, need)) * fewer) / 10) * 10;
    const road = path(base.at, p, (q) => companiesAt(g, q).length > 0);
    const bySea = PLACES[p].port && (!road || road.length >= 3);
    if (!bySea && !road) continue;
    ready -= men;
    send(p, men, bySea, road);
  }
  // in war some of them always come out, if only against the town with the fewest men in its way
  const weakest = [...goals].sort((a, b) => a.need - b.need)[0], raid = Math.round(Math.min(least, base.men * RAIDS) / 10) * 10;
  if (!out.length && g.war && weakest && raid >= RAID) send(weakest.p, raid, !!PLACES[weakest.p].port, path(base.at, weakest.p));
  return out;
}

/** settle what the Crown will do in the season `turn` */
export function plan(g: Game, turn: number): void {
  const h = hid(g), base = garrison(g);
  h.marches = base ? marches(g, turn, base) : [];
  h.provoked = false;
  h.press = pressureTargets(g, turn);
  const { free, war } = CROWN[g.level].hard;
  h.pressSteps = turn > FIRST_YEAR && lately(g) >= (g.war || base || h.evacuated ? war : free) ? 2 : 1;
}

/** do we know the true numbers? */
export function certain(g: Game): boolean {
  const { letters } = hid(g);
  return (letters !== null && g.turn <= letters) || g.orders.some((o) => o.act === 'watch')
    || Object.values(g.places).some((p) => (p.held || p.id === 'boston') && working(g, p.id, 'committee') > 0);
}

/** what the governor's friends will get in a town, as things and orders stand */
function pressed(p: Pressed | undefined): string {
  if (!p) return '';
  switch (p.by) {
    case 'men': return ', but your men there will hold it';
    case 'fishery': return ', but the fishing fleet will hold it';
    case 'jadams': return ', but John Adams will hold it';
    case 'column': return ', and the regulars march there';
    default: return p.took ? `: it falls ${steps(p.took)}` : p.by === 'meeting' ? ', but the meeting house will hold it' : ', but it can fall no further';
  }
}

/** the dots that will go: none when something holds the town; a march there is shown as one */
function dots(p: Pressed | undefined): number {
  if (!p || p.by === 'column') return 1;
  return p.by === 'men' || p.by === 'fishery' || p.by === 'jadams' ? 0 : p.took;
}

/** `got`: what the season would bring with the orders given (outlook.ts) */
export function intents(g: Game, got: Partial<Record<PlaceId, Pressed>>): Intent[] {
  const h = hid(g), sure = certain(g), base = garrison(g);
  const out: Intent[] = !base ? [] : h.marches.map((m) => {
    const goal = m.path[m.path.length - 1], men = sure ? m.men : m.guess;
    return {
      id: m.id, kind: 'march', path: [...m.path], bySea: m.bySea, men, why: m.why,
      text: `${sure ? '' : 'About '}${fmt(men)} regulars from ${nameOf(base.at)} to ${nameOf(goal)}${m.bySea ? ' by sea' : ''}, ${m.why}.${sure ? '' : ' It may be more.'}`,
    };
  });
  for (const p of h.press) {
    if (crownAt(g, p)) continue;
    const lost = g.places[p].support >= 2 && g.places[p].support - (got[p]?.took ?? 0) < 2;
    out.push({
      id: `press-${p}`, kind: 'pressure', path: [p], bySea: false, men: 0, takes: dots(got[p]),
      text: `The governor’s friends work on ${nameOf(p)}${pressed(got[p])}.`,
      why: lost ? 'If it falls, it is yours only while a company of yours stands there.' : 'They look for a town that will listen.',
    });
  }
  return out;
}

const COLUMN = { side: 'crown', name: 'A column of regulars', short: 'Regulars', drill: 0, armed: false, guns: false, role: 'column' } as const;

/** the columns leave the base, and it is weaker for as long as they are out. A fleet that is due puts its men ashore */
export function setOut(g: Game): void {
  const h = hid(g), base = garrison(g);
  h.columns = [];
  if (base) for (const m of h.marches) {
    const men = Math.min(m.men, base.men);
    if (men < 50) continue;
    base.men -= men;
    g.forces.push({ ...COLUMN, id: m.id, at: base.at, men });
    h.columns.push(m.id);
    g.beats.push({ kind: 'move', piece: m.id, from: base.at, to: m.path[1], men, text: `${fmt(men)} regulars set out from ${nameOf(base.at)}${m.bySea ? ' by sea' : ''} for ${nameOf(m.path[m.path.length - 1])}.` });
  } else h.marches = [];
  if (h.fleet && h.fleet.lands <= g.turn) {
    const { to, men } = h.fleet, m: March = { id: `land${h.fleets}`, path: [to], bySea: true, guess: men, men, why: '', landing: true };
    h.fleet = null;
    h.marches.push(m);
    g.forces.push({ ...COLUMN, id: m.id, at: to, men, name: 'The landing', short: 'Landing' });
    h.columns.push(m.id);
    word(g, to, false, landingWords(to, men));
  }
}
