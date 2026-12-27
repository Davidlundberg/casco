/** A new war: autumn 1765, Boston unheld, nothing built and no army. */
import type { Person, Town, War } from '../types';
import { COLONIES, COMMANDERS, LEVELS, NATIONS, START_BUILT, START_COMPANIES, PEOPLE, PERSON_IDS, SIZE_NAMES, TOWN_IDS, TOWNS } from './data';
import { newArmy, rand, type Hidden } from './lib';
import { KINDS } from './build';
import { turnAt } from './time';
import { openTurn } from './turn';
import { refresh } from './roads';

const WHERE: Partial<Record<Person['id'], string>> = {
  knox: 'Selling books in Boston', franklin: 'In London', washington: 'At home in Virginia', gage: 'Away with the army', hutchinson: 'On the Crown side',
};

export function create(seed: number, level: War['level']): War {
  const towns = {} as War['towns'];
  for (const id of TOWN_IDS) {
    const s = TOWNS[id];
    const t: Town = { id, name: s.name, at: s.at && { x: s.at[0], y: s.at[1] }, roads: [...s.roads], lean: s.lean, held: id === 'ticonderoga' ? 'crown' : null,
      size: s.size, sizeName: SIZE_NAMES[s.size - 1]!, built: [], places: s.places, route: false, spy: false, gives: s.gives };
    t.built = (START_BUILT[id] ?? []).map(([kind, lv]) => ({ id: kind, name: KINDS[kind].name, level: lv }));
    if (s.edge) t.edge = s.edge;
    towns[id] = t;
  }
  const people = {} as War['people'];
  for (const id of PERSON_IDS) {
    const p = PEOPLE[id];
    const here = !['knox', 'washington', 'gage'].includes(id);
    people[id] = { id, name: p.name, side: p.side, role: p.role, skill: p.skill, at: p.at, here, trust: p.trust, alive: true, held: false, spent: false,
      where: WHERE[id] ?? 'In Boston' };
  }
  const d = LEVELS[level] ?? LEVELS.fair;
  const hidden: Hidden = {
    queue: [], beats: [], flags: [], seen: TOWN_IDS.filter((t) => TOWNS[t].lean >= 34).map((t) => `over:${t}`), pending: [], stage: 0,
    aim: { kind: 'watch', town: 'boston' }, fight: null, calm: 0, warMonth: -1, away: 0, warned: [], cool: {}, leaked: false, column: null, plan: '',
    notices: [], envoys: {}, scouts: false, lost: 0, raids: 0, garrisonStart: 0, was: [0, 0, 0], carry: {}, mood: 1, lines: 0, beaten: false, post: null, patrol: false, pushed: false, ships: [], sent: 0, debt: 0, shown: null, standing: [], kept: [], tally: { arms: 0, purse: 0, union: 0 },
  };
  const w: War = {
    v: 2, seed: seed | 0, rng: (Math.imul(seed | 0, 0x9e3779b1) ^ 0x5bd1e995) | 0, level, when: turnAt(0, 0, false), phase: 'news',
    stores: { coin: d.coin, powder: d.powder, influence: d.influence }, income: { coin: 0, powder: 0, influence: 0 },
    towns, people, armies: [], war: false, temper: 15, temperSays: '', will: 100, willSays: '',
    colonies: COLONIES.map(([id, name, lean]) => ({ id, name, lean, with: lean >= 60 })),
    nations: NATIONS.map((n) => ({ id: n.id, name: n.name, stance: n.stance, wants: n.wants, trade: false })),
    roads: [], policies: [
      { id: 'boycott', title: 'Boycott British goods', does: "Wears London's will down as long as it lasts. Trade brings less, and merchants cool.", on: false, blocked: null },
      { id: 'smuggle', title: 'Run goods past the customs', does: 'More coin every turn. Temper rises, and a cargo may be seized.', on: false, blocked: null },
      { id: 'muster', title: 'Drill in the open', does: 'Armies learn faster. Temper rises and powder is used.', on: false, blocked: null },
    ],
    orders: [], news: [], battle: null, mirrors: [], ending: null, rumour: '', chronicle: [], hidden: hidden as unknown as Record<string, unknown>,
  };
  hidden.mood = 0.55 + rand(w) * 0.9;
  newArmy(w, 'fort', 'The fort garrison', 'the fort captain', 150, 'ticonderoga', 50, 45);
  for (const [id, men] of START_COMPANIES) {
    const c = COMMANDERS[id];
    newArmy(w, id, c.name, c.leader, men, c.town, c.drill, 60);
  }
  w.chronicle.push('Autumn 1765: the stamped paper is coming. Boston has no soldiers yet.');
  refresh(w);
  openTurn(w);
  refresh(w);
  return w;
}
