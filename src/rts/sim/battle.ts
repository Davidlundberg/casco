/**
 * A chapter's battle can be lost: attackers get through to what they came for, or every company of foot is beaten from
 * the field. The town pays, and the step is fought again from its start with the men that are left. After the third
 * defeat the neighbouring towns drive the enemy off, so that nothing is ever left that cannot be finished.
 */
import { sink } from './boats';
import { hardness } from './hard';
import { raze } from './foes';
import { rand } from './rng';
import { dropCart } from './scenery';
import { dist, footCompanies, mid, note, type C, type G } from './state';
import type { Step, ChapterDef } from './steps';
import type { Scene } from './war';
import { HOME } from './world';

/** seconds to form up again, and defeats before others finish the work */
const AGAIN = 90, ENOUGH = 3;
/** a band that arrives with this much of its strength was not stopped */
const UNHURT = 0.75;
/** bands that must get through before the day is lost, where it is not one: the column on the Concord road is long */
const ALLOW: Record<string, number> = { lexington: 3, siege: 2, dorchester: 2, saratoga: 3, charlestown: 2 };
const TAKEN = 0.15;

/** the step's own memory and those of its parts (the three fronts keep one each) */
const scenes = (g: G, id: string): [string, Scene][] => Object.entries(g.x.war.scene).filter(([k]) => k === id || k.startsWith(`${id}_`));

const hostile = (g: G, s: Scene): C[] => {
  const ids = new Set(Object.values(s.v));
  return g.companies.filter((c) => c.side === 'foe' && c.band && !c.peace && c.doing !== 'leave' && ids.has(c.id));
};

/** a band of a chapter's has reached where it was going */
export function breakthrough(g: G, c: C): void {
  if (c.men < c.maxMen * UNHURT) return;
  for (const s of Object.values(g.x.war.scene)) if (Object.values(s.v).includes(c.id)) s.v.through = (s.v.through ?? 0) + 1;
}

const beatenArmy = (g: G) => {
  const foot = footCompanies(g);
  return foot.length > 0 && foot.every((c) => c.reform > 0 || c.doing === 'retreat' || c.doing === 'refill');
};

/** what a defeat costs: a building burned, stores carried off, an outlying post */
export function pay(g: G, at: { x: number; y: number }): void {
  const prey = g.buildings.filter((b) => !b.ruin && b.built >= 1 && ['house', 'field', 'mill', 'wharf', 'smithy', 'market', 'post'].includes(b.type))
    .sort((a, b) => dist(mid(a), at) - dist(mid(b), at))[0];
  if (prey) raze(g, prey);
  for (const s of ['food', 'timber', 'coin', 'powder'] as const) g.stores[s] *= 1 - TAKEN;
  const post = g.posts?.filter((p) => p.held) ?? [];
  if (post.length) post[Math.floor(rand(g) * post.length)].held = false;
}

/** take the step's men, boats and wagons off the map */
function clear(g: G, s: Scene): void {
  const ids = new Set(Object.values(s.v));
  g.companies = g.companies.filter((c) => !(c.side === 'foe' && ids.has(c.id)));
  for (const q of g.ships.filter((w) => w.side === 'foe' && ids.has(w.id))) sink(g, q);
  for (const c of g.carts.filter((w) => w.route === null && ids.has(w.id))) dropCart(g, c.id);
}

/**
 * Judge an open chapter after its step has ticked. True if the day is lost: the caller holds the step until
 * `waiting` says it may be taken up again.
 */
export function judge(g: G, d: ChapterDef, step: Step, scene: Scene): boolean {
  const f = g.x.war.flags;
  for (const [key, s] of scenes(g, d.id)) {
    const foes = hostile(g, s);
    if (foes.length) s.v.fought = 1;
    const lost = (s.v.through ?? 0) >= (ALLOW[d.id] ?? 1) + hardness(g).spare && !step.yields;
    if (!lost && !(foes.length && !step.yields && beatenArmy(g))) continue;
    const times = f[`lost_${key.replace(/_\d+$/, '')}_${g.chapters.open[d.id].step}`] = (f[`lost_${key.replace(/_\d+$/, '')}_${g.chapters.open[d.id].step}`] ?? 0) + 1;
    f.defeats = (f.defeats ?? 0) + 1;
    pay(g, foes[0] ?? HOME);
    clear(g, s);
    // the neighbours who had come out go home, to be called again
    if (d.id === 'lexington') g.companies = g.companies.filter((c) => ![f.help0, f.help1, f.help2].includes(c.id));
    const why = lost ? 'They got through to what they came for.' : 'Every company was beaten from the field.';
    note(g, `The day is lost. ${why} ${times < ENOUGH ? 'Form up again: it must be fought once more.' : 'The neighbouring towns have come out and driven them off.'}`, 'bad', foes[0] ?? HOME);
    const part = key !== d.id;
    if (times >= ENOUGH) { s.v = { over: 1 }; return false; }
    f[`again_${part ? key.replace(/_\d+$/, '') : d.id}`] = g.time + AGAIN;
    if (part) delete g.x.war.scene[key];
    else s.v = {};
    return !part;
  }
  return false;
}

export const waiting = (g: G, key: string) => (g.x.war.flags[`again_${key}`] ?? 0) > g.time;
/** others have finished this step for the town */
export const settled = (s: Scene) => s.v.over === 1;
/** count the battle won when its step is */
export function tally(g: G, s: Scene): void {
  if (s.v.fought === 1) g.x.war.flags.wins = (g.x.war.flags.wins ?? 0) + 1;
}
