/**
 * Side tasks and finds in the country round about. Each is offered by a note with a place to look at, is done by a
 * company going there (and now and then by paying, escorting or coming home), and leaves something behind that can be
 * seen or used. Saved state is g.x.tasks; wagons and riders that mark a find are in Game.carts.
 */
import type { Aim, BuildingType, Goal, P, PlaceAct, PlaceId, Stores, Target } from '../types';
import { BUILDINGS } from './balance';
import { suggest } from './build';
import { reveal } from './fog';
import { openTile, reshape } from './path';
import { removeRes, resIn } from './res';
import { afford, dist, fx, idx, inMap, newId, note, pay, pop, townCompanies, type C, type G } from './state';
import { follow, newCart } from './trade';
import { newVillager } from './villagers';

export interface Step {
  at: P | 'home';
  /** seconds a company must be there */
  hold: number;
  say: string;
  cost?: Partial<Stores>;
  /** something comes along behind the company and must be kept close: it stops when left behind */
  haul?: 'wagon' | 'sledge' | 'rider';
}
export interface Task { id: string; title: string; offer: string; steps: Step[]; reward: string; give(g: G, at: P): void }

const add = (g: G, s: Partial<Stores>) => { for (const k of Object.keys(s) as (keyof Stores)[]) g.stores[k] += s[k]!; };
const HOME_AT: P = { x: 112.5, y: 96.5 };

function stand(g: G, type: BuildingType, at: P): void {
  const size = BUILDINGS[type].size;
  // the nearest clear ground to the spot
  for (let r = 0; r < 8; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = Math.floor(at.x) + dx, y = Math.floor(at.y) + dy;
        let ok = true;
        for (let j = y; j < y + size && ok; j++) {
          for (let i = x; i < x + size; i++) {
            const t = inMap(i, j) ? g.terrain[idx(i, j)] : 'water';
            if (t === 'water' || t === 'stream' || t === 'ford' || t === 'bridge' || t === 'dirt' || t === 'marsh' || g.buildings.some((b) => i >= b.x && i < b.x + b.size && j >= b.y && j < b.y + b.size)) ok = false;
          }
        }
        if (!ok) continue;
        for (const q of resIn(g, x, y, x + size - 1, y + size - 1)) if (q.x >= x && q.x < x + size && q.y >= y && q.y < y + size) removeRes(g, q);
        const hp = BUILDINGS[type].hp;
        g.buildings.push({ id: newId(g), type, x, y, size, hp, maxHp: hp, built: 1, waiting: false, fire: 0, ruin: false, queue: [], inside: 0, reload: 0 });
        reshape(g);
        fx(g, { t: 'done', x: x + size / 2, y: y + size / 2, type });
        return;
      }
    }
  }
}

function join(g: G, n: number): void {
  for (let i = 0; i < n && pop(g).now < pop(g).max; i++) {
    const v = newVillager(g, openTile(g, 111 + i, 97));
    g.villagers.push(v);
    fx(g, { t: 'born', x: v.x, y: v.y });
  }
  g.rev++;
}

