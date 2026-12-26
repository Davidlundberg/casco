/** The rules. Fixed steps, no clock and no chance but the game's own. */
import { MAP } from '../types';
import type { Game, P, SimApi, Target } from '../types';
import { advance, advanceInfo, bell, stepBuildings, stepProgress, study, techCan, train, trainCost } from './ages';
import { BUILDINGS, ORDER, STEP, TECH } from './balance';
import { cityApi } from './city';
import { build, canBuild, cancel, fits, startWaiting, suggest, upkeep } from './build';
import { carryOn, chapters, choose, stepChapters } from './campaign';
import { EVENTS, STORY } from './cards';
import { boatOrder, stepBoats } from './boats';
import { skill, stepCaptains } from './captains';
import { stepEnemy } from './enemy';
import { stepNavy } from './navy';
import { stepUnstick } from './unstick';
import { stepRaidClock } from './foes';
import { setDifficulty } from './hard';
import { charge, dig, pushApart, retreat, stepDefences, stepTown, volley } from './companies';
import { create } from './create';
import { look } from './fog';
import { stepAttack, stepFoe } from './foes';
import { aims, goal } from './goal';
import { moduleOrder, stepModules } from './modules';
import { halt } from './path';
import { placeActs, placeDo } from './places';
import { resById } from './res';
import { keep, load, retry, save } from './save';
import { asG, pop, threats, working, type G } from './state';
import { setJob, shift, slotsFor, source, stepVillagers, taken, workers } from './villagers';

export { STORY } from './cards';
export { POSTS } from './goal';
export { PLACEHOLDERS } from './words';

function tick(g: G, dt: number): void {
  g.time += dt;
  g.x.tick++;
  if (g.x.queue.length) startWaiting(g);
  stepVillagers(g, dt);
  for (const c of [...g.companies]) if (c.side === 'town') stepTown(g, c, dt); else stepFoe(g, c, dt);
  pushApart(g, dt);
  stepDefences(g, dt);
  stepBuildings(g, dt);
  stepBoats(g, dt);
  stepRaidClock(g);
  stepUnstick(g);
  stepModules(g, dt);
  stepAttack(g, dt);
  stepProgress(g, dt);
  stepChapters(g, dt);
  stepEnemy(g, dt);
  stepNavy(g, dt);
  if (g.x.tick % 10 === 0) stepCaptains(g);
  if (g.x.tick % 10 === 0) upkeep(g, !threats(g).length && !g.x.fight);
  if (g.x.tick % 4 === 0) look(g);
  // the moment a chapter opens is where a lost town may be taken up again
  if (Object.values(g.chapters.open).some((o) => o.at === g.time)) keep(g);
}

export function step(game: Game, dt: number): void {
  const g = asG(game);
  g.fx = [];
  if (!(dt > 0)) return;
  g.x.acc += dt;
  while (g.x.acc >= STEP - 1e-9 && g.phase === 'play') {
    g.x.acc -= STEP;
    tick(g, STEP);
  }
  if (g.phase !== 'play') g.x.acc = 0;
}

function march(c: G['companies'][number], p: P): string {
  c.post = { x: Math.min(MAP - 0.5, Math.max(0.5, p.x)), y: Math.min(MAP - 0.5, Math.max(0.5, p.y)) };
  c.goal = { ...c.post }; c.target = null; c.doing = 'march';
  halt(c);
  return 'March';
}

