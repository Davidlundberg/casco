/** What the town house, garrison and smithy do: training, the bell, study, and the passing of the ages. */
import type { Can, Game, SimApi, Stores } from '../types';
import { ADVANCE, BUILDINGS, CLOSED, COMPANY, OWN_KIND, POP, RATE, STUDY, TECH, TROOPS, VILLAGER } from './balance';
import { EVENTS, STORY } from './cards';
import { CHAPTERS } from './chapters';
import { newCompany } from './companies';
import { best, placedWell } from './city';
import { schedule } from './foes';
import { openTile } from './path';
import { afford, asG, centreOf, fx, has, mid, note, pay, pop, townCompanies, working, type G } from './state';
import { comeOut, divert, newVillager, resume, scarcest, setJob, shelterFor, source } from './villagers';
import { holderIn } from './world';

const NO = (why: string): Can => ({ ok: false, why });
const OK: Can = { ok: true, why: '' };

function short(g: G, cost: Partial<Stores>): string {
  const s = (Object.keys(cost) as (keyof Stores)[]).filter((k) => g.stores[k] < cost[k]!);
  return `Not enough ${s.join(' and ')}.`;
}

export const queuedCompanies = (g: G) => g.buildings.reduce((a, b) => a + b.queue.filter((q) => q.kind === 'company').length, 0);

export function trainCost(game: Game, kind: 'villager' | 'company'): { cost: Partial<Stores>; can: Can } {
  const g = asG(game);
  const cost = kind === 'villager' ? VILLAGER.cost : COMPANY.cost;
  const p = pop(g);
  const need = kind === 'villager' ? 1 : POP.company;
  let can = OK;
  if (kind === 'company' && !has(g, 'garrison')) can = NO('Build a garrison house first.');
  else if (kind === 'company' && townCompanies(g).filter((c) => c.kind !== 'gun').length + queuedCompanies(g) >= COMPANY.max) can = NO('Four companies is all the town can raise.');
  // when no more room can be made, a company still musters: nobody can be sent away to make space for it
  else if (p.now + need > p.max && !(kind === 'company' && (p.max >= POP.cap || g.buildings.filter((b) => b.type === 'house').length >= BUILDINGS.house.max!))) can = NO(p.max >= POP.cap ? 'The town is full.' : 'Build a house first.');
  else if (!afford(g, cost)) can = NO(short(g, cost));
  return { cost: { ...cost }, can };
}

export function train(game: Game, at: number, kind: 'villager' | 'company'): Can {
  const g = asG(game);
  const b = g.buildings.find((q) => q.id === at);
  if (g.phase !== 'play' || !b || !working(b) || b.type !== (kind === 'villager' ? 'centre' : 'garrison')) return NO('Not here.');
  if (b.queue.length >= 5) return NO('The queue is full.');
  const { cost, can } = trainCost(g, kind);
  if (!can.ok) return can;
  pay(g, cost);
  const time = kind === 'villager' ? VILLAGER.time : COMPANY.time;
  b.queue.push({ kind, left: time, total: time });
  return OK;
}

export function stepBuildings(g: G, dt: number): void {
  for (const b of g.buildings) {
    if (b.fire > 0) b.fire = Math.max(0, b.fire - dt / 14);
    if (b.type === 'powdermill' && working(b)) g.stores.powder += RATE.powder * dt;
    const q = b.queue[0];
    if (!q || !working(b)) continue;
    // a bettered town house and the press both hurry things along
    const press = best(g, 'printshop');
    q.left -= dt * (q.kind === 'villager' ? (b.level ? 1.25 : 1) : press < 0 ? 1 : press === 2 ? 1.4 : 1.2);
    if (q.left > 0) continue;
    b.queue.shift();
    const at = openTile(g, b.x + Math.floor(b.size / 2), b.y + b.size);
    if (q.kind === 'villager') {
      const v = newVillager(g, at);
      g.villagers.push(v);
      const job = g.rally === 'auto' ? scarcest(g, v) : source(g, v, g.rally) ?? scarcest(g, v);
      if (job) setJob(v, job);
      if (g.bell) divert(v, { do: 'shelter', at: shelterFor(g, v).id });
      g.rev++;
    } else {
      const c = newCompany(g, 'town', OWN_KIND[g.age], at);
      g.companies.push(c);
      note(g, `${c.name} is mustered.`, 'good', at);
    }
    fx(g, { t: 'born', x: at.x, y: at.y });
  }
}

export function bell(game: Game): void {
  const g = asG(game);
  if (g.phase !== 'play') return;
  g.bell = !g.bell;
  for (const v of g.villagers) {
    if (g.bell) {
      if (v.job.do !== 'shelter') divert(v, { do: 'shelter', at: shelterFor(g, v).id });
      v.fled = false;
    } else if (v.job.do === 'shelter') {
      if (v.pose === 'inside') comeOut(g, v); else resume(v);
    }
  }
  note(g, g.bell ? 'The bell rings. Everyone to shelter.' : 'Back to work.', 'plain', mid(centreOf(g)));
}

