/** Dev only: enough of the rules of the big map to try the interface. The words here are stand-ins, not history. */
import { MAP, type BuildingDef, type BuildingType, type Game, type Place, type PlaceAct, type PlaceId, type SimApi, type Store, type Stores, type Company, type Terrain } from '../../types';

const D = (type: BuildingType, name: string, does: string, age: 1 | 2 | 3 | 4, size: number, cost: Partial<Stores>, extra: Partial<BuildingDef> = {}): BuildingDef =>
  ({ type, name, does, lore: '', age, size, cost, hp: 200, work: 20, ...extra });
const jobs = (store: Store): Partial<BuildingDef> => ({ jobs: [{ store, slots: 3 }] });
const BUILDINGS = {
  centre: D('centre', 'Town house', 'Trains villagers and moves the town on.', 1, 4, {}),
  house: D('house', 'House', 'Room for 5 more people.', 1, 2, { timber: 40 }),
  field: D('field', 'Corn field', 'Food without end.', 1, 3, { timber: 45 }, jobs('food')),
  mill: D('mill', 'Lumber yard', 'A nearer drop for timber.', 1, 2, { timber: 60 }),
  wharf: D('wharf', 'Wharf', 'Fish and trade from the shore.', 1, 3, { timber: 80 }, { shore: true, ...jobs('coin') }),
  stockade: D('stockade', 'Palisade', 'A wall round the town house.', 1, 0, { timber: 100 }, { max: 1 }),
  garrison: D('garrison', 'Garrison house', 'Trains companies and shelters villagers.', 1, 3, { timber: 90, coin: 20 }),
  post: D('post', 'Trading post', 'Trade and trade routes.', 1, 2, { timber: 60, coin: 20 }, jobs('coin')),
  smithy: D('smithy', 'Smithy', 'Better locks, drill and tools.', 2, 2, { timber: 80, coin: 30 }),
  tower: D('tower', 'Blockhouse', 'Shoots at raiders.', 2, 1, { timber: 60, coin: 40 }),
  shipyard: D('shipyard', 'Shipyard', 'Vessels for the sea routes.', 2, 3, { timber: 120, coin: 60 }),
  powdermill: D('powdermill', 'Powder mill', 'Makes powder.', 3, 3, { timber: 100, coin: 80 }, jobs('powder')),
  market: D('market', 'Market hall', 'Richer trade routes.', 3, 3, { timber: 120, coin: 90 }, jobs('coin')),
  lighthouse: D('lighthouse', 'Lighthouse', 'Sees ships far off.', 3, 1, { timber: 80, coin: 60 }),
  longwharf: D('longwharf', 'Long Wharf', 'A great work: the sea trade.', 3, 4, { timber: 250, coin: 200 }, { max: 1, great: true, shore: true }),
  battery: D('battery', 'Shore battery', 'Guns that reach the ships.', 4, 2, { timber: 100, coin: 80, powder: 40 }),
  liberty: D('liberty', 'Liberty tree', 'Companies stand firmer.', 3, 1, { timber: 40, coin: 20 }),
  breastwork: D('breastwork', 'Breastwork', 'Cover for a company.', 3, 1, {}),
} as unknown as Record<BuildingType, BuildingDef>;
const ORDER: BuildingType[] = ['house', 'field', 'mill', 'stockade', 'wharf', 'garrison', 'post', 'smithy', 'tower', 'shipyard', 'powdermill', 'market', 'lighthouse', 'longwharf', 'liberty', 'battery'];
const poor = (g: Game, c: Partial<Stores>) => (Object.keys(c) as Store[]).some((s) => g.stores[s] < c[s]!);
const pay = (g: Game, c: Partial<Stores>) => {
  if (poor(g, c)) return false;
  for (const s of Object.keys(c) as Store[]) g.stores[s] -= c[s]!;
  return true;
};
const YES = { ok: true, why: '' };
const no = (why: string) => ({ ok: false, why });
const HOME = { x: 112, y: 92 };
const add = (g: Game, type: BuildingType, x: number, y: number, built: number) => {
  const d = BUILDINGS[type];
  g.buildings.push({ id: g.next++, type, x, y, size: d.size, hp: d.hp, maxHp: d.hp, built, waiting: false, fire: 0, ruin: false, queue: [], inside: 0, reload: 0 });
};
const note = (g: Game, text: string) => g.notes.push({ id: g.next++, text, tone: 'good', at: HOME });
const fits: SimApi['fits'] = (g, type, x, y) => {
  const s = BUILDINGS[type].size;
  if (Math.hypot(x - HOME.x, y - HOME.y) > 20) return no('Too far from town.');
  return g.buildings.some((b) => x < b.x + b.size && x + s > b.x && y < b.y + b.size && y + s > b.y) ? no('Something stands there.') : YES;
};
const canBuild: SimApi['canBuild'] = (g, type) => (BUILDINGS[type].age > g.age ? no('A later time.') : type === 'stockade' && g.ring ? no('Already built.') : YES);
const P = (id: PlaceId, name: string, kind: Place['kind'], x: number, y: number, holder: Place['holder'], extra: Partial<Place> = {}): Place =>
  ({ id, name, kind, x, y, holder, about: 'A stand-in sentence about this place.', known: true, hp: 0, maxHp: 0, men: 0, maxMen: 0, reload: 0, prize: '', taken: false, ...extra });
