/**
 * The city itself: bettering buildings, the three great works, what the town wants as it grows, the town buildings' own
 * work (meeting house, tavern, print shop, warehouse, lighthouse), where a building suits, and what is learned from
 * places and deeds. Saved state is g.x.city.
 */
import type { Aim, Building, BuildingType, Can, CityApi, Deed, Fares, Game, Goal, P, Stores } from '../types';
import { BUILDINGS, CITY, LEVELS, LOOT, type Level } from './balance';
import { sendHands } from './build';
import { reveal } from './fog';
import { openTile } from './path';
import { resById } from './res';
import { rand } from './rng';
import { afford, asG, count, dist, fx, mid, note, pay, pop, townCompanies, working, type G } from './state';
import { newVillager } from './villagers';
import { APPROACHES, HOME } from './world';

export interface CityState {
  rumour: number; parcel: number; settle: number;
  /** attacks whose outcome the warehouse has already answered */
  raids: number;
  deeds: string[];
  /** needs unmet at the last look */
  unmet: number;
}
export const newCityState = (): CityState => ({ rumour: 200, parcel: CITY.parcel, settle: CITY.settlers, raids: 0, deeds: [], unmet: 0 });
const st = (g: G): CityState => (g.x as unknown as { city: CityState }).city;

export const levelOf = (b: Building): number => b.level ?? 0;
/** the highest level among the standing ones of a type, -1 when there is none */
export function best(g: G, type: BuildingType): number {
  let n = -1;
  for (const b of g.buildings) if (b.type === type && working(b)) n = Math.max(n, levelOf(b));
  return n;
}
export const deed = (g: G, id: string): boolean => st(g)?.deeds.includes(id) ?? false;

// ---------------------------------------------------------------- learned from places and deeds

const guided = (g: G, n: string) => !!(g.x.nations.of as Record<string, { guided: boolean }> | undefined)?.[n]?.guided;
const finished = (g: G, t: string) => (g.x.tasks.done as Record<string, number> | undefined)?.[t] !== undefined;
const held = (g: G, id: string) => g.places.some((p) => p.id === id && (p.taken || p.holder === 'town'));

const DEEDS: { id: string; name: string; does: string; how: string; when(g: G): boolean }[] = [
  { id: 'paths', name: 'Short paths', does: 'Villagers walk a tenth faster.', how: 'Win a guide from the Massachusett town.', when: (g) => guided(g, 'massachusett') },
  { id: 'hunting', name: 'Good hunting ground', does: 'Hunters bring in a quarter more.', how: 'Win a guide from the Nipmuc town.', when: (g) => guided(g, 'nipmuc') },
  { id: 'lookouts', name: 'High lookouts', does: 'Companies see farther.', how: 'Win a guide from the Mohican town.', when: (g) => guided(g, 'mohican') },
  { id: 'carrying', name: 'Carrying places', does: 'Trade wagons travel a fifth faster.', how: 'Win a guide from the Mohawk town.', when: (g) => guided(g, 'mohawk') },
  { id: 'runners', name: 'Runners', does: 'Word of an attack comes much sooner.', how: 'Win a guide from the Oneida town.', when: (g) => guided(g, 'oneida') },
  { id: 'fortstores', name: 'Fort stores', does: 'A little powder comes in by itself.', how: 'Take Ticonderoga.', when: (g) => held(g, 'ticonderoga') },
  { id: 'pilots', name: 'Harbour pilots', does: 'Ships are lost less often.', how: 'Take Castle Island.', when: (g) => held(g, 'castle') },
  { id: 'millrace', name: 'The mill race', does: 'Timber is cut a tenth faster.', how: 'Mend the broken mill.', when: (g) => finished(g, 'mill') },
  { id: 'survey', name: 'A true survey', does: 'Bettering buildings costs less.', how: 'Finish the survey.', when: (g) => finished(g, 'survey') },
  { id: 'beacon', name: 'The beacon', does: 'Ships are lost less often.', how: 'Light the beacon.', when: (g) => finished(g, 'beacon') },
  { id: 'seed', name: 'New seed', does: 'Corn fields give a tenth more.', how: 'Help the farm.', when: (g) => finished(g, 'farm') },
  { id: 'stone', name: 'Dressed stone', does: 'Bettering buildings goes faster.', how: 'Bring the granite home.', when: (g) => finished(g, 'granite') },
];
export function deeds(game: Game): Deed[] {
  const g = asG(game);
  return DEEDS.map((d) => ({ id: d.id, name: d.name, does: d.does, how: d.how, got: deed(g, d.id) }));
}

