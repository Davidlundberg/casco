/** A new game. */
import type { Game, Level } from '../types';
import { AT_START, COMPANY, NATION_IDS, NATIONS, OFFERED_AT_START, PEOPLE, PERSON_IDS, PLACE_IDS, PLACES, BUILD_KINDS, BUILDINGS, FORT, FORT_BUILDS, PATIENCE, START_BUILT, START_COIN, START_STORES } from './data';
import { newCompany, type Hidden } from './lib';

export function fresh(seed: number, level: Level): Game {
  const hidden: Hidden = {
    calm: { weight: 2, until: null }, quarters: 0, flags: [], bought: [], half: null, swapped: false, arms: {}, steady: {}, saved: {},
    table: [], paid: {}, pressed: [], press: [], pressSteps: 1, marches: [], seaSafe: -1, stash: -1, weaker: [], letters: null, quiet: -1, truce: -1, gifts: [], envoys: { stockbridge: 0, oneida: 0 }, ask: [], asked: null, last: {},
    before: [], queue: [], fight: null, marched: {}, warned: [], watched: false, raided: [], pressedBy: {}, hid: [], bold: [], attacked: false, speeches: [], calmed: 0, stores: 0, columns: [], posts: {}, shutSince: null, shutAt: null, warSince: null, provoked: false,
    evacuated: false, around: 0, fleet: null, fleets: 0, picking: null, hinted: {}, fought: { won: 0, lost: 0 }, washington: false, mohicans: false, nextId: 1,
  };
  const places = Object.fromEntries(PLACE_IDS.map((id) => {
    const s = PLACES[id], fort = id === 'ticonderoga';
    const can = BUILD_KINDS.filter((k) => (fort ? FORT_BUILDS.includes(k) : !BUILDINGS[k].where || BUILDINGS[k].where!.includes(id)));
    return [id, {
      id, name: s.name, roads: [...s.roads], port: s.port, fort, support: s.support, held: false, plots: s.plots, can,
      built: (START_BUILT[id] ?? []).map(([kind, lv]) => ({ kind, level: lv, fresh: false })),
      store: START_STORES[id] ?? null, works: 0, route: false, about: s.about,
    }];
  })) as unknown as Game['places'];
  const g: Game = {
    v: 1, seed, rng: seed | 0, level, turn: 0, season: 'summer', year: 1773, when: 'Summer 1773', turnsLeft: 13, phase: 'card', card: null, pick: null,
    places,
    nations: Object.fromEntries(NATION_IDS.map((id) => [id, { id, name: NATIONS[id].name, people: NATIONS[id].people, wants: NATIONS[id].wants, stance: NATIONS[id].stance, trade: false, promise: 'none' }])) as Game['nations'],
    people: Object.fromEntries(PERSON_IDS.map((id) => {
      const s = PEOPLE[id], seated = AT_START.includes(id);
      return [id, { id, name: s.name, role: s.role, gift: s.gift, seated, known: seated || OFFERED_AT_START.includes(id), at: s.at, heldUntil: null, fallen: false }];
    })) as Game['people'],
    forces: [], intents: [], orders: [], coin: START_COIN, income: 0, buildsLeft: 2, patience: PATIENCE, half: false, shut: false, war: false, warning: null, fleet: null,
    battle: null, goal: { held: 0, need: 9, of: 13, title: '', until: '', losing: [], winning: [], now: '', hint: null }, beats: [], story: [], ending: null, hidden,
  };
  newCompany(g, 'concord', COMPANY.start);
  newCompany(g, 'worcester', COMPANY.start);
  g.forces.push({ id: 'fort', side: 'crown', name: 'The post at Ticonderoga', short: 'Post', at: 'ticonderoga', men: FORT.men, drill: 0, armed: false, guns: false, role: 'post' });
  return g;
}
