/**
 * What the studies and the town's own upkeep do as time passes: the studies that are not read where the thing happens,
 * what a grown town eats and burns, and the evening out of the stores. Saved state is g.x.study.
 */
import type { Aim, Goal, PlaceAct, PlaceId, Target } from '../types';
import { COMPANY, FIGHT, POWDER_BUY, REBALANCE, STUDY, TROOPS, UPKEEP } from './balance';
import { hurt } from './companies';
import { reveal } from './fog';
import { count, dist, townCompanies, working, type G } from './state';
import { rebalance } from './villagers';

export interface StudyState {
  /** when the player last moved a worker by hand */
  shiftedAt?: number;
  [key: string]: unknown;
}
export const newStudyState = (): StudyState => ({});

/** every fixed step of dt seconds */
export function stepStudy(g: G, dt: number): void {
  if (g.tech.length) effects(g, dt);
  if (g.x.tick % 10) return;
  upkeep(g);
  if (g.x.tick % (REBALANCE.every * 10) === 0) rebalance(g);
}

/** once a second */
function upkeep(g: G): void {
  const eat = Math.max(0, g.villagers.length - UPKEEP.free) * UPKEEP.food;
  const burn = Math.max(0, count(g, 'house') - UPKEEP.houses) * UPKEEP.timber;
  const pay = (g.age === 4 ? townCompanies(g).reduce((a, c) => a + UPKEEP.companyCoin * (c.kind === 'allies' ? 3 : 1), 0) : 0) + Math.max(0, g.villagers.length - UPKEEP.dues) * UPKEEP.coin;
  // the town's keep is paid out of its plenty only: a lean store is never drained, or a town that has lost its
  // people could not gather its way back
  const keep = (k: 'food' | 'timber' | 'coin', n: number) => { g.stores[k] = Math.max(Math.min(g.stores[k], UPKEEP.reserve), g.stores[k] - n); };
  keep('food', eat);
  keep('timber', burn);
  keep('coin', pay);
  if (g.x.tick % (POWDER_BUY.every * 10) === 0 && g.stores.coin > POWDER_BUY.over && g.stores.powder < POWDER_BUY.under && g.buildings.some((b) => (b.type === 'market' || b.type === 'longwharf') && working(b))) {
    g.stores.coin -= POWDER_BUY.coin;
    g.stores.powder += POWDER_BUY.powder;
  }
  if (g.tech.includes('shops')) g.stores.coin += g.buildings.filter((b) => b.type === 'house' && working(b)).length * STUDY.shops;
  if (g.tech.includes('scouts')) for (const c of townCompanies(g)) reveal(g, c, 15);
}

function effects(g: G, dt: number): void {
  const more = g.tech.includes('surgeons'), big = g.tech.includes('recruits'), steel = g.tech.includes('bayonets');
  if (!more && !big && !steel) return;
  for (const c of g.companies) {
    if (c.side !== 'town') continue;
    if (big && c.kind !== 'gun') {
      const full = TROOPS[c.kind].men + STUDY.recruits;
      if (c.maxMen < full) { if (c.men >= 1) c.men += full - c.maxMen; c.maxMen = full; }
    }
    if (more && c.doing === 'refill' && c.reform <= 0) c.men = Math.min(c.maxMen, c.men + COMPANY.refillRate * dt);
    if (steel && c.doing === 'charge' && c.target !== null) {
      const foe = g.companies.find((q) => q.id === c.target);
      if (foe && dist(c, foe) <= 1.5) hurt(g, foe, c.men * FIGHT.melee * (STUDY.bayonets - 1) * dt, 1.6);
    }
  }
}

export function studyActs(_g: G, _id: PlaceId): PlaceAct[] { return []; }
/** null = not an act of this module */
export function studyDo(_g: G, _id: PlaceId, _act: PlaceAct['id'], _who?: number): string | null { return null; }
export function studyOrder(_g: G, _who: { kind: string; id: number }, _to: Target): string | null { return null; }
export function studyGoal(_g: G): Goal | null { return null; }
export function studyAims(_g: G): Aim[] { return []; }