/** an age ends when its chapters are done */
export const advanceInfo: SimApi['advanceInfo'] = (game) => {
  const g = asG(game);
  if (g.age === 4) return null;
  const to = (g.age + 1) as 2 | 3 | 4;
  const a = ADVANCE[to];
  const needs = CHAPTERS.filter((d) => d.age === g.age && d.age >= g.startAge).map((d) => ({ text: EVENTS[d.id].title, done: g.chapters.done[d.id] !== undefined }));
  let can = OK;
  if (g.advancing) can = NO('Already under way.');
  else if (needs.some((n) => !n.done)) can = NO(`Still needed: ${needs.find((n) => !n.done)!.text}.`);
  else if (!afford(g, a.cost)) can = NO(short(g, a.cost));
  return { to, name: a.name, year: a.year, cost: { ...a.cost }, needs, can };
};

export function advance(game: Game): Can {
  const g = asG(game);
  const info = advanceInfo(g);
  if (!info) return NO('There is no later age.');
  if (g.phase !== 'play' || !info.can.ok) return info.can;
  pay(g, info.cost);
  const t = ADVANCE[info.to as 2 | 3 | 4].time;
  g.advancing = { left: t, total: t };
  return OK;
}

function ageUp(g: G): void {
  g.age = (g.age + 1) as 2 | 3 | 4;
  g.x.ageAt = g.time;
  const c = centreOf(g);
  c.maxHp += 300; c.hp += 300;
  for (const co of townCompanies(g)) {
    const kind = OWN_KIND[g.age];
    const extra = TROOPS[kind].men - TROOPS[co.kind].men;
    if (extra > 0) { co.kind = kind; co.maxMen += extra; if (co.men >= 1) co.men += extra; }
  }
  for (const p of g.places) if (!p.taken) p.holder = holderIn(p.id, p.kind, g.age);
  g.rev++;
  fx(g, { t: 'age', age: g.age });
  note(g, STORY[`age${g.age}`], 'good', mid(c));
  schedule(g);
}

export function stepProgress(g: G, dt: number): void {
  if (g.advancing) {
    g.advancing.left -= dt;
    if (g.advancing.left <= 0) { g.advancing = null; ageUp(g); }
  }
  if (g.study) {
    if (has(g, 'smithy')) g.study.left -= dt * (best(g, 'smithy') > 0 ? 1.33 : 1) * (placedWell(g, 'smithy') > 1 ? 1.15 : 1);
    if (g.study.left <= 0) {
      const t = TECH.find((q) => q.id === g.study!.id)!;
      g.tech.push(t.id);
      g.study = null;
      if (t.id === 'earthworks' && g.ring) {
        for (const p of g.ring.pieces) if (p.kind === 'gate') { p.maxHp *= 2; p.hp *= 2; }
        g.ring.maxHp = g.ring.pieces.reduce((a, p) => a + p.maxHp, 0);
        g.ring.hp = g.ring.pieces.reduce((a, p) => a + p.hp, 0);
      }
      if (t.id === 'logwall' && g.ring) {
        for (const p of g.ring.pieces) { p.maxHp *= STUDY.logwall; p.hp *= STUDY.logwall; }
        g.ring.maxHp *= STUDY.logwall; g.ring.hp *= STUDY.logwall;
      }
      if (t.id === 'clapboards') for (const b of g.buildings) if (b.type === 'house') { b.maxHp += 80; if (working(b)) b.hp += 80; }
      g.rev++;
      note(g, `${t.name}: done.`, 'good');
    }
  }
}

export function techCan(game: Game, id: string): Can {
  const g = asG(game);
  const t = TECH.find((q) => q.id === id);
  if (!t) return NO('Unknown.');
  if (g.tech.includes(id)) return NO('Already done.');
  const other = TECH.find((q) => q.id === t.closes);
  if (other && (g.tech.includes(other.id) || g.study?.id === other.id)) return NO(`${CLOSED}: you chose ${other.name.toLowerCase()}.`);
  if (!has(g, 'smithy')) return NO('Build a smithy first.');
  if (g.age < t.age) return NO('Not in this age.');
  if (g.study) return NO('The smith is busy.');
  if (!afford(g, t.cost)) return NO(short(g, t.cost));
  return OK;
}

export function study(game: Game, id: string): Can {
  const g = asG(game);
  const can = techCan(g, id);
  if (g.phase !== 'play' || !can.ok) return can;
  const t = TECH.find((q) => q.id === id)!;
  pay(g, t.cost);
  g.study = { id, left: t.time, total: t.time };
  return OK;
}