// ---------------------------------------------------------------- bettering

const NO = (why: string): Can => ({ ok: false, why });
const OK: Can = { ok: true, why: '' };

function costOf(g: G, l: Level): Partial<Stores> {
  if (!deed(g, 'survey')) return { ...l.cost };
  return Object.fromEntries(Object.entries(l.cost).map(([k, n]) => [k, Math.round(n * 0.85)]));
}
const nextLevel = (b: Building) => levelOf(b) + 1;

export function upgradeInfo(game: Game, id: number): ReturnType<CityApi['upgradeInfo']> {
  const g = asG(game);
  const b = g.buildings.find((q) => q.id === id);
  if (!b || !working(b) || g.age < 3) return null;
  const to = nextLevel(b);
  const l = LEVELS[b.type]?.[to - 1];
  if (!l) return null;
  const cost = costOf(g, l);
  let can = OK;
  if (b.upgrading !== undefined) can = NO('The work is under way.');
  else if (!afford(g, cost)) can = NO(`Not enough ${(Object.keys(cost) as (keyof Stores)[]).filter((k) => g.stores[k] < cost[k]!).join(' and ')}.`);
  return { name: l.name, does: l.does, level: to, cost, can };
}

export function upgrade(game: Game, id: number): Can {
  const g = asG(game);
  const info = upgradeInfo(g, id);
  if (!info) return NO('Nothing more to do here.');
  if (g.phase !== 'play' || !info.can.ok) return info.can;
  pay(g, info.cost);
  const b = g.buildings.find((q) => q.id === id)!;
  b.upgrading = 0;
  sendHands(g, mid(b), 2, { do: 'build', at: b.id });
  g.rev++;
  return OK;
}

/** hammering at a site being raised; called by the villager at work on it */
export function raiseWork(g: G, b: Building, dt: number): void {
  const l = LEVELS[b.type]![nextLevel(b) - 1];
  b.upgrading = b.upgrading! + (dt * (deed(g, 'stone') ? 1.25 : 1)) / l.work;
  if (b.upgrading < 1) return;
  b.level = nextLevel(b);
  delete b.upgrading;
  // a shabby house made sound holds as many as a new one
  if (b.type === 'house') delete b.old;
  b.maxHp = Math.round(b.maxHp * 1.25); b.hp = b.maxHp;
  g.rev++;
  const m = mid(b);
  fx(g, { t: 'done', x: m.x, y: m.y, type: b.type });
  note(g, `${BUILDINGS[b.type].name}: ${l.name.toLowerCase()}.`, 'good', m);
}

// ---------------------------------------------------------------- where it suits

const within = (g: G, c: P, types: BuildingType[], r: number) => g.buildings.filter((b) => types.includes(b.type) && working(b) && dist(c, mid(b)) <= r).length;
const RULES: Partial<Record<BuildingType, { near: BuildingType[]; r: number; n: number; why: string }>> = {
  smithy: { near: ['wharf', 'longwharf'], r: CITY.siting.wharf, n: 1, why: 'near a wharf' },
  tavern: { near: ['wharf', 'longwharf'], r: CITY.siting.wharf, n: 1, why: 'near a wharf' },
  warehouse: { near: ['wharf', 'longwharf'], r: CITY.siting.wharf, n: 1, why: 'near a wharf' },
  ropewalk: { near: ['wharf', 'longwharf', 'shipyard'], r: CITY.siting.wharf, n: 1, why: 'near a wharf' },
  printshop: { near: ['centre', 'market'], r: CITY.siting.market, n: 1, why: 'near the town house or market' },
  meetinghouse: { near: ['house'], r: CITY.siting.meeting, n: 3, why: 'among the houses' },
  house: { near: ['meetinghouse'], r: CITY.siting.meeting, n: 1, why: 'near the meeting house' },
  well: { near: ['house'], r: 10, n: 3, why: 'among the houses' },
};
export function siting(game: Game, type: BuildingType, x: number, y: number): { good: boolean; why: string } | null {
  const g = asG(game);
  const rule = RULES[type];
  if (!rule || g.age < 3 || (type === 'house' && !count(g, 'meetinghouse'))) return null;
  const size = BUILDINGS[type].size;
  const good = within(g, { x: x + size / 2, y: y + size / 2 }, rule.near, rule.r) >= rule.n;
  return { good, why: `${good ? 'Well placed' : 'Better'} ${rule.why}.` };
}
/** one that stands well does its work a quarter better */
const suits = (g: G, b: Building) => siting(g, b.type, b.x, b.y)?.good === true;
export function placedWell(g: G, type: BuildingType): number {
  return g.buildings.some((b) => b.type === type && working(b) && suits(g, b)) ? 1.25 : 1;
}

