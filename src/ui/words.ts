import type { Cost, Res, SimApi, TownState } from '../types';

export const RES: Res[] = ['food', 'timber', 'coin'];
export const costText = (c: Cost) => RES.filter((r) => c[r]).map((r) => `${c[r]} ${r}`).join(', ') || 'nothing';

export function duration(seconds: number): string {
  if (seconds < 90) return `${Math.max(5, Math.ceil(seconds / 5) * 5)} s`;
  return `${Math.ceil(seconds / 60)} min`;
}
/** What is short for this cost, and roughly how long at normal speed. Empty when affordable. */
export function shortfall(sim: SimApi, s: TownState, cost: Cost): string {
  const inc = sim.income(s);
  const short = RES.filter((r) => (cost[r] ?? 0) > s.res[r] + 1e-6);
  if (!short.length) return '';
  const missing = short.map((r) => `${Math.ceil(cost[r]! - s.res[r])} ${r}`).join(' and ');
  if (short.some((r) => cost[r]! > sim.capacity(s))) return `Short ${missing}. Stores hold only ${sim.capacity(s)}.`;
  const none = short.filter((r) => inc[r] <= 0);
  if (none.length) return `Short ${missing}. No ${none.join(' or ')} is coming in yet.`;
  const wait = Math.max(...short.map((r) => ((cost[r]! - s.res[r]) / inc[r]) * 60));
  return `Short ${missing}. About ${duration(wait)} at normal speed.`;
}
