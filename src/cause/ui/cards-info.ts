/** The sheets that explain: the rules, the goal, London, a nation, the Crown's plan and men, and a strike. */
import { h } from '../../ui/dom';
import type { Game, Nation, NationId } from '../types';
import { brassKey, closeKey, heading, ironKey, lights, pips, sheet, shields, shape } from './cards-base';
import type { Cards } from './parts';

const n = (v: number) => v.toLocaleString('en-US');

export const how: Cards['how'] = (g, on) => {
  const rule = (pic: Node, text: string) => h('li', {}, h('span', { class: 'k-rulepic wood' }, pic), h('p', {}, text));
  return sheet({
    cls: 'k-how', close: on.close, head: heading('How to play'),
    body: [h('ul', { class: 'k-rules' },
      rule(shape('shield', 'held'), `Hold ${g.goal.need} of the ${g.goal.of} places on the map in July 1776: twelve towns and one fort, all in the north.`),
      rule(pips(2), 'Two blue dots, or your company there, and a town is yours.'),
      rule(shape('star', 'gold'), 'Each season: decide, send your people, build.'),
      rule(shape('arrow', 'red'), 'A red arrow is a march of regulars, the King’s trained soldiers. It goes to the town at its point when the season ends.'),
      rule(h('span', { class: 'k-hatpic' }), 'A red hat on a town: the governor’s friends work there. The blinking dot is the one they will take. A company of yours in the town stops them.'),
      rule(lights(2), 'Bold acts cost London’s patience. All four lights out means war.'))],
    keys: [brassKey('Got it', on.close, { 'data-got': '', 'data-close': '' })],
  });
};

export const goal: Cards['goal'] = (g, ledger, on) => {
  const { hint, held, need, of } = g.goal;
  const total = ledger.reduce((sum, l) => sum + l.coin, 0);
  return sheet({
    cls: 'k-goal', close: on.close, head: heading(g.goal.title, g.when),
    body: [
      shields(held, need, of),
      h('p', { class: 'k-center k-until' }, g.goal.until),
      h('p', { class: 'k-center' }, g.goal.now),
      hint && hint.places.length
        ? h('button', { type: 'button', class: 'k-hint wood', 'data-hint': '', onclick: () => on.light(hint.places) },
          h('span', {}, hint.text), h('b', {}, 'Show me'))
        : hint ? h('p', { class: 'k-hint wood' }, hint.text) : null,
      h('h2', {}, 'Where your coin comes from'),
      h('ul', { class: 'k-ledger' },
        ...ledger.map((l) => h('li', {}, h('span', {}, l.text), h('b', {}, `${l.coin}`))),
        h('li', { class: 'k-total' }, h('span', {}, 'Each season'), h('b', {}, h('i', { class: 'k-coin' }), `${total}`))),
    ],
    keys: [ironKey('Title screen', on.menu, { 'data-menu': '' }), closeKey(on.close)],
  });
};

/** what each step of London's patience brings. War has a wait, shorter on Hard */
const steps = (level: Game['level']): [number, string][] => [
  [4, 'All quiet.'],
  [3, 'London grumbles. Nothing happens yet.'],
  [2, 'Boston’s port is shut and regulars hold the town.'],
  [1, `The last warning. One more bold act may bring war. War cannot come until the port has been shut for ${level === 'hard' ? 'three seasons' : 'a year'}, unless you attack the regulars.`],
];

export const london: Cards['london'] = (g, on) => sheet({
  cls: 'k-london', close: on.close, head: heading('London’s patience'),
  body: [
    h('div', { class: 'k-now wood' }, lights(g.patience, g.half),
      h('p', {}, g.war ? 'It is war, and there is no going back.' : g.shut ? 'Boston’s port is shut.' : 'Boston’s port is open.')),
    h('ul', { class: 'k-steps' },
      ...steps(g.level).map(([at, text]) => h('li', { class: !g.war && g.patience === at ? 'here' : null }, lights(at), h('p', {}, text))),
      h('li', { class: g.war || g.patience === 0 ? 'here war' : 'war' }, lights(0), h('p', {}, 'War. A larger garrison, and more regulars land for a while.'))),
    h('p', { class: 'k-foot' }, 'Bold acts are these: rousing a town, burning a customs ship, taking the Crown’s powder, attacking regulars. A season without one costs nothing.'),
    // Franklin leaves London for good, and then his way of winning patience back is gone
    g.war ? null : h('p', { class: 'k-foot' }, g.people.franklin.at === 'london' && !g.people.franklin.fallen
      ? 'Franklin can win patience back while he is in London.' : 'Franklin has left London. Now only a card can win patience back.'),
  ],
  keys: [closeKey(on.close)],
});

/** the Mohicans and the Oneida: what stands between you, and what the place is in the game */
const PROMISE: Record<NationId, Record<Nation['promise'], string | null>> = {
  stockbridge: { none: null, given: 'You promised to uphold their land claims.', kept: 'You kept your word on their land.', broken: 'You made them no promise on their land.' },
  oneida: { none: null, given: 'You promised to respect their choice to stay out.', kept: 'You kept your word to respect their choice.', broken: 'You pressed them to take a side.' },
};
const APART: Record<NationId, string> = {
  stockbridge: 'The Mohicans are a nation of their own. Their town does not count among the 13, and you can send only envoys.',
  oneida: 'The Oneida are a nation of their own. Their land is not yours to win, and you can send only envoys.',
};