// ---------------------------------------------------------------- how the town fares

/** corn, fish, the hunt, the bushes and what the wagons and boats bring: each a kind of its own */
function foods(g: G): number {
  const kinds = new Set<string>();
  if (count(g, 'field')) kinds.add('field');
  if (count(g, 'wharf')) kinds.add('wharf');
  if (g.routes.some((r) => r.to === 'massachusett' || r.to === 'springfield' || r.to === 'banks' || r.to === 'oneida' || r.to === 'mohican')) kinds.add('brought');
  for (const v of g.villagers) {
    const j = v.job.do === 'gather' ? v.job : v.then?.do === 'gather' ? v.then : null;
    if (!j || j.store !== 'food') continue;
    if (j.at !== undefined) continue;
    else if (j.res !== undefined) kinds.add(resById(g, j.res)?.kind ?? '');
  }
  kinds.delete('');
  return kinds.size;
}
const water = (g: G) => g.buildings.reduce((a, b) => a + (b.type === 'well' && working(b) ? 30 + 10 * levelOf(b) + (suits(g, b) ? 10 : 0) : 0), 0);

interface Need { id: string; from: number; text: string; want: string; build: BuildingType | null; met(g: G): boolean; better?(g: G): number | null }
/** in the order the town wants them */
const NEEDS: Need[] = [
  { id: 'room', from: 10, text: 'Room to grow', want: 'It wants room: build a house.', build: 'house', met: (g) => { const p = pop(g); return p.max >= 80 || p.max - p.now >= 2; }, better: (g) => g.buildings.find((b) => b.type === 'house' && b.old)?.id ?? null },
  { id: 'water', from: 16, text: 'Clean water', want: 'It wants clean water: dig a well.', build: 'well', met: (g) => water(g) >= g.villagers.length, better: (g) => g.buildings.find((b) => b.type === 'well' && levelOf(b) < 2)?.id ?? null },
  { id: 'food', from: 14, text: 'More than one kind of food', want: 'Wants more kinds of food: hunt or trade.', build: 'wharf', met: (g) => foods(g) >= (g.villagers.length >= 40 ? 3 : 2) },
  { id: 'wood', from: 22, text: 'Firewood', want: 'It wants firewood: build a lumber yard.', build: 'mill', met: (g) => count(g, 'mill') * 30 + Math.max(0, best(g, 'mill')) * 20 >= g.villagers.length },
  { id: 'watch', from: 24, text: 'A night watch', want: 'It wants a watch: a blockhouse or two.', build: 'tower', met: (g) => count(g, 'tower') + 2 * count(g, 'garrison') + townCompanies(g).length >= Math.ceil(g.villagers.length / 14) },
  { id: 'meeting', from: 28, text: 'A place to meet', want: 'It wants a meeting house.', build: 'meetinghouse', met: (g) => best(g, 'meetinghouse') >= 0 },
  { id: 'news', from: 36, text: 'News', want: 'It wants news: open a tavern.', build: 'tavern', met: (g) => best(g, 'tavern') >= 0 },
  { id: 'stores', from: 42, text: 'Safe stores', want: 'It wants a warehouse.', build: 'warehouse', met: (g) => best(g, 'warehouse') >= 0 },
  { id: 'letters', from: 50, text: 'A press of its own', want: 'It wants a print shop.', build: 'printshop', met: (g) => best(g, 'printshop') >= 0 },
  { id: 'brick', from: 56, text: 'Brick streets', want: 'It wants brick houses.', build: null, met: (g) => g.buildings.filter((b) => b.type === 'house' && levelOf(b) === 2).length >= 6, better: (g) => g.buildings.find((b) => b.type === 'house' && working(b) && levelOf(b) < 2)?.id ?? null },
  { id: 'market', from: 62, text: 'A market hall', want: 'It wants a market hall.', build: 'market', met: (g) => best(g, 'market') >= 0 },
];

