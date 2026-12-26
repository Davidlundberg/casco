import type { Person, Town, War } from '../types';
import { COMMANDERS, PEOPLE, PERSON_IDS, TOWN_IDS, TOWNS } from './data';
import { newArmy, season, type Hidden } from './lib';
import { openSeason } from './season';

export function create(seed: number, level: War['level']): War {
  const towns = {} as War['towns'];
  for (const id of TOWN_IDS) {
    const s = TOWNS[id];
    const t: Town = { id, name: s.name, at: s.at && { x: s.at[0], y: s.at[1] }, roads: [...s.roads], lean: s.lean, held: id === 'boston' || id === 'ticonderoga' ? 'crown' : null, built: [], route: false, gives: s.gives };
    if (s.edge) t.edge = s.edge;
    towns[id] = t;
  }
  const people = {} as War['people'];
  for (const id of PERSON_IDS) {
    const p = PEOPLE[id];
    people[id] = { id, name: p.name, side: p.side, role: p.role, skill: p.skill, at: p.at, here: p.here, trust: p.trust, alive: true, spent: false } satisfies Person;
  }
  const hidden: Hidden = { queue: [], stage: 0, aim: { kind: 'hold', town: 'boston' }, pending: [], seen: [], gunsDue: -1, lost: 0, adamsNo: 0, freed: '', freedAt: -1, warAt: -1, beats: [], cautious: 0, gloom: 0, raids: 0, returnMen: 0, returnAt: -1, plan: '', warned: [], moved: [], fight: null, steady: [], won: TOWN_IDS.filter((id) => TOWNS[id].lean >= 34), gunsGone: false, shown: 0 };
  const w: War = {
    v: 1, seed: seed | 0, rng: (Math.imul(seed | 0, 0x9e3779b1) ^ 0x5bd1e995) | 0, level, season: season(0), phase: 'news',
    stores: level === 'easy' ? { powder: 12, coin: 18 } : level === 'hard' ? { powder: 6, coin: 10 } : { powder: 8, coin: 14 },
    towns, people, armies: [], war: false, orders: [], ordersMax: 4, news: [], battle: null, mirrors: [], ending: null, rumour: '',
    chronicle: [], hidden: hidden as unknown as Record<string, unknown>,
  };
  const c = COMMANDERS.ward;
  newArmy(w, 'ward', c.name, c.leader, null, c.men, c.town, c.drill);
  const g = newArmy(w, 'garrison', 'The Boston garrison', 'Thomas Gage', 'gage', level === 'easy' ? 3000 : level === 'hard' ? 4200 : 3900, 'boston', 75);
  g.guns = 6;
  newArmy(w, 'fort', 'The fort garrison', 'the fort captain', null, 150, 'ticonderoga', 50, 45);
  w.chronicle.push('Autumn 1774: Boston is held by the Crown. The country is waiting.');
  openSeason(w, []);
  return w;
}
