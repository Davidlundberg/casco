// Stand-in for src/sim while developing the interface (?mock=1, dev server only).
import { PLOTS, POSTS } from '../../layout';
import type { BattleState, BuildingDef, BuildingType, Cost, PlotKind, Res, SimApi, TownState } from '../../types';

const S = 60;
const def = (type: BuildingType, name: string, kind: PlotKind, max: number): BuildingDef => ({
  type, name, kind, max, blurb: 'Thick squared logs, often with an overhanging upper story.',
  levels: {
    1: { name, cost: { food: 10, timber: 30 }, buildSeconds: 20, income: { food: 8 }, effect: `${name} gives its first benefit.` },
    2: { name: `Better ${name.toLowerCase()}`, cost: { timber: 80, coin: 40 }, buildSeconds: 30, income: { food: 14 }, effect: 'More of the same, and stronger.' },
  },
});
const BUILDINGS = Object.fromEntries(([
  ['homestead', 'Homestead', 'green', 3], ['meetinghouse', 'Meetinghouse', 'green', 1], ['smithy', 'Smithy', 'green', 1], ['muster', 'Muster ground', 'green', 1],
  ['garrison', 'Garrison house', 'green', 1], ['truckhouse', 'Truckhouse', 'green', 1], ['corn', 'Corn field', 'field', 2], ['cattle', 'Cattle', 'field', 1],
  ['sawmill', 'Sawmill', 'stream', 1], ['wharf', 'Wharf', 'shore', 1], ['flakes', 'Fish flakes', 'shore', 1], ['cooperage', 'Cooperage', 'shore', 1],
] as const).map(([t, n, k, m]) => [t, def(t, n, k, m)])) as SimApi['BUILDINGS'];

const can = (s: TownState, c: Cost) => (Object.keys(c) as Res[]).every((r) => s.res[r] >= c[r]!);
const pay = (s: TownState, c: Cost) => (Object.keys(c) as Res[]).forEach((r) => (s.res[r] -= c[r]!));
const plot = (s: TownState, id: string) => s.plots.find((p) => p.id === id)!;