export function fares(game: Game): Fares {
  const g = asG(game);
  const size = g.villagers.length;
  const asked = g.age < 3 ? [] : NEEDS.filter((n) => size >= n.from);
  const needs = asked.map((n) => ({ id: n.id, text: n.text, met: n.met(g) }));
  const unmet = needs.filter((n) => !n.met).length;
  const line = !unmet ? 'The town thrives.' : unmet === 1 ? 'The town does well.' : unmet <= 3 ? 'The town goes short.' : 'The town is restless.';
  const first = asked.find((_, i) => !needs[i].met);
  if (!first) return { line, want: null, needs };
  const up = first.better?.(g) ?? null;
  const build = first.build && (count(g, first.build) < (BUILDINGS[first.build].max ?? 99)) ? first.build : null;
  return { line, want: { text: first.want, build: up !== null && first.id !== 'room' ? null : build, upgrade: up }, needs };
}

// ---------------------------------------------------------------- the town's own work

function approachName(at: P): string {
  return [...APPROACHES].sort((a, b) => dist(a.at, at) - dist(b.at, at))[0].name;
}

function tavern(g: G): void {
  const l = best(g, 'tavern');
  const s = st(g);
  if (l < 0) return;
  const a = g.attack;
  if (a && !a.warned && a.at > a.warn && a.warn < 120) {
    a.warn = 120;
    if (a.at <= a.warn) note(g, `Talk at the tavern: trouble is coming by the ${approachName(a.from)}.`, 'plain', a.from);
  }
  if (--s.rumour > 0) return;
  s.rumour = Math.round(CITY.rumour[l] / placedWell(g, 'tavern'));
  // somewhere out there, in the country west of the harbour
  const at = { x: 20 + rand(g) * 90, y: 20 + rand(g) * 120 };
  reveal(g, at, 9 + 2 * l);
  const n = 30 + 25 * l;
  const what = (['coin', 'food', 'timber'] as const)[Math.floor(rand(g) * 3)];
  g.stores[what] += n;
  note(g, `A rumour at the tavern proves good: ${n} ${what}.`, 'good', at);
}

function press(g: G): void {
  const l = best(g, 'printshop');
  const s = st(g);
  if (l < 0 || --s.parcel > 0) return;
  s.parcel = CITY.parcel;
  const k = (1 + 0.6 * l) * placedWell(g, 'printshop');
  const food = Math.round(70 * k), timber = Math.round(60 * k);
  g.stores.food += food; g.stores.timber += timber;
  if (g.age === 4) g.stores.powder += Math.round(8 * k);
  note(g, `Carts come in from the country: ${food} food and ${timber} timber.`, 'good', HOME);
}

/** what a raid carried off is partly still in the warehouse */
function warehouse(g: G): void {
  const s = st(g);
  if (g.x.raidLog.length <= s.raids) { s.raids = g.x.raidLog.length; return; }
  const lost = !g.x.raidLog[g.x.raidLog.length - 1].won;
  s.raids = g.x.raidLog.length;
  const l = best(g, 'warehouse');
  if (!lost || l < 0) return;
  const keep = Math.min(0.9, CITY.keep[l] * placedWell(g, 'warehouse'));
  for (const k of ['food', 'timber', 'coin', 'powder'] as const) g.stores[k] += ((g.stores[k] * LOOT) / (1 - LOOT)) * keep;
  note(g, 'The warehouse held: much was saved.', 'good');
}