export const TASKS: Task[] = [
  {
    id: 'mill', title: 'The broken mill', offer: 'A mill stands broken up the river.',
    steps: [
      { at: { x: 76.5, y: 110.5 }, hold: 80, say: 'Clear the mill race.' },
      { at: { x: 76.5, y: 110.5 }, hold: 60, say: 'Hang a new wheel. It needs timber.', cost: { timber: 90 } },
      { at: 'home', hold: 0, say: 'Bring the miller\'s word home.' },
    ],
    reward: 'A lumber yard stands there, and 120 timber comes down.',
    give: (g) => { stand(g, 'mill', { x: 76, y: 110 }); add(g, { timber: 120 }); },
  },
  {
    id: 'wreck', title: 'The wreck on the shore', offer: 'A vessel has broken up on the south shore.',
    steps: [
      { at: { x: 100.5, y: 138.5 }, hold: 50, say: 'Get the cargo above the tide.' },
      { at: 'home', hold: 10, say: 'Bring the first wagon home.', haul: 'wagon' },
      { at: { x: 100.5, y: 138.5 }, hold: 30, say: 'Go back for the rest.' },
    ],
    reward: '150 timber, 60 coin and 20 powder.',
    give: (g) => add(g, { timber: 150, coin: 60, powder: 20 }),
  },
  {
    id: 'cache', title: 'Three marked trees', offer: 'A dying trapper spoke of something buried by marked trees.',
    steps: [
      { at: { x: 98.5, y: 60.5 }, hold: 25, say: 'Find the first marked tree.' },
      { at: { x: 82.5, y: 52.5 }, hold: 25, say: 'The second stands further west.' },
      { at: { x: 96.5, y: 40.5 }, hold: 45, say: 'The third is to the north. Dig there.' },
    ],
    reward: '140 coin and 40 powder.',
    give: (g) => add(g, { coin: 140, powder: 40 }),
  },
  {
    id: 'lick', title: 'The deer country', offer: 'Hunters speak of rich deer country to the south-west.',
    steps: [
      { at: { x: 88.5, y: 124.5 }, hold: 70, say: 'Find the salt lick.' },
      { at: { x: 104.5, y: 118.5 }, hold: 60, say: 'Drive the herds toward town.' },
    ],
    reward: 'The deer near home have far more meat in them, and 100 food.',
    give: (g) => {
      for (const r of resIn(g, 70, 60, 135, 140)) if (r.kind === 'deer' && dist(r, HOME_AT) <= 45) r.left += 250;
      add(g, { food: 100 });
    },
  },
  {
    id: 'wagon', title: 'The stranded wagon', offer: 'A wagon is stuck on the post road, far west.',
    steps: [
      { at: { x: 52.5, y: 91.5 }, hold: 50, say: 'Dig the wagon out.' },
      { at: 'home', hold: 0, say: 'Bring it home. It stops if you leave it behind.', haul: 'wagon' },
    ],
    reward: '150 coin, and one more trade route.',
    give: (g) => { add(g, { coin: 150 }); g.x.trade.extra = ((g.x.trade.extra as number) ?? 0) + 1; },
  },
  {
    id: 'clay', title: 'The clay bank', offer: 'There is said to be good clay beyond the south woods.',
    steps: [
      { at: { x: 100.5, y: 122.5 }, hold: 90, say: 'Open the clay bank.' },
      { at: 'home', hold: 0, say: 'Bring the first load to town.', haul: 'wagon' },
    ],
    reward: 'Brick: every house stands far stouter.',
    give: (g) => {
      for (const b of g.buildings) if (b.type === 'house' || b.type === 'centre') { b.maxHp += 100; b.hp += 100; }
      add(g, { coin: 60 });
    },
  },
  {
    id: 'beacon', title: 'A beacon on the hill', offer: 'A beacon on the north-west hill would see trouble early.',
    steps: [
      { at: { x: 96.5, y: 60.5 }, hold: 60, say: 'Clear the hilltop.' },
      { at: { x: 96.5, y: 60.5 }, hold: 80, say: 'Raise the beacon. It needs timber.', cost: { timber: 80 } },
    ],
    reward: 'A blockhouse stands on the hill and attacks are seen sooner.',
    give: (g) => { stand(g, 'tower', { x: 96, y: 60 }); reveal(g, { x: 96, y: 60 }, 20); },
  },
  {
    id: 'guide', title: 'The guide', offer: 'A hunter to the north-west knows the country.',
    steps: [
      { at: { x: 68.5, y: 74.5 }, hold: 40, say: 'Find his camp.' },
      { at: { x: 68.5, y: 74.5 }, hold: 30, say: 'He asks food for his winter.', cost: { food: 100 } },
      { at: { x: 55.5, y: 55.5 }, hold: 60, say: 'Follow him to the high ground.' },
    ],
    reward: 'A great stretch of the north-west is on your chart.',
    give: (g) => { reveal(g, { x: 45, y: 45 }, 32); reveal(g, { x: 30, y: 28 }, 20); },
  },
  {
    id: 'farm', title: 'The sick farm', offer: 'A farm to the south-west has fever and no harvest.',
    steps: [
      { at: { x: 74.5, y: 126.5 }, hold: 30, say: 'Carry them food.', cost: { food: 120 } },
      { at: { x: 74.5, y: 126.5 }, hold: 80, say: 'Stay while they mend.' },
      { at: 'home', hold: 0, say: 'See them safe to town.', haul: 'wagon' },
    ],
    reward: 'Three of them settle in town, and a field is planted.',
    give: (g) => {
      const at = suggest(g, 'field');
      if (at) stand(g, 'field', at); else add(g, { food: 150 });
      join(g, 3);
    },
  },
  {
    id: 'party', title: 'The lost party', offer: 'Surveyors went west and have not come back.',
    steps: [
      { at: { x: 70.5, y: 84.5 }, hold: 25, say: 'Ask after them on the north trail.' },
      { at: { x: 44.5, y: 120.5 }, hold: 40, say: 'Their fire was seen in the far south-west.' },
      { at: 'home', hold: 0, say: 'Lead them home.', haul: 'rider' },
    ],
    reward: 'Four of them stay in Boston, with their pay: 80 coin.',
    give: (g) => { join(g, 4); add(g, { coin: 80 }); },
  },
  {
    id: 'granite', title: 'The granite ledge', offer: 'There is granite in the northern hills.',
    steps: [
      { at: { x: 74.5, y: 44.5 }, hold: 80, say: 'Split the first block.' },
      { at: 'home', hold: 0, say: 'Haul it home by sledge. Stay with it.', haul: 'sledge' },
    ],
    reward: 'Stone footings: the town house and the stockade take far more.',
    give: (g) => {
      for (const b of g.buildings) if (b.type === 'centre') { b.maxHp += 400; b.hp += 400; }
      if (g.ring) {
        for (const p of g.ring.pieces) { p.maxHp *= 1.25; p.hp *= 1.25; }
        g.ring.maxHp *= 1.25; g.ring.hp *= 1.25;
      }
    },
  },
  {
    id: 'survey', title: 'The survey', offer: 'The town wants three hills measured.',
    steps: [
      { at: { x: 74.5, y: 40.5 }, hold: 40, say: 'Measure the north hill.' },
      { at: { x: 46.5, y: 52.5 }, hold: 40, say: 'Now the western hill.' },
      { at: { x: 42.5, y: 118.5 }, hold: 40, say: 'Last, the southern hill.' },
    ],
    reward: '180 coin, and the hills are on your chart.',
    give: (g) => { add(g, { coin: 180 }); for (const p of [{ x: 74, y: 40 }, { x: 46, y: 52 }, { x: 42, y: 118 }]) reveal(g, p, 16); },
  },
];