export function order(game: Game, who: { kind: 'villager' | 'company' | 'ship'; id: number }, to: Target): string | null {
  const g = asG(game);
  if (g.phase !== 'play') return null;
  const theirs = moduleOrder(g, who, to);
  if (theirs !== null) return theirs;
  if (who.kind === 'ship') return boatOrder(g, who.id, to);
  if (who.kind === 'company') {
    const c = g.companies.find((q) => q.id === who.id && q.side === 'town');
    if (!c || c.reform > 0) return null;
    switch (to.kind) {
      case 'company': {
        const foe = g.companies.find((q) => q.id === to.id && q.side === 'foe');
        if (!foe) return null;
        c.doing = 'fight'; c.target = foe.id; c.goal = { x: foe.x, y: foe.y };
        halt(c);
        return 'Attack';
      }
      case 'building': {
        const b = g.buildings.find((q) => q.id === to.id);
        if (!b) return null;
        if (b.type === 'garrison' && working(b)) { c.doing = 'retreat'; c.target = null; halt(c); return 'Refill'; }
        return march(c, { x: b.x + b.size / 2, y: b.y + b.size + 0.5 });
      }
      case 'ground': return march(c, to);
      case 'place': return placeDo(g, to.id, 'go', c.id);
      case 'res': {
        const r = resById(g, to.id);
        return r ? march(c, { x: r.x + 0.5, y: r.y + 1.5 }) : null;
      }
      default: return null;
    }
  }
  const v = g.villagers.find((q) => q.id === who.id);
  if (!v) return null;
  const give = (job: Parameters<typeof setJob>[1], phrase: string) => {
    v.then = null;
    setJob(v, job);
    return phrase;
  };
  if (to.kind === 'res') {
    const r = resById(g, to.id);
    if (!r) return null;
    if (r.kind === 'fish') {
      const wharf = g.buildings.find((b) => b.type === 'wharf' && slotsFor(b, 'food') > taken(g, b.id, 'food', v));
      return wharf ? give({ do: 'gather', store: 'food', at: wharf.id }, 'To the fishing') : null;
    }
    const store = r.kind === 'berries' || r.kind === 'deer' ? 'food' : 'timber';
    return give({ do: 'gather', store, res: r.id }, r.kind === 'deer' ? 'Hunt' : store === 'food' ? 'To the berries' : 'To the timber');
  }
  if (to.kind === 'ring') {
    return g.ring && !g.ring.waiting && g.ring.hp < g.ring.maxHp ? give({ do: 'ring' }, g.ring.built < 1 ? 'To the stockade' : 'Mend') : null;
  }
  if (to.kind === 'building') {
    const b = g.buildings.find((q) => q.id === to.id);
    if (!b) return null;
    if (!working(b)) return b.waiting ? null : give({ do: 'build', at: b.id }, 'To build');
    if (b.hp < b.maxHp - 1 || b.fire > 0) return give({ do: 'mend', at: b.id }, 'Mend');
    if (b.type === 'centre') {
      // full hands count as a load, which the gathering job carries home
      if (v.carry && v.carryKind) return give({ do: 'gather', store: v.carryKind }, 'Drop the load');
      return give({ do: 'go', to: { x: b.x + 1.5, y: b.y + b.size + 0.5 } }, 'March');
    }
    if (b.type === 'mill') {
      const job = source(g, v, 'timber', b.id);
      return job ? give(job, 'To the timber') : null;
    }
    for (const store of ['food', 'coin'] as const) {
      if (slotsFor(b, store) > taken(g, b.id, store, v)) return give({ do: 'gather', store, at: b.id }, store === 'food' ? (b.type === 'wharf' ? 'To the fishing' : 'To the field') : 'To trade');
    }
    return null;
  }
  if (to.kind === 'ground') return give({ do: 'go', to: { x: to.x, y: to.y } }, 'March');
  return null;
}

export const sim: SimApi = {
  create, step, BUILDINGS, ORDER, EVENTS, TECH, STORY, goal, aims, chapters, carryOn, pop, workers, shift,
  canBuild, suggest, fits, build, cancel, order, volley, charge, retreat,
  placeActs, placeDo,
  dig, skill, setDifficulty, ...cityApi,
  train, trainCost, bell,
  setRally: (g, to) => { g.rally = to; },
  advance, advanceInfo, study, techCan, choose, retry, save, load,
};
