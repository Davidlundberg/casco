import { btn, h } from './dom';
import type { Modals } from './modal';
import type { Screen } from './ctx';

export function titleScreen(hasSave: boolean, modals: Modals, on: { begin(): void; resume(): void; startOver(): void }): Screen {
  const actions = h('div', { class: 'col' });
  if (hasSave) {
    actions.append(
      btn('Continue', on.resume, { class: 'key brass' }),
      btn('Start over', () => modals.confirm('Start over?', 'This village is deleted and a new one begins in spring 1754. It cannot be brought back.', 'Start over', on.startOver), { class: 'key wood' }),
    );
  } else actions.append(btn('Begin', on.begin, { class: 'key brass' }));
  const el = h('div', { class: 'screen title' },
    h('header', { class: 'lettering' },
      h('h1', {}, 'Casco'),
      h('p', { class: 'premise linen' }, 'A small English village on Casco Bay, 1754. The peace is failing. Build it up, then hold the line.')),
    h('footer', {}, actions,
      h('p', { class: 'note' }, 'The village, its people and its raid are fictional, built on real events.'),
      h('p', { class: 'note' }, `Version ${__VERSION__}`)));
  return { el, update() {} };
}