function settle(g: G, unmet: number): void {
  const s = st(g);
  if (unmet > 1 || g.villagers.length < 14) return;
  s.settle -= 1 + 0.3 * Math.max(0, best(g, 'meetinghouse'));
  if (s.settle > 0) return;
  s.settle = CITY.settlers;
  const p = pop(g);
  if (p.now >= p.max) return;
  const v = newVillager(g, openTile(g, 104, 92));
  g.villagers.push(v);
  g.rev++;
  fx(g, { t: 'born', x: v.x, y: v.y });
  note(g, 'A newcomer walks in to settle.', 'good', v);
}

/** every fixed step; the work is done once a second */
export function stepCity(g: G, _dt: number): void {
  if (g.x.tick % 10) return;
  const s = st(g);
  for (const d of DEEDS) {
    if (!s.deeds.includes(d.id) && d.when(g)) { s.deeds.push(d.id); note(g, `${d.name}: ${d.does}`, 'good'); }
  }
  if (g.age < 3) return;
  const f = fares(g);
  s.unmet = f.needs.filter((n) => !n.met).length;
  const share = f.needs.length ? 1 - s.unmet / f.needs.length : 0;
  g.stores.coin += g.villagers.length * CITY.content * share * share;
  for (const b of g.buildings) if (b.type === 'house' && levelOf(b) === 2 && working(b)) g.stores.coin += CITY.rent * (suits(g, b) ? 1.25 : 1);
  if (best(g, 'centre') === 2) g.stores.coin += CITY.dues;
  g.stores.coin += CITY.stalls * (Math.max(0, best(g, 'market') - 2) + Math.max(0, best(g, 'lighthouse') - 2));
  if (deed(g, 'fortstores')) g.stores.powder += 0.05;
  const lamp = g.buildings.find((b) => b.type === 'lighthouse' && working(b) && levelOf(b) > 0);
  if (lamp) reveal(g, mid(lamp), 22 + 6 * levelOf(lamp));
  if (deed(g, 'lookouts')) for (const c of townCompanies(g)) reveal(g, c, 13);
  const a = g.attack;
  if (deed(g, 'runners') && a && !a.warned && a.at > a.warn && a.warn < 150) a.warn = 150;
  const bell = g.buildings.find((b) => b.type === 'meetinghouse' && working(b) && levelOf(b) === 2);
  if (bell) for (const c of townCompanies(g)) if (dist(c, mid(bell)) < 14) c.resolve = Math.min(100, c.resolve + 0.6);
  tavern(g);
  press(g);
  warehouse(g);
  settle(g, s.unmet);
}

// ---------------------------------------------------------------- what to say

const GREAT: BuildingType[] = ['longwharf', 'market', 'lighthouse'];
export function cityGoal(g: G): Goal | null {
  if (g.age < 3) return null;
  const want = fares(g).want;
  if (want?.build && afford(g, BUILDINGS[want.build].cost) && count(g, want.build) < (BUILDINGS[want.build].max ?? 99)) {
    return { id: `build-${want.build}`, text: `The town wants a ${BUILDINGS[want.build].name.toLowerCase()}`, lead: { open: 'build', type: want.build } };
  }
  if (want?.upgrade != null && upgradeInfo(g, want.upgrade)?.can.ok) return { id: 'better', text: 'Better a building for the town', lead: { open: 'select', id: want.upgrade } };
  const great = g.buildings.find((b) => GREAT.includes(b.type) && upgradeInfo(g, b.id)?.can.ok);
  return great ? { id: 'great', text: `Carry on the ${BUILDINGS[great.type].name}`, lead: { open: 'select', id: great.id } } : null;
}

export function cityAims(g: G): Aim[] {
  if (g.age < 3) return [];
  const out: Aim[] = [];
  const want = fares(g).want;
  if (want) out.push({ id: 'city-want', text: want.text, place: null, done: false });
  const great = g.buildings.find((b) => GREAT.includes(b.type) && working(b) && levelOf(b) < LEVELS[b.type]!.length);
  if (great) out.push({ id: `great-${great.type}`, text: `${BUILDINGS[great.type].name}: ${LEVELS[great.type]![levelOf(great)].name.toLowerCase()}`, place: null, done: false });
  return out;
}

export const cityApi: CityApi = { upgradeInfo, upgrade, fares, deeds, siting };