const company = (g: Game, name: string, x: number, y: number): Company =>
  ({ id: g.next++, side: 'town', kind: 'militia', name, x, y, fx: 0, fy: 1, men: 14, maxMen: 14, resolve: 100, loaded: 1, volley: 0, doing: 'hold', goal: null, target: null, prey: null, path: [], sinceShot: 9 });
const act = (g: Game, id: PlaceAct['id'], label: string, says: string, cost: Partial<Stores> = {}): PlaceAct =>
  ({ id, label, says, cost, can: poor(g, cost) ? no('Not enough in store.') : YES });

/** a rough coast, three rivers, woods and hills, only so the chart has something to engrave */
function land(x: number, y: number): Terrain {
  const coast = 124 + 9 * Math.sin(y / 11) + 5 * Math.sin(y / 4.3) + (y > 108 ? (108 - y) * 0.7 : 0) + (y < 66 ? (66 - y) * 0.3 : 0);
  if (x > coast && !(Math.hypot(x - 134, y - 100) < 3)) return 'water';
  if (Math.abs(x - 24 - 3 * Math.sin(y / 13)) < 1.2 || Math.abs(x - 62 - 2 * Math.sin(y / 9)) < 1 || (x > 80 && Math.abs(y - 83 - 4 * Math.sin(x / 8)) < 1)) return 'water';
  if (Math.hypot(x - 112, y - 74) < 4 || Math.hypot(x - 120, y - 106) < 4 || (x < 22 && y < 40)) return 'hill';
  return Math.sin(x / 9) + Math.sin(y / 7) + Math.sin((x + y) / 5) > 1.1 ? 'forest' : 'grass';
}