export const sim: SimApi = {
  SEASON_SECONDS: S,
  BUILDINGS,
  EVENTS: {
    pines: { id: 'pines', title: 'The King\'s pines', date: 'Autumn 1754', body: 'A surveyor has blazed three cuts on the best white pines behind the mill.',
      choices: [{ label: 'Leave them standing', effectText: 'Nothing changes. No trouble with the surveyor.', result: 'The pines stand for the navy.' },
        { label: 'Saw them by night', effectText: '+40 timber now.', result: 'The mill ran all night.' }] },
  },
  newTown: (seed) => ({ version: 1, seed, time: 0, res: { food: 40, timber: 60, coin: 20 }, plots: PLOTS.map((p) => ({ id: p.id, building: null })),
    stockade: { level: 0, progress: 1 }, companies: [{ id: 'c1', name: 'The Neck company', captain: 'Capt. Josiah Wren', veteran: 0 }],
    pendingEvent: null, seenEvents: [], flags: {}, phase: 'growing', raidsLost: 0 }),
  tickTown(s, dt) {
    s.time += dt;
    const inc = sim.income(s);
    for (const r of ['food', 'timber', 'coin'] as Res[]) s.res[r] = Math.min(sim.capacity(s), s.res[r] + (inc[r] * dt) / 60);
    const done: string[] = [];
    for (const p of s.plots) if (p.building && p.building.progress < 1) {
      p.building.progress = Math.min(1, p.building.progress + dt / BUILDINGS[p.building.type].levels[p.building.level].buildSeconds);
      if (p.building.progress >= 1) done.push(p.id);
    }
    if (s.stockade.level && s.stockade.progress < 1) { s.stockade.progress = Math.min(1, s.stockade.progress + dt / 30); if (s.stockade.progress >= 1) done.push('stockade'); }
    if (s.time > 30 && !s.seenEvents.includes('pines')) { s.seenEvents.push('pines'); s.pendingEvent = 'pines'; }
    return done;
  },
  calendar(s) {
    const i = Math.floor(s.time / S); const season = (['spring', 'summer', 'autumn', 'winter'] as const)[i % 4]!;
    return { year: 1754 + Math.floor(i / 4), season, t: (s.time % S) / S, label: `${season} ${1754 + Math.floor(i / 4)}` };
  },
  income: () => ({ food: 30, timber: 40, coin: 15 }),
  capacity: () => 250,
  options(s, id) {
    const kind = PLOTS.find((p) => p.id === id)!.kind;
    return Object.values(BUILDINGS).filter((d) => d.kind === kind && s.plots.filter((p) => p.building?.type === d.type).length < d.max)
      .map((d) => ({ type: d.type, cost: d.levels[1].cost, ok: can(s, d.levels[1].cost) }));
  },
  orderWork(s, o) { return (o.at === 'stockade' ? sim.raiseStockade(s) : o.type ? sim.build(s, o.at, o.type) : sim.upgrade(s, o.at)) ? 'started' : false; },
  cancelWork() {},
  build(s, id, type) {
    const c = BUILDINGS[type].levels[1].cost; if (!can(s, c)) return false; pay(s, c);
    plot(s, id).building = { type, level: 1, progress: 0, damaged: false };
    const homes = s.plots.filter((p) => p.building?.type === 'homestead').length;
    if (type === 'homestead' && homes > s.companies.length) s.companies.push({ id: `c${homes}`, name: homes === 2 ? 'The Mill company' : 'The Shore company', captain: homes === 2 ? 'Capt. Mary Hale\'s son' : 'Capt. Amos Pike', veteran: 0 });
    return true;
  },
  upgradeInfo(s, id) { const b = plot(s, id).building; if (!b || b.level === 2) return null; const cost = BUILDINGS[b.type].levels[2].cost; return { cost, ok: can(s, cost) }; },
  upgrade(s, id) { const i = sim.upgradeInfo(s, id); if (!i?.ok) return false; pay(s, i.cost); const b = plot(s, id).building!; b.level = 2; b.progress = 0; return true; },
  repair(s, id) { const b = plot(s, id).building; if (!b) return false; b.damaged = false; return true; },
  pullDown(s, id) { plot(s, id).building = null; return true; },
  stockadeInfo(s) { if (s.stockade.level === 2) return null; const level = (s.stockade.level + 1) as 1 | 2; const cost = { timber: 60 * level }; return { level, cost, ok: can(s, cost) }; },
  raiseStockade(s) { const i = sim.stockadeInfo(s); if (!i?.ok) return false; pay(s, i.cost); s.stockade = { level: i.level, progress: 0 }; return true; },
  choose(s, c) { if (c === 1) s.res.timber += 40; s.pendingEvent = null; },
  readiness(s) {
    const needs = [
      { text: 'Raise a meetinghouse to call the muster', done: s.plots.some((p) => p.building?.type === 'meetinghouse' && p.building.progress >= 1) },
      { text: 'Set a stockade round the village', done: s.stockade.level > 0 && s.stockade.progress >= 1 },
      { text: 'A second homestead for a second company', done: s.companies.length >= 2 },
    ];
    return { ok: needs.every((n) => n.done), needs, raid: 'a small band', forced: s.time > S * 17 };
  },
  battleMods: () => ({ accuracy: 1, reload: 1, resolve: 1, melee: 1, rearCover: 1, stockade: 1, swivel: false, raidScale: 1 }),
  newBattle(s, pl) {
    return { time: 0, seed: s.seed, rng: s.seed, raidWill: 100, burned: [], wave: 0, waves: 3, over: null, events: [], mods: sim.battleMods(s),
      companies: s.companies.map((c) => ({ id: c.id, name: c.name, lane: pl[c.id] ?? 'road', post: 'forward' as const, men: 18, maxMen: 20, resolve: 90, loaded: 1, holding: false, status: 'line' as const, ...POSTS[pl[c.id] ?? 'road'].forward })),
      bands: (['wall', 'road', 'woods'] as const).map((l) => ({ id: `b-${l}`, kind: 'wabanaki' as const, lane: l, men: 14, maxMen: 14, resolve: 80, loaded: 1, status: 'waiting' as const, x: POSTS[l].forward.x, z: -50 })) };
  },
  tickBattle(b: BattleState, dt) {
    if (b.over) return;
    b.time += dt;
    if (b.wave === 0 && b.time > 1) { b.wave = 1; b.events.push({ t: 'wave', n: 1, text: 'A band comes down the road.' }); }
    for (const x of b.bands) { x.status = 'advancing'; x.z = Math.min(-24, x.z + dt * 2); }
    for (const c of b.companies) {
      c.loaded = Math.min(1, c.loaded + dt / 6);
      if (c.loaded >= 1 && !c.holding && b.time > 3) { c.loaded = 0; b.raidWill -= 2; b.events.push({ t: 'fire', side: 'town', from: c.id, to: `b-${c.lane}`, shots: c.men, volley: false }); }
    }
    b.raidWill = Math.max(0, b.raidWill - dt * 0.4);
    if (b.raidWill <= 0) b.over = { won: true, reason: 'The raiders gave up and went north.' };
  },
  canOrder(b, id, o) {
    const c = b.companies.find((x) => x.id === id)!;
    if (o === 'volley' && c.loaded < 1) return { ok: false, why: 'Still loading.' };
    if (o === 'advance' && c.post !== 'rear') return { ok: false, why: 'Already forward.' };
    return { ok: true };
  },
  order(b, id, o) {
    if (!sim.canOrder(b, id, o).ok) return false;
    const c = b.companies.find((x) => x.id === id)!;
    if (o === 'hold') c.holding = !c.holding;
    if (o === 'volley') { c.loaded = 0; c.holding = false; b.raidWill = Math.max(0, b.raidWill - 40 * sim.volleyQuality(b, id)); b.events.push({ t: 'fire', side: 'town', from: id, to: `b-${c.lane}`, shots: c.men, volley: true }); }
    if (o === 'fallback') { c.post = 'rear'; Object.assign(c, POSTS[c.lane].rear); }
    if (o === 'advance') { c.post = 'forward'; Object.assign(c, POSTS[c.lane].forward); }
    return true;
  },
  volleyQuality: (b) => Math.min(0.5, 0.05 + b.time / 40),
  finishBattle(s, b) { if (b.over?.won) s.phase = 'won'; else { s.phase = 'growing'; s.raidsLost++; } },
  save: (s) => JSON.stringify(s),
  load(j) { try { const s = JSON.parse(j); return s.version === 1 ? s : null; } catch { return null; } },
};
