/** The one line that says what to do now, and up to three open aims. Both read the chapter data. */
import type { Aim, BuildingType, Game, Goal, P, SimApi } from '../types';
import { advanceInfo, techCan, trainCost } from './ages';
import { BUILDINGS, TECH, TROOPS } from './balance';
import { canBuild, suggest } from './build';
import { waiting } from './battle';
import { current, openDefs } from './campaign';
import { nearestEnemy } from './companies';
import { postGoal } from './enemy';
import { free as freeCompanies } from './warsteps';
import { moduleAims, moduleGoal } from './modules';
import { afford, asG, centreOf, count, mid, pop, threats, townCompanies, working, type C, type G } from './state';
import { workers } from './villagers';
import { HOME, RING } from './world';

/** where companies are best stood against each danger; the picture may mark them */
export const POSTS: { raid: P[]; landing: P[] } = {
  raid: [{ x: 112.5, y: RING.y0 + 1.5 }, { x: RING.x0 + 1.5, y: 92.5 }, { x: 112.5, y: RING.y1 - 0.5 }, { x: 116.5, y: 92.5 }],
  landing: [{ x: 121.5, y: 90.5 }, { x: 121.5, y: 96.5 }, { x: 118.5, y: 101.5 }, { x: 116.5, y: 85.5 }],
};

const shortOf = (g: G, type: BuildingType) => (['timber', 'food', 'coin'] as const).find((s) => g.stores[s] < (BUILDINGS[type].cost[s] ?? 0));
const save = (g: G, type: BuildingType): Goal => {
  const short = shortOf(g, type) ?? 'timber';
  return { id: 'save', text: `Gather ${short} for the ${BUILDINGS[type].name.toLowerCase()}`, lead: { open: 'workers', store: short } };
};

/** a site already staked: say what it waits for */
function saving(g: G, type: BuildingType): Goal | null {
  if (type === 'stockade') {
    if (!g.ring || g.ring.built >= 1) return null;
    return g.ring.waiting ? save(g, type) : { id: 'hold', text: 'The stockade is going up', lead: { open: 'look', at: { x: HOME.x, y: RING.y0 } } };
  }
  const site = g.buildings.find((b) => b.type === type && b.built < 1 && !b.ruin);
  if (!site) return null;
  return site.waiting ? save(g, type) : { id: 'hold', text: `Building: ${BUILDINGS[type].name}`, lead: { open: 'look', at: mid(site) } };
}

/** ask for a building, or for what stands in its way */
function raise(g: G, type: BuildingType, text: string): Goal | null {
  const busy = saving(g, type);
  if (busy) return busy;
  if (!canBuild(g, type).ok || !suggest(g, type)) return null;
  if (!afford(g, BUILDINGS[type].cost) && shortOf(g, type)) return save(g, type);
  return { id: `build-${type}`, text, lead: { open: 'build', type } };
}
/** the same, but never "wait for it" */
const act = (q: Goal | null) => (q && q.id !== 'hold' ? q : null);

/** foes the goal line should drop everything for: not those a chapter has standing somewhere, nor those far from anyone of ours */
const pressing = (g: G) => threats(g).filter((c) => !(c.band && !c.march)
  && (Math.hypot(c.x - HOME.x, c.y - HOME.y) < 20 || (!c.band && townCompanies(g).some((q) => Math.hypot(q.x - c.x, q.y - c.y) < 10))));

function fighting(g: G, list: C[]): Goal {
  const town = townCompanies(g).filter((c) => c.reform <= 0 && c.kind !== 'gun');
  for (const c of town) {
    if (c.volley <= 0 && c.men >= 1 && nearestEnemy(g, c, TROOPS[c.kind].range)) return { id: 'volley', text: 'Volley!', lead: { open: 'select', id: c.id } };
  }
  const foe = list[0];
  const idle = town.find((c) => c.doing === 'hold' && !nearestEnemy(g, c, TROOPS[c.kind].range) && Math.hypot(c.x - foe.x, c.y - foe.y) < 30);
  if (idle) return { id: 'attack', text: 'March a company against them', lead: { open: 'select', id: idle.id }, order: { who: { kind: 'company', id: idle.id }, to: { kind: 'company', id: foe.id } } };
  if (!g.bell && Math.hypot(foe.x - HOME.x, foe.y - HOME.y) < 18) return { id: 'bell', text: 'Ring the bell: get people indoors', lead: { open: 'select', id: centreOf(g).id } };
  return { id: 'watch', text: 'Hold them off', lead: { open: 'look', at: { x: foe.x, y: foe.y } } };
}