export const sim: SimApi = {
  BUILDINGS, ORDER,
  // one finishes when the palisade is up, so both cards can be tried
  chapters: (g) => [
    { id: 'wall', age: 3, title: 'The first fence', date: 'March 1765', body: 'A stand-in opening sentence. And a second one.', aim: 'Raise the palisade round the town house.', place: null, steps: [], won: g.chapters.done.wall === undefined ? null : 'A stand-in line for what was won.', done: g.chapters.done.wall !== undefined, open: g.chapters.open.wall !== undefined },
    { id: 'coast', age: 3, steps: [], title: 'The harbor', date: 'April 1765', body: 'A stand-in opening sentence. And a second one.', won: null, aim: 'Send your spy to Castle Island.', place: 'castle', done: false, open: g.chapters.open.coast !== undefined },
  ],
  setDifficulty: () => {},
  skill: () => false,
  carryOn: (g) => { g.phase = 'play'; },
  STORY: { age1: '', age2: '', age3: 'A stand-in line for the city.', age4: 'A stand-in line for the war.', won: 'A stand-in line for the victory.', lost: 'A stand-in line for the loss.' },
  EVENTS: { crowd: { id: 'crowd', title: 'A crowd at the customs house', date: '1768', body: 'A stand-in card for trying the interface.', choices: [{ label: 'Calm them', effectText: 'Costs 20 coin.', result: 'They go home.' }, { label: 'Stand aside', effectText: 'Costs nothing now.', result: 'Windows are broken.' }] } },
  TECH: [{ id: 'locks', name: 'Better locks', does: 'Companies load faster.', age: 2, cost: { coin: 40 }, time: 20 }, { id: 'drill', name: 'Better drill', does: 'Companies stand firmer.', age: 2, cost: { coin: 40 }, time: 20 }],
  create(seed) {
    const g: Game = {
      v: 1, seed, rng: seed, time: 0, phase: 'play', age: 3, advancing: null, stores: { food: 150, timber: 200, coin: 120, powder: 30 },
      terrain: Array.from({ length: MAP * MAP }, (_, i) => land(i % MAP, Math.floor(i / MAP))),
      seen: new Uint8Array(MAP * MAP).fill(2), res: [], buildings: [], ring: null, villagers: [], companies: [], ships: [], carts: [], next: 1,
      nations: [
        { id: 'massachusett', name: 'Massachusett', standing: 20, mood: 'friendly', wants: 'They want timber for the winter.', allied: false },
        { id: 'mohican', name: 'Mohican', standing: 0, mood: 'wary', wants: 'They want to be left their fields.', allied: false },
      ],
      places: [
        P('charlestown', 'Charlestown', 'hill', 112, 74, 'none'), P('dorchester', 'Dorchester Heights', 'hill', 120, 106, 'none'),
        P('castle', 'Castle Island', 'fort', 134, 100, 'british', { men: 60, maxMen: 60, hp: 800, maxHp: 800, prize: 'Guns and powder.' }),
        P('lexington', 'Lexington', 'town', 90, 78, 'none'), P('springfield', 'Springfield', 'town', 62, 96, 'none'), P('albany', 'Albany', 'town', 24, 70, 'none'),
        P('ticonderoga', 'Ticonderoga', 'fort', 28, 18, 'british', { men: 40, maxMen: 40, hp: 500, maxHp: 500, prize: 'Cannon.' }),
        P('massachusett', 'Massachusett', 'nation', 92, 108, 'nation'), P('mohican', 'Mohican', 'nation', 36, 88, 'nation'),
        P('banks', 'The Banks', 'sea', 150, 70, 'none'),
        P('nipmuc', 'Nipmuc', 'nation', 78, 84, 'nation'), P('mohawk', 'Mohawk', 'nation', 14, 52, 'nation'),
        P('indies', 'West Indies', 'sea', 148, 138, 'none'), P('frenchpost', 'French post', 'fort', 62, 34, 'french', { men: 30, maxMen: 30, hp: 300, maxHp: 300 }),
      ],
      startAge: 3, marks: [], chapters: { open: { wall: { at: 0, met: 0, step: 0 } }, done: {} },
      routes: [], spy: { state: 'ready', at: null, task: null, left: 0, total: 0, report: null }, home: HOME,
      bell: false, rally: 'auto', tech: [], study: null, event: null, eventsDone: {}, attack: null, met: 0, notes: [], fx: [], rev: 0,
      stats: { felled: 0, burned: 0, raids: 0, fallen: 0, foes: 0 },
    };
    add(g, 'centre', 110, 90, 1); add(g, 'house', 115, 89, 1); add(g, 'garrison', 105, 93, 1);
    for (let i = 0; i < 6; i++) g.villagers.push({ id: g.next++, woman: i % 2 === 1, x: 109 + i * 1.2, y: 96, fx: 0, fy: 1, hp: 30, maxHp: 30, job: i < 5 ? { do: 'gather', store: i < 3 ? 'timber' : 'food' } : { do: 'idle' }, then: null, carry: 0, carryKind: null, pose: 'stand', path: [], poseTime: 0 });
    g.companies.push(company(g, "Sawyer's company", 115, 95));
    for (let i = 0; i < 40; i++) g.res.push({ id: g.next++, kind: i < 34 ? 'pine' : 'berries', x: i < 34 ? 101 + (i % 9) : 119 + (i % 3), y: i < 34 ? 82 + Math.floor(i / 9) : 96 + (i % 2), left: 60, full: 60 });
    return g;
  },
  step(g, dt) {
    g.time += dt; g.fx = [];
    if (g.ring && g.ring.built >= 1 && g.chapters.done.wall === undefined) { g.chapters.done.wall = g.time; delete g.chapters.open.wall; g.chapters.open.coast = { at: g.time, met: 0, step: 0 }; }
    for (const v of g.villagers) if (v.job.do === 'gather') g.stores[v.job.store] += dt * 0.5;
    for (const c of g.companies) c.volley = Math.max(0, c.volley - dt);
    for (const r of g.routes) { r.earned += dt; g.stores.coin += dt; }
    if (g.spy.state === 'away' && (g.spy.left -= dt) <= 0) { g.spy.state = 'ready'; g.spy.report = 'Sixty men on the walls, and the powder is low.'; }
    if (g.ring?.waiting && pay(g, BUILDINGS.stockade.cost)) g.ring.waiting = false;
    if (g.ring && !g.ring.waiting) g.ring.built = Math.min(1, g.ring.built + dt / 20);
    for (const b of g.buildings) {
      if (b.waiting && pay(g, BUILDINGS[b.type].cost)) b.waiting = false;
      if (!b.waiting && b.built < 1) b.built = Math.min(1, b.built + dt / 15);
      const q = b.queue[0];
      if (q && (q.left -= dt) <= 0) {
        b.queue.shift();
        if (q.kind === 'villager') g.villagers.push({ ...g.villagers[0], id: g.next++, job: { do: 'idle' } });
        note(g, 'A new villager is ready.');
      }
    }
    if (g.advancing && (g.advancing.left -= dt) <= 0) { g.advancing = null; g.age = 4; }
    if (g.attack) { g.attack.at -= dt; if (g.attack.at <= 0) g.attack = null; }
  },
  goal: (g) => (!g.ring ? { id: 'ring', text: 'Raise the palisade', lead: { open: 'build', type: 'stockade' } } : { id: 'see', text: 'Look at Castle Island', lead: { open: 'place', id: 'castle' } }),
  aims: (g) => [
    { id: 'spy', text: 'Send your spy to Castle Island', place: 'castle', done: g.spy.state !== 'ready' || !!g.spy.report },
    { id: 'trade', text: 'Open a trade route to Springfield', place: 'springfield', done: g.routes.length > 0 },
    { id: 'attack', text: 'Attack the French post', place: 'frenchpost', done: false },
  ],
  placeActs(g, id) {
    const p = g.places.find((x) => x.id === id);
    if (!p) return [];
    const out: PlaceAct[] = [act(g, 'go', 'Go there', 'Your company marches. It may meet trouble on the road.')];
    if (p.kind === 'town') out.push(g.routes.some((r) => r.to === id) ? act(g, 'stoptrade', 'Stop the route', 'The wagon comes home.') : act(g, 'trade', 'Trade route', 'A wagon brings coin until you stop it. It can be raided.', { coin: 30 }));
    if (p.kind === 'nation') out.push(act(g, 'gift', 'Send a gift', 'They think better of you.', { food: 60 }), act(g, 'trade', 'Trade route', 'Furs and corn come back.', { coin: 30 }));
    if (p.kind === 'fort') out.push(act(g, 'attack', 'Attack', 'You may lose many men. Bring two companies and powder.', { powder: 20 }), act(g, 'spy-watch', 'Send the spy', 'Back in 40 seconds. He may be caught.', { coin: 40 }));
    return out;
  },
  placeDo(g, id, what) {
    const a = sim.placeActs(g, id).find((x) => x.id === what) ?? (what === 'stoptrade' ? act(g, 'stoptrade', '', '') : null);
    if (!a || !a.can.ok) return null;
    pay(g, a.cost);
    if (what === 'trade') { g.routes.push({ id: g.next++, to: id, by: 'wagon', safe: true, earned: 0 }); return 'The first wagon sets out.'; }
    if (what === 'stoptrade') { g.routes = g.routes.filter((r) => r.to !== id); return 'The route is closed.'; }
    if (what === 'spy-watch') { g.spy = { state: 'away', at: id, task: 'watch', left: 40, total: 40, report: null }; return 'Your spy slips away.'; }
    if (what === 'gift') return 'The gift is received well.';
    return 'The company marches.';
  },
  dig: (g, id) => (g.companies.some((c) => c.id === id) ? YES : no('No company.')),
  pop: (g) => ({ now: g.villagers.length + g.companies.filter((c) => c.side === 'town').length * 3, max: 20 }),
  workers(g) {
    const w = { food: 0, timber: 0, coin: 0, powder: 0, idle: 0 };
    for (const v of g.villagers) if (v.job.do === 'gather') w[v.job.store]++; else if (v.job.do === 'idle') w.idle++;
    return w;
  },
  shift(g, store, by) {
    if ((store === 'coin' || store === 'powder') && by > 0 && !g.buildings.some((b) => BUILDINGS[b.type].jobs?.some((j) => j.store === store))) return false;
    const v = g.villagers.find((v) => (by > 0 ? v.job.do === 'idle' : v.job.do === 'gather' && v.job.store === store)) ?? (by > 0 ? g.villagers.find((v) => v.job.do === 'gather' && v.job.store !== store) : undefined);
    if (!v) return false;
    v.job = by > 0 ? { do: 'gather', store } : { do: 'idle' };
    return true;
  },
  canBuild, fits,
  suggest(g, type) {
    if (type === 'stockade') return HOME;
    for (let r = 3; r < 12; r++) for (let x = HOME.x - r; x <= HOME.x + r; x++) for (const y of [HOME.y + r, HOME.y - r]) if (fits(g, type, x, y).ok) return { x, y };
    return null;
  },
  build(g, type, x = 0, y = 0) {
    if (!canBuild(g, type).ok || (type !== 'stockade' && !fits(g, type, x, y).ok)) return false;
    const paid = pay(g, BUILDINGS[type].cost);
    if (type === 'stockade') g.ring = { pieces: [], built: 0, waiting: !paid, hp: 600, maxHp: 600 };
    else { add(g, type, x, y, 0); g.buildings[g.buildings.length - 1].waiting = !paid; }
    return paid ? 'started' : 'waiting';
  },
  cancel(g, id) { if (id === 'ring') g.ring = null; else g.buildings = g.buildings.filter((b) => b.id !== id); },
  order(g, who, to) {
    if (who.kind === 'company') return to.kind === 'res' || to.kind === 'villager' ? null : 'The company marches.';
    const v = g.villagers.find((x) => x.id === who.id);
    if (!v || to.kind === 'company' || to.kind === 'ship') return null;
    if (to.kind === 'res') { const r = g.res.find((x) => x.id === to.id)!; const s: Store = r.kind === 'berries' ? 'food' : 'timber'; v.job = { do: 'gather', store: s, res: r.id }; return s === 'food' ? 'Off to the berries.' : 'Off to fell timber.'; }
    if (to.kind === 'building') { v.job = { do: 'build', at: to.id }; return 'Off to the work.'; }
    if (to.kind === 'ground') { v.job = { do: 'go', to }; return 'On the way.'; }
    return null;
  },
  volley(g, id) { const c = g.companies.find((x) => x.id === id); if (!c || c.volley > 0) return no('Still loading.'); c.volley = 20; return YES; },
  charge: () => no('There is no enemy to charge.'),
  retreat() { /* nothing to fall back from */ },
  trainCost(g, kind) {
    const cost: Partial<Stores> = kind === 'villager' ? { food: 50 } : { food: 60, coin: 30 };
    return { cost, can: sim.pop(g).now >= sim.pop(g).max ? no('No room. Build a house.') : poor(g, cost) ? no('Not enough in store.') : YES };
  },
  train(g, at, kind) {
    const t = sim.trainCost(g, kind);
    if (!t.can.ok) return t.can;
    pay(g, t.cost);
    g.buildings.find((b) => b.id === at)?.queue.push({ kind, left: 12, total: 12 });
    return t.can;
  },
  bell(g) { g.bell = !g.bell; },
  setRally(g, to) { g.rally = to; },
  advanceInfo(g) {
    if (g.age === 4) return null;
    const cost: Partial<Stores> = { food: 350, coin: 250, powder: 40 };
    return { to: 4, name: 'Revolution', year: 1775, cost, needs: [{ text: 'A powder mill', done: g.buildings.some((b) => b.type === 'powdermill') }, { text: 'Two companies', done: g.companies.length > 1 }], can: poor(g, cost) ? no('Build a powder mill first.') : YES };
  },
  advance(g) { const i = sim.advanceInfo(g); if (!i?.can.ok) return i?.can ?? no(''); pay(g, i.cost); g.advancing = { left: 10, total: 10 }; return i.can; },
  study(g, tech) { const t = sim.TECH.find((x) => x.id === tech)!; if (!pay(g, t.cost)) return no('Not enough in store.'); g.study = { id: tech, left: t.time, total: t.time }; return YES; },
  techCan: (g, tech) => (g.stores.coin >= (sim.TECH.find((x) => x.id === tech)?.cost.coin ?? 0) ? YES : no('Not enough coin.')),
  choose(g) { g.event = null; },
  retry: () => null,
  save: (g) => JSON.stringify({ ...g, seen: Array.from(g.seen) }),
  load: (raw) => { const g = JSON.parse(raw) as Game; return g.v === 1 && g.places ? g : null; },
};
