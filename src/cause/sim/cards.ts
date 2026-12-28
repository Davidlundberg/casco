/** The story: one card a season, the two peoples' questions, and the ending. */
import type { Ending, Game, NationId, PlaceId } from '../types';
import type { CardSpec } from './inner';
import { CARDS_73 } from './cards-73';
import { CARDS_74 } from './cards-74';
import { CARDS_75 } from './cards-75';
import { CARDS_76 } from './cards-76';
import { answer, coin, flagged, step } from './cards-kit';
import { SPOKEN } from './data';
import { count, crownAt, garrison, hid, listed, nameOf, plural } from './lib';

const SEASONS = [...CARDS_73, ...CARDS_74, ...CARDS_75, ...CARDS_76];

/** the cards of a season, 0 = summer 1773; the first whose `when` holds is dealt */
export const cardsOf = (turn: number): CardSpec[] => SEASONS[turn] ?? [];

const NATION_CARDS: Record<NationId, CardSpec> = {
  stockbridge: {
    id: 'stockbridge', title: 'The Mohicans ask', by: null, from: 'Your envoy, at Stockbridge',
    text: 'Settlers have taken thousands of acres of Mohican land: by moving in without leave, by unfair deals and through debt. The Mohicans ask you to uphold their claims. Will you give your word?',
    answers: [
      answer('uphold', 'Uphold their land claims', [{ k: 'promise', nation: 'stockbridge', keep: true }, coin(-6), step(['springfield'], -1)],
        'You give your word. Some of your own people do not like it.'),
      answer('refuse', 'Trade, but promise nothing', [{ k: 'promise', nation: 'stockbridge', keep: false }, coin(8)],
        'They hear your answer and expect nothing more of you. The trade goes on.'),
    ],
    happened: 'Mohicans from Stockbridge joined the army from April 1775 and served in the siege of Boston. Their reasons included their land claims, wages and ties with their neighbors.',
  },
  oneida: {
    id: 'oneida', title: 'The Oneida answer', by: null, from: 'The Oneida, to New England',
    text: 'We see in this a quarrel between two brothers. We will stay out of it and take neither side. Will you respect that?',
    answers: [
      answer('respect', 'Respect their choice', [{ k: 'promise', nation: 'oneida', keep: true }, step(['springfield'], 1), coin(-8)],
        'You send gifts and ask nothing more. Springfield is glad you kept the peace.'),
      answer('press', 'Press them to join', [{ k: 'promise', nation: 'oneida', keep: false }, coin(8)],
        'The Oneida turn away from you, and the trade stops. You keep the coin you would have sent as gifts.'),
    ],
    happened: 'On 19 June 1775 the Oneida told the New England colonies they would stay neutral. Their choice of the American side came later.',
  },
};

export const nationCard = (_g: Game, id: NationId): CardSpec => NATION_CARDS[id];

/** what really happened at each place where a fight can be */
export const FIGHT_HISTORY: Record<PlaceId, string> = {
  boston: 'The British held Boston until 17 March 1776, when guns on Dorchester Heights made them leave.',
  charlestown: 'On 17 June 1775 the British took Breed’s Hill on the third assault, losing over a thousand men. Charlestown burned.',
  cambridge: 'Thousands of militia gathered at Cambridge in September 1774. Washington made it his headquarters from July 1775.',
  concord: 'On 19 April 1775 militia drove the regulars back at Concord’s North Bridge and pursued them.',
  salem: 'In February 1775 a raised drawbridge and a crowd held up the regulars at Salem, without a battle.',
  gloucester: 'In August 1775 townsmen fought off boats from HMS Falcon and took two dozen prisoners.',
  newburyport: 'In September 1775 Benedict Arnold’s force of about 1,100 sailed from Newburyport for the Kennebec and Quebec.',
  worcester: 'On 6 September 1774 about 4,600 militia closed the county court at Worcester.',
  plymouth: 'In 1775 a British captain with about 100 regulars at Marshfield was warned that Plymouth would fight, and did not march on it.',
  providence: 'By early 1775 militia in Rhode Island drilled most days. An April muster brought out about 2,000.',
  portsmouth: 'In December 1774 patriots raided Fort William and Mary at Portsmouth and carried off powder and cannon.',
  springfield: 'In 1774 a crowd of about 3,000 kept the new judges out of the court at Springfield.',
  ticonderoga: 'On 10 May 1775 Ethan Allen and Benedict Arnold surprised the garrison of Ticonderoga. Nobody was killed.',
};