/** the goal line, and one smaller thing that may be seen to meanwhile */
export type Hinted = Goal & { also?: Goal | null };

/** what the current step of an open chapter asks */
function chapterGoal(g: G, d: ReturnType<typeof openDefs>[number]): Goal | null {
  const { step, scene } = current(g, d);
  if (waiting(g, d.id)) return { id: 'watch', text: 'Form up again', lead: null };
  const q = step.goal(g, scene);
  return q?.lead?.open === 'build' ? raise(g, q.lead.type, q.text) : q;
}

/** things worth doing that are no chapter's current step: idle hands, the captain, a lost post, people */
function side(g: G): Goal | null {
  if (workers(g).idle >= 3) return { id: 'work', text: 'Put your idle people to work', lead: { open: 'workers', store: 'food' } };
  const trainee = townCompanies(g).find((c) => c.choices?.length);
  if (trainee) return { id: 'skill', text: `Train ${trainee.name.toLowerCase()}`, lead: { open: 'select', id: trainee.id }, skill: { company: trainee.id, skill: trainee.choices![0] } };
  const post = postGoal(g, freeCompanies(g));
  if (post) return post;
  const centre = centreOf(g);
  const p = pop(g);
  if (p.now >= p.max - 2) { const q = act(raise(g, 'house', 'Build a house for more people')); if (q && q.id !== 'save') return q; }
  if (g.villagers.length < 30 && p.now < p.max && !centre.queue.length && trainCost(g, 'villager').can.ok) return { id: 'villager', text: 'Train a villager', lead: { open: 'select', id: centre.id } };
  return null;
}

const fromHome = (p: { x: number; y: number }) => Math.hypot(p.x - HOME.x, p.y - HOME.y);
const atHome = (q: C) => fromHome(q) <= 15 && !(q.doing === 'march' && fromHome(q.post) > 15);
const comingHome = (q: C) => !atHome(q) && q.doing === 'march' && fromHome(q.post) <= 8;

/** a raid is on the way and nobody is at home: ask for one company, and then say it is coming */
function callHome(g: G): Hinted | null {
  const able = townCompanies(g).filter((q) => q.kind !== 'gun' && q.reform <= 0 && q.doing !== 'retreat' && q.doing !== 'refill');
  if (able.some(atHome)) return null;
  const coming = able.find(comingHome);
  if (coming) return { id: 'watch', text: 'Your company is on its way home', lead: { open: 'look', at: { x: coming.x, y: coming.y } } };
  // whoever no chapter has business for, else one a chapter is using, asked for only from close by
  const inTime = (q: C, far: number) => fromHome(q) < Math.min(far, g.attack ? g.attack.at * 1.6 : far);
  const free = freeCompanies(g).filter((q) => q.doing === 'hold' && inTime(q, 70));
  const c = (free.length ? free : able.filter((q) => q.doing !== 'fight' && inTime(q, 40))).sort((a, b) => fromHome(a) - fromHome(b))[0];
  return c ? { id: 'ready', text: 'Call a company home', lead: { open: 'select', id: c.id }, order: { who: { kind: 'company', id: c.id }, to: { kind: 'ground', x: HOME.x, y: HOME.y } } } : null;
}

/** how long the line may hold companies back for one raid, in seconds */
const HELD = 120;
const holding = (g: G) => g.x.war.flags.raidSince !== undefined && g.time - g.x.war.flags.raidSince <= HELD;

/** a step fought at the town itself keeps the town as well as any guard */
function atTown(g: G, d: ReturnType<typeof openDefs>[number]): boolean {
  const place = d.place && g.places.find((p) => p.id === d.place);
  return !place || fromHome(place) < 25;
}

/** would following this hint march off the only company at home */
function takesGuard(g: G, q: Goal): boolean {
  const who = q.order?.who, to = q.order?.to;
  if (who?.kind !== 'company') return false;
  const own = townCompanies(g), c = own.find((o) => o.id === who.id);
  const at = to?.kind === 'ground' ? to : to?.kind === 'company' ? g.companies.find((o) => o.id === to.id) : undefined;
  if (!c || !atHome(c) || (at && fromHome(at) <= 25)) return false;
  return !own.some((o) => o.id !== c.id && o.kind !== 'gun' && o.men >= 1 && atHome(o));
}

