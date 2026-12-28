/** The cards of a season: the title, the decision and the ending. */
import { btn, h } from '../../ui/dom';
import type { Card, Level } from '../types';
import { brassKey, guard, heading, ironKey, portrait, sheet, shields } from './cards-base';
import type { Cards } from './parts';

const LEVELS: [Level, string, string][] = [
  ['easy', 'Easy', 'London strikes softly.'],
  ['fair', 'Fair', 'A real fight you can win.'],
  ['hard', 'Hard', 'London strikes hard and often.'],
];

export const title: Cards['title'] = ({ saved, version, picking }, on) => {
  const choose = picking || !saved;
  const keys = choose
    ? [
      ...LEVELS.map(([level, name, words]) => btn([h('b', {}, name), h('span', {}, words)], () => on.start(level),
        { class: `k-level ${level === 'fair' ? 'brass' : 'wood'}`, 'data-level': level })),
      saved ? ironKey('Back', on.back, { 'data-back': '' }) : null,
    ]
    : [
      btn([h('b', {}, 'Continue'), h('span', {}, `${saved.when}. ${saved.goal.held} of ${saved.goal.of} towns.`)], on.resume,
        { class: 'k-level brass', 'data-continue': '' }),
      btn([h('b', {}, 'New game')], on.fresh, { class: 'k-level wood', 'data-new': '' }),
    ];
  return guard(h('div', { class: 'k-titlepage' },
    h('img', { class: 'k-map', src: 'war/map.webp', alt: '', draggable: 'false' }),
    h('div', { class: 'k-titlein' },
      h('div', { class: 'k-banner wood nailed' }, h('h1', {}, 'The Cause, 1773'),
        h('p', {}, 'Lead New England to independence: win its towns, one season at a time.'),
        h('small', {}, 'The people, places and dates are real. What you do with them is your own story.')),
      h('div', { class: 'k-levels' }, ...keys),
      h('nav', { class: 'k-links' }, h('small', {}, 'The other games'),
        h('div', {}, h('a', { class: 'iron', href: './' }, 'Boston, 1765'), h('a', { class: 'iron', href: './roads.html' }, 'Boston, 1774'))),
      h('small', { class: 'k-version' }, `Version ${version}`))));
};

const line = (good: boolean, text: string) =>
  h('span', { class: `k-line ${good ? 'gain' : 'cost'}` }, h('i', { 'aria-label': good ? 'Gain' : 'Price' }, good ? '+' : '−'), h('span', {}, text));

export const card: Cards['card'] = (c: Card, on) => {
  const head = heading(c.title, c.from, c.by ? portrait(c.by) : undefined);
  const goon = () => brassKey('Go on', on.goon, { 'data-goon': '' });
  const see = () => btn('See the map', on.map, { class: 'k-see iron', 'data-see': true });
  if (c.after) {
    return sheet({
      cls: 'k-decide', head,
      body: [
        h('div', { class: 'k-did wood' }, h('h2', {}, 'What you did'), h('p', {}, c.after.did)),
        h('div', { class: 'k-happened' }, h('h2', {}, 'What really happened'), h('p', {}, c.after.happened)),
      ],
      keys: [see(), goon()],
    });
  }
  const answers = c.answers.map((a) => btn([
    h('b', {}, a.title),
    ...a.gains.map((t) => line(true, t)),
    ...a.costs.map((t) => line(false, t)),
    a.blocked ? h('em', {}, a.blocked) : null,
  ], () => { if (!a.blocked) on.answer(a.id); },
  { class: `k-answer wood ${a.blocked ? 'no' : ''}`, 'data-answer': a.id, 'aria-disabled': a.blocked ? 'true' : null }));
  return sheet({
    cls: 'k-decide', head,
    body: [h('p', { class: 'k-text' }, c.text), ...answers,
      answers.length ? h('p', { class: 'k-foot' }, 'After you choose, you see what really happened.') : null],
    keys: answers.length ? [see()] : [see(), goon()],
  });
};

export const ending: Cards['ending'] = (g, on) => {
  const e = g.ending!;
  return sheet({
    cls: `k-ending ${e.won ? 'won' : 'lost'}`,
    head: [
      h('div', { class: 'k-crest wood nailed' }, h('small', {}, 'You are remembered as'), h('h1', {}, e.title),
        shields(g.goal.held, g.goal.need, g.goal.of), h('p', {}, e.result)),
    ],
    body: [
      h('p', { class: 'k-text' }, e.text),
      ...e.promises.map((t) => h('p', { class: 'k-promise' }, t)),
      g.story.length ? h('h2', {}, 'What you did') : null,
      g.story.length ? h('ul', { class: 'k-story' }, ...g.story.map((t) => h('li', {}, t))) : null,
      h('div', { class: 'k-happened' }, h('h2', {}, 'What really happened'), h('p', {}, e.history)),
    ],
    keys: [brassKey('Play again', on.again, { 'data-again': '' })],
  });
};