/** no more than this many open at once; the first comes after `first` seconds, then one every `gap` */
export const OFFER = { most: 3, first: 120, gap: 420, reach: 3.5, keep: 6 };

export interface Open { step: number; t: number; paid: boolean; told: boolean; cart: number }
export interface TasksState {
  open?: Record<string, Open>;
  done?: Record<string, number>;
  /** the next to be offered, and when */
  next?: number; at?: number;
  [key: string]: unknown;
}
export const newTasksState = (): TasksState => ({});

function ready(g: G): Required<TasksState> {
  const s = g.x.tasks as Required<TasksState>;
  if (!s.open) { s.open = {}; s.done = {}; s.next = 0; s.at = g.time + OFFER.first; }
  return s;
}

export const spotOf = (g: G, step: Step): P => (step.at === 'home' ? HOME_AT : openTile(g, Math.floor(step.at.x), Math.floor(step.at.y)));

/** where a task now points, and what it asks; null when it is not open */
export function current(g: G, id: string): { at: P; say: string; step: number; of: number } | null {
  const o = (g.x.tasks as TasksState).open?.[id];
  if (!o) return null;
  const t = TASKS.find((q) => q.id === id)!;
  return { at: spotOf(g, t.steps[o.step]), say: t.steps[o.step].say, step: o.step, of: t.steps.length };
}

function offerNext(g: G, s: Required<TasksState>): void {
  const t = TASKS[s.next++];
  s.at = g.time + OFFER.gap;
  s.open[t.id] = { step: 0, t: 0, paid: false, told: false, cart: 0 };
  note(g, `${t.offer} ${t.steps[0].say}`, 'plain', spotOf(g, t.steps[0]));
}

