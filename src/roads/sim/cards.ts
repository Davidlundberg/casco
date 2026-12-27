/** A card at the start of some months. Facts come from docs/HISTORY.md only. */
import type { Game } from '../types';
import { hid } from './lib';

const CARDS: Record<number, Game['card']> = {
  0: { title: 'The powder is taken', text: 'On 1 September 1774 regulars took the province\'s powder near Charlestown, and within a day thousands of militia were at Cambridge. You have until April to win the towns, guard your own powder and be ready when they march again.' },
  1: { title: 'A Provincial Congress', text: 'From October 1774 the towns met at Concord as a Provincial Congress and meant to act as the government.' },
  5: { title: 'Leslie at Salem', text: 'In February 1775 Lieutenant Colonel Leslie marched on Salem with 250 men for cannon and powder. Now his men are coming.' },
  7: { title: 'Orders from London', text: 'On 14 April 1775 General Gage received orders to act, and to arrest the leaders of the Provincial Congress. The regulars are making ready to march.' },
};

/** the march on Salem for its powder is the plan shown this month */
function salemMarch(g: Game): boolean {
  const { plan } = hid(g);
  return plan.kind === 'column' && plan.path[plan.path.length - 1] === 'salem' && g.places.salem.store;
}

/** ask after the Crown has chosen: February's card is told only when Leslie is really coming */
export const cardFor = (turn: number, g: Game): Game['card'] => (CARDS[turn] && (turn !== 5 || salemMarch(g)) ? { ...CARDS[turn]! } : null);
