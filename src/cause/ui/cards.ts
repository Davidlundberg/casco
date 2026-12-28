/** Every full card and sheet of "The Cause, 1773". */
import './cards.css';
import { crown, fleet, goal, how, intent, london, nation, strike } from './cards-info';
import { news } from './cards-news';
import { card, ending, title } from './cards-season';
import { table } from './cards-table';
import type { Cards } from './parts';

export { pips, portrait } from './cards-base';
export const cards: Cards = { title, card, news, ending, goal, how, london, nation, intent, crown, fleet, table, strike };