/** the line is the first open chapter's current step; anything else is the smaller hint under it */
export function goal(game: Game): Hinted | null {
  const g = asG(game);
  if (g.phase !== 'play') return null;
  const near = pressing(g);
  if (near.length) {
    const q = fighting(g, near);
    // while there is nothing to order, the chapter's own business goes on
    if (q.id !== 'watch') return q;
  }
  if (g.bell && !near.length) return { id: 'bell', text: 'All clear: ring again', lead: { open: 'select', id: centreOf(g).id } };
  const [first, ...rest] = openDefs(g);
  // only while a raid is close, and never for long: otherwise the chapter keeps the line and the plate does the warning
  const held = holding(g);
  if (held && !(first && atTown(g, first))) {
    const call = callHome(g);
    if (call) return call;
  }
  const keep = (q: Goal | null, d?: typeof first) => (q && held && !(d && atTown(g, d)) && takesGuard(g, q) ? null : q);
  // the palisade first, while there is none
  const palisade = g.ring ? null : raise(g, 'stockade', 'Close the neck: build the stockade');
  const main = palisade ?? (first ? keep(chapterGoal(g, first), first) ?? { id: 'watch', text: current(g, first).step.text, lead: null } : null);
  if (main) {
    const other = rest.map((d) => keep(chapterGoal(g, d), d)).find((q) => q && !['save', 'hold', 'watch', 'decide'].includes(q.id));
    return { ...main, also: other ?? keep(side(g)) };
  }
  return between(g);
}

/** no chapter is open: the town's own wants */
function between(g: G): Goal {
  const first = side(g);
  if (first) return first;
  const centre = centreOf(g);
  const adv = advanceInfo(g);
  if (adv && adv.can.ok) return { id: 'advance', text: `Begin the ${adv.name.toLowerCase()} of ${adv.year}`, lead: { open: 'select', id: centre.id } };
  const theirs = moduleGoal(g);
  if (theirs) return theirs;
  if (count(g, 'field') < 3) { const q = act(raise(g, 'field', 'Plant a corn field')); if (q) return q; }
  if (!count(g, 'wharf')) { const q = act(raise(g, 'wharf', 'Build a wharf')); if (q) return q; }
  if (!count(g, 'mill')) { const q = act(raise(g, 'mill', 'Build a lumber yard by the woods')); if (q) return q; }
  const barracks = g.buildings.find((b) => b.type === 'garrison' && working(b));
  if (barracks && !barracks.queue.length && townCompanies(g).length < 2 && trainCost(g, 'company').can.ok) return { id: 'company', text: 'Raise a company', lead: { open: 'select', id: barracks.id } };
  const smithy = g.buildings.find((b) => b.type === 'smithy' && working(b));
  if (!smithy) { const q = act(raise(g, 'smithy', 'Build a smithy')); if (q) return q; }
  if (smithy && !g.study && TECH.some((t) => techCan(g, t.id).ok)) return { id: 'study', text: 'Study something at the smithy', lead: { open: 'select', id: smithy.id } };
  const unknown = g.places.find((q) => !q.known && q.kind !== 'sea');
  if (unknown && townCompanies(g).some((q) => q.doing === 'hold' && q.reform <= 0)) return { id: 'explore', text: 'Send a company exploring', lead: { open: 'place', id: unknown.id } };
  const low = (['food', 'timber', 'coin'] as const).reduce((a, b) => (g.stores[a] <= g.stores[b] ? a : b));
  return { id: 'stores', text: 'Lay in stores', lead: { open: 'workers', store: low } };
}

export const aims: SimApi['aims'] = (game) => {
  const g = asG(game);
  const out: Aim[] = openDefs(g).map((d) => ({ id: d.id, text: current(g, d).step.text, place: d.place, done: false }));
  // a farm or post lost, or under threat, is one more thing the player may choose to see to
  const post = g.posts?.find((p) => !p.held);
  if (post && out.length < 3) out.push({ id: `post-${post.id}`, text: `Win back ${post.name}`, place: null, done: false });
  for (const a of moduleAims(g)) if (out.length < 3) out.push(a);
  // room left over is for exploring: the nearest places not yet found
  const unknown = g.places.filter((p) => !p.known && p.kind !== 'sea' && !out.some((a) => a.place === p.id))
    .sort((a, b) => Math.hypot(a.x - HOME.x, a.y - HOME.y) - Math.hypot(b.x - HOME.x, b.y - HOME.y));
  for (const p of unknown) {
    if (out.length >= 3) break;
    out.push({ id: `find-${p.id}`, text: 'Explore the country', place: p.id, done: false });
  }
  return out.slice(0, 3);
};