export const nation: Cards['nation'] = (g, id, on) => {
  const nat = g.nations[id], promise = PROMISE[id][nat.promise];
  return sheet({
    cls: 'k-nation', close: on.close, head: heading(nat.name, nat.people),
    body: [
      h('div', { class: 'k-did wood' }, h('h2', {}, 'What they ask'), h('p', {}, nat.wants)),
      h('p', { class: 'k-text' }, nat.stance),
      h('p', {}, nat.trade ? 'You trade with them.' : 'No trade yet. Send an envoy to open it.'),
      promise ? h('p', { class: 'k-promise' }, promise) : null,
      h('p', { class: 'k-foot' }, APART[id]),
    ],
    keys: [closeKey(on.close)],
  });
};

export const intent: Cards['intent'] = (i, on) => {
  const to = i.path[i.path.length - 1];
  return sheet({
    cls: 'k-intent', close: on.close,
    head: heading('The Crown’s next move', i.kind === 'march' ? (i.bySea ? 'A march by sea' : 'A march by road') : 'Pressure on a town'),
    body: [
      h('div', { class: 'k-threat' }, shape('arrow', 'red'), h('p', {}, i.text)),
      // a march's reason is half a sentence, already at the end of the line above
      i.why.endsWith('.') ? h('p', { class: 'k-text' }, i.why) : null,
      h('p', { class: 'k-foot' }, 'It happens when you end the season.'),
    ],
    keys: [closeKey(on.close), to ? ironKey('Show me', () => on.look(to), { 'data-look': to }) : null],
  });
};

const ROLES = {
  garrison: 'They hold the town. While they stay, it is not yours.',
  column: 'On the march. Block its road or meet it at its goal.',
  post: 'They stay a season or more, then go home. You can drive them out sooner.',
  fort: 'They stay where they are until you drive them out.',
  company: '',
};

export const fleet: Cards['fleet'] = (g, on) => {
  const f = g.fleet!;
  return sheet({
    cls: 'k-intent', close: on.close,
    head: heading('Regulars at sea', f.turns <= 1 ? 'They land when this season ends' : `They land in ${f.turns} seasons`),
    body: [h('div', { class: 'k-threat' }, shape('arrow', 'red'), h('p', {}, f.text))],
    keys: [closeKey(on.close), ironKey('Show me', () => on.look(f.to), { 'data-look': f.to })],
  });
};

export const crown: Cards['crown'] = (f, on) => sheet({
  cls: 'k-crown', close: on.close, head: heading(f.name, `In ${f.at.charAt(0).toUpperCase()}${f.at.slice(1)}`),
  body: [
    h('div', { class: 'k-men red' }, h('b', {}, n(f.men)), h('span', {}, 'regulars')),
    // the fort on the lake is the one post that never goes home
    h('p', { class: 'k-text' }, ROLES[f.id === 'fort' ? 'fort' : f.role]),
    h('p', {}, 'Trained soldiers: one regular is worth more than one of your men.'),
  ],
  keys: [closeKey(on.close)],
});

export const strike: Cards['strike'] = (p, title, warning, on) => {
  const side = (cls: string, who: string, men: number, loss: [number, number], sub: string) =>
    h('div', { class: `k-men ${cls}` }, h('span', {}, who), h('b', {}, n(men)), h('small', {}, sub),
      h('small', {}, `Losses: about ${n(loss[0])} to ${n(loss[1])}`));
  const ours = h('i', { class: 'us' }), theirs = h('i', { class: 'crown' });
  ours.style.flexGrow = String(p.worth[0]);
  theirs.style.flexGrow = String(p.worth[1]);
  const why = (good: boolean, t: string) => h('li', { class: good ? 'gain' : 'cost' }, h('i', {}, good ? '+' : '−'), h('span', {}, t));
  return sheet({
    cls: 'k-strike', head: heading(title),
    body: [
      warning ? h('p', { class: 'k-warned' }, warning) : null,
      h('div', { class: 'k-verdict wood' }, h('b', {}, p.verdict), h('span', {}, `Chance to win: ${Math.round(p.chance * 100)}%`),
        h('div', { class: 'k-odds', role: 'img', 'aria-label': 'Strength of each side' }, ours, theirs)),
      h('div', { class: 'k-sides' },
        side('blue', 'Yours', p.ours, p.ourLoss, p.militia ? `${n(p.militia)} are townsmen` : 'Your own companies'),
        side('red', 'Theirs', p.theirs, p.theirLoss, 'Regulars')),
      p.for.length + p.against.length ? h('ul', { class: 'k-why' }, ...p.for.map((t) => why(true, t)), ...p.against.map((t) => why(false, t))) : null,
      h('p', {}, h('b', {}, 'If you win: '), p.ifWon),
      h('p', {}, h('b', {}, 'If you lose: '), p.ifLost),
    ],
    keys: [ironKey('Not now', on.no, { 'data-no': '' }), brassKey('Strike', on.yes, { 'data-yes': '' })],
  });
};
