/** The board at the top: the season, the goal, London, and the warning under it. */
import { btn, h } from '../../ui/dom';
import type { Game } from '../types';
import { lights } from './cards-base';

export function topBoard(g: Game, on: { goal(): void; london(): void }): HTMLElement[] {
  const goal = g.goal;
  const board = h('div', { class: 'a-board wood nailed' },
    btn([
      h('span', { class: 'a-row' }, h('b', { class: 'a-when' }, g.when),
        h('span', { class: 'a-coin' }, h('i', { 'aria-hidden': 'true' }), `${g.coin} coin +${g.income}`)),
      h('span', { class: 'a-goal' }, goal.title),
      h('span', { class: 'a-until' }, goal.until),
    ], on.goal, { class: 'a-main', 'data-goal': true }),
    btn([h('span', {}, g.war ? 'War' : 'London'), lights(g.patience, g.half)],
      on.london, { class: 'a-london', 'data-london': true, 'aria-label': goal.now }));
  return g.warning ? [board, btn(g.warning, on.london, { class: 'a-warn', 'data-warning': true })] : [board];
}
