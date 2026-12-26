import { btn, h } from '../../ui/dom';
import type { Difficulty } from '../types';
import { savePrefs } from './store';
import type { Ctx } from './ctx';

/** how hard the next new game is: only the foes change */
function difficulty(ctx: Ctx) {
  const list: [Difficulty, string][] = [['easy', 'Easy'], ['fair', 'Fair'], ['hard', 'Hard']];
  const keys = list.map(([id, word]) => btn(word, () => { ctx.prefs.difficulty = id; savePrefs(ctx.prefs); show(); }, { class: 'key wood' }));
  const show = () => keys.forEach((k, i) => k.setAttribute('aria-pressed', String(list[i][0] === ctx.prefs.difficulty)));
  show();
  return h('div', { class: 'r-hardness', role: 'group', 'aria-label': 'How hard a new game is' }, ...keys);
}

export function titleScreen(ctx: Ctx, save: string | null, on: { resume(): void; fresh(): void; settings(): void; chronicle(): void }) {
  const fresh = () => (save === null ? on.fresh() : ctx.modals.confirm('New game?', 'Your saved town is deleted and you begin again in 1765.', 'New game', on.fresh));
  return h('div', { class: 'r-title' },
    h('header', { class: 'r-lettering' }, h('h1', {}, 'Boston'), h('p', { class: 'linen' }, '1765 to 1777')),
    h('footer', {},
      btn([h('strong', {}, 'The Revolution, 1774'), h('span', {}, 'New: lead the whole war')], () => { location.href = './war.html'; }, { class: 'key brass r-continue' }),
      save === null ? null : btn([h('strong', {}, 'Continue'), h('span', {}, save)], on.resume, { class: 'key wood r-continue' }),
      difficulty(ctx),
      btn('New game', fresh, { class: 'key wood' }),
      save === null ? null : btn('Chronicle', on.chronicle, { class: 'key wood' }),
      btn('Settings', on.settings, { class: 'key iron' }),
      h('p', { class: 'r-note' }, 'The map is condensed. Your townspeople and many of the fights are invented; the history on the cards is real.'),
      h('p', { class: 'r-note' }, `Version ${__VERSION__}`)));
}