const RANKS: [least: number, title: string, text: string][] = [
  [13, 'Founding father', 'Every town answers to you, all thirteen. Your name will be taught to children.'],
  [11, 'Founding father', 'Nearly every town answers to you. Your name will be taught to children.'],
  [9, 'Leader of the cause', 'The towns have followed you through three hard years.'],
  [6, 'Committee man', 'You were a voice in the cause, though others had to carry it further.'],
  [0, 'Forgotten name', 'The cause went on without you. Few will remember what you tried.'],
];

function promiseLines(g: Game): string[] {
  const lines: string[] = [];
  const m = g.nations.stockbridge.promise, o = g.nations.oneida.promise;
  // nothing in the game gives any land back, so this promise is never called kept
  if (m === 'given') lines.push('You gave the Mohicans your word on their land. Settlers still live on it, and your word still waits to be honored.');
  if (m === 'broken') lines.push('You did not stand by the Mohicans in their land claims.');
  if (o === 'kept' || o === 'given') lines.push('You respected the Oneida choice to stay out of the quarrel.');
  if (o === 'broken') lines.push('The Oneida told you they would stay out of the quarrel, and you pressed them to take a side.');
  return lines;
}

function bostonFate(g: Game): string {
  const base = garrison(g);
  if (base) return base.at === 'boston' ? 'Regulars still hold Boston.' : `Boston is free of regulars, but they hold ${nameOf(base.at)}.`;
  if (g.places.boston.held) return g.shut ? 'Boston is yours, though its port is still shut.' : 'Boston is free and yours.';
  return 'Boston is free of regulars, but it does not answer to you.';
}

/** what you said when independence was put, and what came of it */
function voteWords(g: Game, won: boolean): string {
  if (flagged(g, 'declared')) return won ? 'You stood for independence, and the towns stood with you.' : 'You stood for independence, but too few towns stood with you.';
  if (flagged(g, 'asked')) return won ? 'You asked the towns about independence before you answered, and they answered for you.' : 'You asked the towns about independence, and too many of them were not sure.';
  if (flagged(g, 'held-back')) return won ? 'You held back when independence was put. The towns went ahead, and you lead them without having said yes.' : 'You held back when independence was put, and others spoke in your place.';
  return '';
}

/** why it was won or lost, from the count itself */
function decided(g: Game, held: number, need: number): string {
  const towns = Object.values(g.places), { won, lost } = hid(g).fought;
  const byMen = towns.filter((p) => p.held && p.support < SPOKEN && !p.fort).length;
  const near = towns.filter((p) => !p.held && !p.fort && p.support === SPOKEN - 1 && !crownAt(g, p.id)).map((p) => p.name);
  const under = towns.filter((p) => !p.held && p.support >= SPOKEN && crownAt(g, p.id)).map((p) => p.name);
  const out: string[] = [];
  if (held >= need) {
    out.push(byMen ? `${held - byMen} of your towns are with you by choice, and ${byMen === 1 ? 'one' : count(byMen)} because your men stand there.` : 'They are with you by choice, not because your men stand there.');
  } else {
    out.push(`You were ${plural(need - held, 'town')} short.`);
    if (near.length) out.push(`${near.length > 4 ? plural(near.length, 'town') : listed(near)} ${near.length === 1 ? 'was' : 'were'} one step from yours.`);
    if (under.length) out.push(`${listed(under)} ${under.length === 1 ? 'was' : 'were'} with you, but regulars held ${under.length === 1 ? 'it' : 'them'}.`);
  }
  if (won + lost) out.push(`Of ${plural(won + lost, 'fight')} you won ${won} and lost ${lost}.`);
  return out.join(' ');
}

export function endingOf(g: Game): Ending {
  const places = Object.values(g.places);
  const held = places.filter((p) => p.held).length, won = held >= g.goal.need;
  // nobody is called a founder who would not say the word
  const [, title, rank] = RANKS.find(([least, name]) => held >= least && !(name === 'Founding father' && flagged(g, 'held-back')))!;
  const state = g.war ? 'July 1776 finds the country at war.' : 'July 1776 finds no war yet: you came this far without one.';
  return {
    won,
    result: `${won ? 'You won.' : 'You did not win.'} You hold ${held} of ${places.length} towns.`,
    title,
    text: [held >= 11 && title !== 'Founding father' ? 'Nearly every town answers to you.' : rank, voteWords(g, won), decided(g, held, g.goal.need), state, bostonFate(g)].filter(Boolean).join(' '),
    promises: promiseLines(g),
    history: 'On 2 July 1776 twelve colonies voted for independence, with New York not voting. On 4 July the Declaration was approved. The British had left Boston on 17 March.',
  };
}
