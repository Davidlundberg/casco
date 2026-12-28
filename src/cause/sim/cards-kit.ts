/** Small helpers shared by the card files. */
import type { Game } from '../types';
import type { AnswerSpec, CardSpec, Effect } from './inner';
import { garrison, hid } from './lib';

/** true once an answer with `{ k: 'flag', id }` was given */
export const flagged = (g: Game, id: string): boolean => hid(g).flags.includes(id);
/** the regulars hold a base: Boston, or the town where a fleet put them ashore */
export const regulars = (g: Game): boolean => !!garrison(g);

export const step = (towns: Extract<Effect, { k: 'step' }>['towns'], n: number): Effect => ({ k: 'step', towns, n });
export const patience = (n: number): Effect => ({ k: 'patience', n });
export const coin = (n: number): Effect => ({ k: 'coin', n });
export const men = (n: number): Effect => ({ k: 'men', n });
export const income = (n: number, seasons: number, from: string): Effect => ({ k: 'income', coin: n, seasons, from });
export const gift = (build: Extract<Effect, { k: 'gift' }>['build']): Effect => ({ k: 'gift', build });
export const quiet = (seasons: number): Effect => ({ k: 'quiet', seasons });
export const flag = (id: string): Effect => ({ k: 'flag', id });

/** an answer that costs coin cannot be chosen without it */
export function answer(id: string, title: string, fx: Effect[], did: string, more: Partial<AnswerSpec> = {}): AnswerSpec {
  const price = fx.reduce((sum, e) => (e.k === 'coin' && e.n < 0 ? sum - e.n : sum), 0);
  const needs = price
    ? { ok: (g: Game) => g.coin >= price, say: (g: Game) => `Needs ${price} coin. You have ${g.coin}.` }
    : undefined;
  return { id, title, fx, did, needs, ...more };
}

/** Once it is war, London's patience no longer counts: the card's war form swaps those prices for ones that do. */
export function wartime(card: CardSpec, swaps: Record<string, { fx: Effect[]; did?: string; title?: string }>): CardSpec[] {
  const answers = card.answers.map((a) => {
    const s = swaps[a.id];
    return s ? answer(a.id, s.title ?? a.title, s.fx, s.did ?? a.did, { real: a.real, ...(a.needs && !a.fx.some((e) => e.k === 'coin') ? { needs: a.needs } : {}) }) : a;
  });
  return [{ ...card, when: (g) => g.war && (card.when?.(g) ?? true), answers }, card];
}
