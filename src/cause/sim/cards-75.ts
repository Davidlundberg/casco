/** 1775: the march, London's offer, the King's refusal, the guns or a pamphlet. History only from docs/HISTORY.md. */
import type { CardSpec } from './inner';
import { answer, coin, gift, income, men, patience, quiet, regulars, step, wartime } from './cards-kit';
import { companies } from './lib';

const march: CardSpec = {
  id: 'march', title: 'The regulars mean to march', by: 'revere',
  text: 'Boats are being made ready. The regulars mean to march on our powder, soon. How shall we meet them?',
  when: regulars,
  answers: [
    answer('riders', 'Call out every town', [men(200), coin(-12)],
      'Riders go through the night and men take down their guns.', { real: true }),
    answer('hide', 'Hide the powder', [{ k: 'hide', seasons: 3 }, step(['concord'], -1)],
      'Barrels go into barns, cellars and plowed fields. Concord is uneasy: the regulars may still come and look.'),
    answer('spy', 'Set watchers on them', [{ k: 'spies', seasons: 2 }, step(['boston'], -1)],
      'You learn their roads and hours, and they find fewer guides. In Boston, men fear the watching will hang them.'),
  ],
  happened: 'Riders carried the alarm on 18 April 1775. War began at Lexington and Concord the next day. At Lexington Prince Estabrook, an enslaved man, stood with the militia and was wounded.',
};

const banks: CardSpec = {
  id: 'banks', title: 'No more fishing', by: 'hancock',
  text: 'London means to close the North Atlantic to our fishing boats, and to let us trade only with Britain and its islands. The fishing towns will go hungry. What do we do?',
  answers: [
    answer('relief', 'Feed the fishing towns', [step(['gloucester', 'plymouth', 'salem', 'newburyport'], 1), coin(-18)],
      'Grain goes down to the harbors, and the fishermen remember who sent it.'),
    answer('arm', 'Enlist the idle fishermen', [{ k: 'company', at: 'gloucester', men: 300 }, patience(-1)],
      'Men with nothing to catch take up arms.'),
    answer('smuggle', 'Fish anyway, by night', [income(7, 4, 'Fishing by night'), patience(-1)],
      'Boats slip past by night and come home with silver.'),
  ],
  happened: 'In March 1775 the New England Restraining Act let New England trade only with Britain, Ireland and the British West Indies. From July it also closed the North Atlantic to its fishing boats.',
};

const offer: CardSpec = {
  id: 'offer', title: 'London makes an offer', by: 'adams',
  text: 'Lord North offers to stop taxing any colony that pays its share of defense and government, on terms Parliament approves. Do we take it?',
  answers: [
    answer('refuse', 'Refuse it flat', [{ k: 'choose', count: 3 }, patience(-1)],
      'Your friends are glad to hear it said aloud.', { real: true }),
    answer('take', 'Take the offer', [patience(2), coin(10), step('leaning', -1)],
      'London breathes easier. Men who have risked much feel sold.'),
    answer('terms', 'Ask for better terms', [patience(1), coin(-10)],
      'Your agents carry it over the sea and buy a little more time.'),
  ],
  happened: 'Lord North made the offer in February 1775. Congress rejected it in July.',
};

const refusal: CardSpec = {
  id: 'refusal', title: 'The King refuses', by: 'jadams',
  text: 'Congress sent the King a petition for peace. He will not receive it, and says the colonies are in rebellion. How shall we answer?',
  answers: [
    answer('arm', 'Arm for what comes', [men(200), coin(-15)],
      'Your companies fill and drill. The purse is light.'),
    answer('print', 'Print the King’s words', [gift('press'), patience(-1)],
      'Men read that they are rebels, and many decide they might as well be. One more town sets up a press for it.'),
    answer('again', 'Plead once more', [patience(1), step('inland', -1)],
      'London hears a soft voice. The farm towns hear it too, and frown.'),
  ],
  happened: 'Congress sent the Olive Branch Petition in July 1775. On 23 August the King proclaimed the colonies in rebellion and would not receive it.',
};

const guns: CardSpec = {
  id: 'guns', title: 'The guns at the lake', by: 'knox',
  text: 'Ticonderoga’s cannon lie idle. With sleds, oxen and ice they can be hauled over the mountains. What shall I do?',
  when: (g) => g.places.ticonderoga.held && companies(g).some((c) => !c.guns),
  answers: [
    answer('haul', 'Haul them to the army', [{ k: 'guns', near: 'cambridge' }, coin(-18)],
      'The sleds creak east across the snow toward the army.', { real: true }),
    answer('teams', 'Show them to the towns', [step(['springfield', 'worcester'], 1), { k: 'weaker', share: 0.1, seasons: 2 }, coin(-12)],
      'The road towns cheer the guns. Word of them runs ahead of the sleds, and the regulars lose heart.'),
    answer('keep', 'Keep them at the fort', [coin(15), step(['cambridge'], -1)],
      'The oxen go back to farm work. Cambridge had hoped for those guns.'),
  ],
  happened: 'Knox chose nearly 60 cannon and brought them by boat and sled, hiring new crews at Springfield. They reached the army in late January 1776.',
};

const pamphlet: CardSpec = {
  id: 'pamphlet', title: 'Common Sense', by: 'jadams',
  text: 'A pamphlet with no name on it says plainly what few would say: it is time to break with the King and be a country of our own. Shall we put our weight behind it?',
  answers: [
    answer('spread', 'Put it everywhere', [{ k: 'choose', count: 3 }, coin(-15)],
      'It is read aloud in taverns and barns.', { real: true }),
    answer('soft', 'Say little of it', [patience(1), coin(10), step('press', -1)],
      'You stay the careful one. Those who print for you feel let down.'),
    answer('drill', 'Read it to the companies', [{ k: 'drill' }, step('ports', -1)],
      'The men cheer, and drill as if they had a country. Merchants in the ports draw back.'),
  ],
  happened: 'Common Sense, by Thomas Paine, was printed unsigned in Philadelphia on 10 January 1776 and sold in great numbers.',
};

export const CARDS_75: CardSpec[][] = [
  [
    ...wartime(march, {}),
    ...wartime(banks, {
      arm: { fx: [{ k: 'company', at: 'gloucester', men: 300 }, coin(-12)], did: 'Men with nothing to catch take up arms, and must be fed.' },
      smuggle: { fx: [income(7, 4, 'Fishing by night'), step(['gloucester'], -1)], did: 'Boats slip past by night. Gloucester pays when a boat is lost.' },
    }),
  ],
  wartime(offer, {
    refuse: { fx: [{ k: 'choose', count: 3 }, coin(-8)], did: 'Your friends are glad to hear it said aloud.' },
    take: { fx: [coin(20), step('leaning', -1)], did: 'Money eases your way. Men who have risked much feel sold.' },
    terms: { fx: [quiet(2), coin(-10)], did: 'While there is talk of terms, the governor’s friends stay at home.' },
  }),
  wartime(refusal, {
    print: { fx: [gift('press'), quiet(1), coin(-12)], did: 'Men read that they are rebels, and many decide they might as well be. One more town sets up a press for it.' },
    again: { fx: [income(6, 3, 'Merchants for peace'), step('inland', -1)], did: 'Merchants who want peace open their purses. The farm towns frown.' },
  }),
  [
    ...wartime(guns, {}),
    ...wartime(pamphlet, { soft: { fx: [coin(10), step('press', -1)], did: 'You stay the careful one. Those who print for you feel let down.' } }),
  ],
];
