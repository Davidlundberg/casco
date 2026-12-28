/** 1776: Dorchester Heights or the last offer, then independence. History only from docs/HISTORY.md. */
import type { CardSpec } from './inner';
import { answer, coin, flag, gift, men, patience, quiet, step, wartime } from './cards-kit';
import { crownAt } from './lib';

const heights: CardSpec = {
  id: 'heights', title: 'Dorchester Heights', by: 'washington',
  text: 'Dorchester Heights are hills that look down on Boston. With cannon there, the King’s ships have no safe harbor. It must be done in one night. Or do we strike another way?',
  when: (g) => g.war && !!crownAt(g, 'boston'),
  answers: [
    answer('carts', 'Fortify in one night', [{ k: 'weaker', share: 0.25, seasons: 2 }, coin(-18)],
      'Carts roll in the dark. At dawn the works look down on Boston.', { real: true }),
    answer('assault', 'Ready an assault', [men(250), step(['boston', 'cambridge'], -1)],
      'Men crowd in for the attack. The town dreads what it will cost.'),
    answer('wait', 'Wait and save coin', [coin(15), step('leaning', -1)],
      'Nothing is risked. People tire of waiting.'),
  ],
  happened: 'On the night of 4 March 1776 Americans fortified the Heights. On 17 March the British left Boston.',
};

const free: CardSpec = {
  id: 'privateers', title: 'War on the water', by: 'hancock',
  text: 'London has stopped our trade, and its navy may now take any ship of ours. Ship owners ask for permission to capture British ships in return. What do you say?',
  when: (g) => g.war,
  answers: [
    answer('marque', 'Let them hunt', [coin(20), step(['boston'], -1)],
      'Captured ships come into port. With so many men at sea, Boston is weaker.', { real: true }),
    answer('army', 'Men for the army', [men(200), coin(-12)],
      'The sailors shoulder muskets instead.'),
    answer('ports', 'Guard our own harbors', [{ k: 'delay' }, gift('battery'), coin(-15)],
      'Guns go up on the coast, and small boats watch for sails.'),
  ],
  happened: 'The Prohibitory Act of December 1775 cut off the colonies’ trade and let the navy take their ships. The Americans answered by licensing private ships, called privateers, to capture British ones.',
};

const last: CardSpec = {
  id: 'last-offer', title: 'A last Crown offer', by: null, from: 'A letter in the King’s name',
  text: 'Lay down this work of congresses and committees, and the King’s peace is still open to you. Trade may go on as before. What is your answer?',
  answers: [
    answer('no', 'We will not', [{ k: 'choose', count: 2 }, patience(-1)],
      'Your answer is carried from town to town.', { real: true }),
    answer('talk', 'Keep London talking', [patience(1), coin(-12)],
      'Letters go back and forth, and the spring passes quietly.'),
    answer('yes', 'Trade as before', [coin(25), step('leaning', -1)],
      'The ships load again. Those who stood with you feel left.'),
  ],
  happened: 'This letter is invented, because in your story there is still peace. In the real spring of 1776 the war was a year old. In April 1776 North Carolina became the first colony to authorize independence.',
};

const independence: CardSpec = {
  id: 'independence', title: 'Independence', by: 'jadams',
  text: 'Lee of Virginia asks Congress to declare these colonies free and independent. The vote is near, and so is the count of the towns. Where do you stand?',
  answers: [
    answer('declare', 'Declare for independence', [step('leaning', 1), { k: 'bitter' }, patience(-1), flag('declared')],
      'Your name is with those who would be free. Now everyone must choose, and the governor’s friends do too.', { real: true }),
    answer('ask', 'Ask the towns first', [quiet(1), coin(-15), flag('asked')],
      'You send riders to hear the towns. While they are heard, nobody dares to press them.'),
    answer('hold', 'Hold back for peace', [{ k: 'half' }, coin(25), step(['boston', 'concord'], -1), flag('held-back')],
      'Merchants thank you with coin and cheap timber. Few others thank you.'),
  ],
  happened: 'Lee of Virginia asked for independence on 7 June 1776. On 2 July twelve colonies voted yes and New York did not vote. The Declaration was approved on 4 July.',
};

export const CARDS_76: CardSpec[][] = [
  [heights, free, last],
  wartime(independence, {
    declare: { fx: [step('leaning', 1), { k: 'bitter' }, flag('declared')] },
    hold: { fx: [{ k: 'truce' }, coin(20), step(['boston', 'concord'], -1), flag('held-back')], did: 'You will not put your name to it, and few of your own thank you. The regulars stay in camp to see what you do.' },
  }),
];
