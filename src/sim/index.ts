import type { BattleState, SimApi, TownState } from '../types';
import { BUILDINGS, MODS, SEASON_SECONDS } from './balance';
import { EVENTS } from './events';
import { canOrder, newBattle, order, tickBattle, volleyQuality } from './battle';
import {
  battleMods, build, calendar, capacity, choose, income, newTown, options, pullDown, raiseStockade, readiness,
  repair, stockadeInfo, orderWork, cancelWork, tickTown, upgrade, upgradeInfo,
} from './town';
import { load, save } from './save';

export function finishBattle(s: TownState, b: BattleState): void {
  if (!b.over || s.phase !== 'raid') return;
  for (const p of s.plots) if (p.building && b.burned.includes(p.id)) p.building.damaged = true;
  for (const c of s.companies) {
    const u = b.companies.find((x) => x.id === c.id);
    if (u && (b.over.won || u.status !== 'broken')) c.veteran = Math.min(MODS.vetMax, c.veteran + 1);
  }
  if (b.over.won) {
    s.phase = 'won';
  } else {
    s.phase = 'growing';
    s.raidsLost++;
    s.flags.nextMuster = s.time + SEASON_SECONDS;
    s.flags.raidCap = b.mods.raidScale;
  }
}

export {
  SEASON_SECONDS, BUILDINGS, EVENTS, newTown, tickTown, calendar, income, capacity, options, build,
  upgradeInfo, upgrade, repair, pullDown, stockadeInfo, raiseStockade, orderWork, cancelWork, choose, readiness, battleMods,
  newBattle, tickBattle, canOrder, order, volleyQuality, save, load,
};
export { repairCost, raidScale, stockadeLevel, levelOf } from './town';

export const sim: SimApi = {
  SEASON_SECONDS, BUILDINGS, EVENTS, newTown, tickTown, calendar, income, capacity, options, build,
  upgradeInfo, upgrade, repair, pullDown, stockadeInfo, raiseStockade, orderWork, cancelWork, choose, readiness, battleMods,
  newBattle, tickBattle, canOrder, order, volleyQuality, finishBattle, save, load,
};
