import type { Company, Ship, Building, Game, Job, SimApi, Store, Stores, Goal } from '../types';
import { h } from '../../ui/dom';
import { art } from './icons';

export const STORES: Store[] = ['food', 'timber', 'coin', 'powder'];
export const NAME: Record<Store, string> = { food: 'Food', timber: 'Timber', coin: 'Coin', powder: 'Powder' };
/** powder has no use before the second age */
export const storesAt = (age: number): Store[] => (age >= 2 ? STORES : STORES.slice(0, 3));
/** 75 -> "1 min", 4000 -> "1 h 6 min" */
export const played = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
export const yearOf = (age: number) => [1630, 1690, 1765, 1775][age - 1] ?? age;
export const SOURCE: Record<Store, string> = {
  food: 'From berries, deer, fields and fishing.',
  timber: 'Cut in the forest and carried home.',
  coin: 'Earned by trading.',
  powder: 'Made at the powder mill, bought, or taken.',
};

export const short = (g: Game, cost: Partial<Stores>): [Store, number][] =>
  STORES.map((s): [Store, number] => [s, Math.ceil((cost[s] ?? 0) - g.stores[s])]).filter(([, n]) => n > 0);

/** "Needs 20 more food (2 on food)." */
export function shortWords(sim: SimApi, g: Game, cost: Partial<Stores>): string {
  const miss = short(g, cost);
  if (!miss.length) return '';
  const w = sim.workers(g);
  return `Needs ${miss.map(([s, n]) => `${n} more ${s} (${w[s] ? `${w[s]} on it` : 'nobody on it'})`).join(' and ')}.`;
}

/** cost as icons and numbers; short stores in red */
export function costRow(g: Game | null, cost: Partial<Stores>): HTMLElement {
  const parts = STORES.filter((s) => cost[s]).map((s) =>
    h('span', { class: g && g.stores[s] < (cost[s] ?? 0) ? 'r-cost short' : 'r-cost', 'data-store': s, 'aria-label': `${cost[s]} ${s}` }, art(s), String(cost[s])));
  return h('span', { class: 'r-costs' }, ...(parts.length ? parts : [h('span', { class: 'r-cost' }, 'Free')]));
}

export const buildingLine = (b: Building, sim: SimApi): string => {
  if (b.ruin) return 'Burned out. A villager can raise it again.';
  if (b.waiting) return 'Staked out. Waiting for stores.';
  if (b.built < 1) return `Going up: ${Math.floor(b.built * 100)}%`;
  if (b.fire > 0) return 'On fire!';
  const q = b.queue[0];
  if (q) return `Training a ${q.kind}: ${Math.ceil(q.left)} s`;
  return sim.BUILDINGS[b.type].does;
};

export const jobLine = (g: Game, job: Job, sim: SimApi): string => {
  const of = (id: number) => { const b = g.buildings.find((x) => x.id === id); return b ? sim.BUILDINGS[b.type].name.toLowerCase() : 'building'; };
  switch (job.do) {
    case 'idle': return 'Idle. Tap a tree, bush or site to send.';
    case 'go': return 'Walking.';
    case 'gather': return job.store === 'food' ? 'Gathering food.' : job.store === 'timber' ? 'Cutting timber.' : job.store === 'powder' ? 'Making powder.' : 'Trading for coin.';
    case 'build': return `Building the ${of(job.at)}.`;
    case 'ring': return 'Raising the stockade.';
    case 'mend': return `Mending the ${of(job.at)}.`;
    case 'shelter': return 'Sheltering from the bell.';
  }
};

/** a foe to be fought: not those keeping the peace, who stand about as soldiers do */
export const hostile = (c: Company) => c.side === 'foe' && !(c as Company & { peace?: boolean }).peace;

/** the player's own small craft, which can be tapped and sent */
export const sendable = (s: Ship) => s.side === 'town' && (s.kind === 'fisher' || s.kind === 'boat');

/** the goal line and the smaller hint under it (sim/goal.ts) */
export type Hinted = Goal & { also?: Goal | null };
export const asked = (sim: SimApi, g: Game): Goal[] => {
  const q = sim.goal(g) as Hinted | null;
  return q ? [q, ...(q.also ? [q.also] : [])] : [];
};
