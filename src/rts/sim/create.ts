/** A new game: the empty world, and the little town a game in each age begins with. */
import { MAP } from '../types';
import type { Age, Building, BuildingType, Difficulty, Game } from '../types';
import { BUILDINGS, OWN_KIND, SIGHT, START_STORES } from './balance';
import { suggest } from './build';
import { stepChapters } from './campaign';
import { newCompany } from './companies';
import { look, reveal } from './fog';
import { newModuleState } from './modules';
import { newWarState } from './war';
import { schedule } from './foes';
import { keep } from './save';
import { reshape } from './path';
import { removeRes, resIn } from './res';
import { newId, type G } from './state';
import { newVillager, setJob, source } from './villagers';
import { HOME, makePlaces, makeRes, makeTerrain, NAMED, NATIONS, SEEN } from './world';

/** ids of static things are their tiles, so everything that lives starts above them */
const FIRST_ID = MAP * MAP + 1;

/** the world with nobody in it: also what a loaded save is laid over */
export function blank(seed: number, age: Age): G {
  const terrain = makeTerrain();
  return {
    v: 1, seed, rng: seed | 0, time: 0, phase: 'play', age, startAge: age, advancing: null,
    stores: { ...START_STORES[age] }, terrain, seen: new Uint8Array(MAP * MAP), res: makeRes(terrain, seed), buildings: [], ring: null,
    villagers: [], companies: [], ships: [], carts: [],
    nations: NATIONS.map((n) => ({ id: n.id, name: n.name, standing: 0, mood: 'wary', wants: '', allied: false })),
    places: makePlaces(age), routes: [], spy: { state: 'none', at: null, task: null, left: 0, total: 0, report: null },
    home: { ...HOME }, next: FIRST_ID, bell: false, rally: 'auto', tech: [], study: null,
    event: null, eventsDone: {}, chapters: { open: {}, done: {} }, marks: [], night: false, difficulty: 'fair', posts: [], attack: null, met: 0, notes: [], fx: [], rev: 0,
    stats: { felled: 0, burned: 0, raids: 0, fallen: 0, foes: 0 },
    x: { acc: 0, tick: 0, grid: 0, ageAt: 0, gone: [], raidsDone: 0, raidLog: [], lastFrom: -1, booked: [], queue: [], fight: null, plan: null, snap: null, noSource: {}, war: newWarState(), ...newModuleState() },
  };
}

function stand(g: G, type: BuildingType, x: number, y: number): Building {
  const d = BUILDINGS[type];
  const b: Building = { id: newId(g), type, x, y, size: d.size, hp: d.hp, maxHp: d.hp, built: 1, waiting: false, fire: 0, ruin: false, queue: [], inside: 0, reload: 0 };
  g.buildings.push(b);
  for (const r of resIn(g, x, y, x + d.size - 1, y + d.size - 1)) if (r.x >= x && r.x < x + d.size && r.y >= y && r.y < y + d.size) removeRes(g, r);
  return b;
}

export function create(seed: number, age: Age = 3, difficulty: Difficulty = 'fair'): Game {
  const g = blank(seed, age);
  g.difficulty = difficulty;
  stand(g, 'centre', NAMED.town.x, NAMED.town.y);
  if (age > 1) for (const p of NAMED.houses) stand(g, 'house', p.x, p.y).old = true;
  reshape(g);
  for (const type of ['wharf', 'field'] as const) {
    const at = age > 1 ? suggest(g, type) : null;
    if (at) { stand(g, type, at.x, at.y); reshape(g); }
  }
  g.villagers = NAMED.villagers.map((p) => newVillager(g, p));
  g.villagers.forEach((v, i) => {
    const job = source(g, v, i % 2 ? 'timber' : 'food');
    if (job) setJob(v, job);
    // the wharf stands idle: putting it to work is the player's to do
    if (job?.do === 'gather' && g.buildings.find((b) => b.id === job.at)?.type === 'wharf') setJob(v, source(g, v, 'timber')!);
  });
  g.companies.push(newCompany(g, 'town', OWN_KIND[age], NAMED.green));
  // an old town: its country and harbour are known from the first picture
  reveal(g, HOME, SIGHT.start);
  for (const p of SEEN) reveal(g, p, p.r);
  look(g);
  stepChapters(g, 0);
  schedule(g);
  keep(g);
  return g;
}