function begin(g: G, t: Task, o: Open, from: P): void {
  const step = t.steps[o.step];
  if (step.haul) {
    const c = newCart(g, step.haul, openTile(g, Math.floor(from.x), Math.floor(from.y)), [], `${t.title}. ${step.say}`);
    o.cart = c.id;
  }
  note(g, `${t.title}: ${step.say}`, 'plain', spotOf(g, step));
}

function drop(g: G, o: Open): void {
  const i = g.carts.findIndex((c) => c.id === o.cart);
  if (i >= 0) g.carts.splice(i, 1);
  o.cart = 0;
}

const there = (g: G, p: P, r: number): C | undefined => townCompanies(g).find((c) => c.reform <= 0 && c.men >= 1 && dist(c, p) <= r);

/** what is hauled comes along the ground the nearest company has walked, and stands when left behind */
function pull(g: G, o: Open, step: Step, dt: number): void {
  const c = g.carts.find((q) => q.id === o.cart);
  if (!c) return;
  const escort = townCompanies(g).filter((q) => q.reform <= 0 && q.men >= 1).sort((a, b) => dist(a, c) - dist(b, c))[0];
  if (!escort) return;
  const last = c.path[c.path.length - 1] ?? c;
  // a company that has gone far off leaves no track to follow
  if (dist(escort, last) > OFFER.keep) return;
  if (dist(escort, last) >= 1) c.path.push({ x: escort.x, y: escort.y });
  if (dist(escort, c) <= 1.2) return;
  follow(c, c.path, (step.haul === 'sledge' ? 1 : 1.5) * dt);
}

/** every fixed step of dt seconds */
export function stepTasks(g: G, dt: number): void {
  const s = ready(g);
  if (s.next < TASKS.length && g.time >= s.at && Object.keys(s.open).length < OFFER.most) offerNext(g, s);
  for (const id in s.open) {
    const t = TASKS.find((q) => q.id === id)!, o = s.open[id];
    const step = t.steps[o.step];
    if (step.haul) pull(g, o, step, dt);
    const spot = spotOf(g, step);
    const cart = step.haul ? g.carts.find((c) => c.id === o.cart) : undefined;
    // what is hauled must itself arrive; otherwise a company must stand there
    const here = step.haul ? !!cart && dist(cart, spot) <= OFFER.keep : !!there(g, spot, OFFER.reach);
    if (!here) continue;
    if (step.cost && !o.paid) {
      if (!afford(g, step.cost)) {
        if (!o.told) { o.told = true; note(g, `${t.title}: it needs ${Object.entries(step.cost).map(([k, n]) => `${n} ${k}`).join(' and ')}.`, 'plain', spot); }
        continue;
      }
      pay(g, step.cost);
      o.paid = true;
    }
    o.t += dt;
    if (o.t < step.hold) continue;
    drop(g, o);
    o.step++; o.t = 0; o.paid = false; o.told = false;
    if (o.step < t.steps.length) { begin(g, t, o, spot); continue; }
    delete s.open[id];
    s.done[id] = g.time;
    t.give(g, spot);
    note(g, `${t.title}: done. ${t.reward}`, 'good', spot);
    // the next is not long in coming
    s.at = Math.min(s.at, g.time + 60);
  }
}

export function tasksActs(_g: G, _id: PlaceId): PlaceAct[] { return []; }
/** null = not an act of this module */
export function tasksDo(_g: G, _id: PlaceId, _act: PlaceAct['id'], _who?: number): string | null { return null; }

export function tasksOrder(_g: G, _who: { kind: string; id: number }, _to: Target): string | null { return null; }
export function tasksGoal(_g: G): Goal | null { return null; }
export function tasksAims(g: G): Aim[] {
  const open = (g.x.tasks as TasksState).open ?? {};
  return Object.keys(open).slice(0, 2).map((id) => ({ id: `task-${id}`, text: TASKS.find((q) => q.id === id)!.title, place: null, done: false }));
}
