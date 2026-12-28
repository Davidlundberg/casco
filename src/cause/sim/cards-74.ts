/** 1774: Franklin's hearing, the closed port, a congress, powder in winter. History only from docs/HISTORY.md. */
import type { PlaceId } from '../types';
import type { CardSpec } from './inner';
import { answer, coin, flagged, gift, income, men, patience, quiet, regulars, step, wartime } from './cards-kit';

const ROUND_BOSTON: PlaceId[] = ['charlestown', 'cambridge', 'salem'];
const HOME = 'In January 1774 Franklin was insulted before the King’s advisers, the Privy Council, and lost his place at the post office. He stayed on, left London in March 1775 and reached Philadelphia in May.';

const disgrace: CardSpec = {
  id: 'disgrace', title: 'Franklin is shamed', by: 'franklin',
  text: 'The King’s advisers insulted me over those letters. They will not remove Governor Hutchinson, and I have lost my place at the post office. Shall I stay in London, or come home?',
  when: (g) => flagged(g, 'printed') && g.people.franklin.at === 'london',
  answers: [
    answer('stay', 'Stay and bear it', [patience(1), coin(-10)],
      'You send money to keep him there. He goes on talking to men who will listen.', { real: true }),
    answer('home', 'Come home to us', [{ k: 'person', id: 'franklin', does: 'home' }, step(ROUND_BOSTON, 1)],
      'He takes ship for Philadelphia, and his story travels ahead of him.'),
    answer('answer', 'Print his answer', [step('leaning', 1), patience(-1)],
      'Towns that lean your way are angry for him. London reads it too.'),
  ],
  happened: HOME,
};

const stayOrCome: CardSpec = {
  id: 'franklin-asks', title: 'Stay or come home', by: 'franklin',
  text: 'The ministers still open their doors to me, though less warmly. I can go on here, or come home and work among you. Which do you want?',
  when: (g) => g.people.franklin.at === 'london',
  answers: [
    answer('stay', 'Stay in London', [patience(1), coin(-10)],
      'You send money to keep him there. He goes on talking to men who will listen.', { real: true }),
    answer('home', 'Come home to us', [{ k: 'person', id: 'franklin', does: 'home' }, step(ROUND_BOSTON, 1)],
      'He takes ship for Philadelphia. Nobody of his weight is left in London.'),
    answer('funds', 'Stay, and spend little', [coin(10), step(['charlestown'], -1)],
      'He stays on his own purse. Charlestown thinks you have gone soft.'),
  ],
  happened: HOME,
};

const portShut = (pay: string, paid: string, when: CardSpec['when']): CardSpec => ({
  id: 'port', title: 'The port is shut', by: 'revere',
  text: 'No ship may load or land at Boston. Men stand idle on the wharves and the town must eat. What shall we do for them?',
  when,
  answers: [
    answer('carts', 'Ask the towns for food', [step(['boston'], 1), step('inland', 1), coin(-15)],
      'Carts and droves come down the roads, and the givers feel it is their quarrel too.', { real: true }),
    answer('pay', pay, [patience(1), step('ports', -1)], paid),
    answer('arm', 'Put idle men to drill', [men(200), step(['boston'], -1)],
      'The idle men fill your companies. Their families go hungry.'),
  ],
  happened: 'From 1 June 1774 the harbor was closed until the tea was paid for. Towns as far off as Georgia sent aid.',
});
/** the port can shut for other bold acts, and then there is no tea to pay for */
const PORTS = [
  portShut('Offer to pay for tea', 'London hears that you will make amends. The seaports call it surrender.', (g) => g.shut && flagged(g, 'tea')),
  portShut('Promise London good order', 'London hears that the towns will be quiet. The seaports call it surrender.', (g) => g.shut),
];

const agents: CardSpec = {
  id: 'agents', title: 'The tea agents', by: 'hutchinson', from: 'Thomas Hutchinson, before he sails',
  text: 'I sail for England. The merchants who were to sell the tea ask to trade in peace. Will your people let them be?',
  when: (g) => !flagged(g, 'tea'),
  answers: [
    answer('be', 'Let them trade', [coin(15), step(['boston'], -1)],
      'Trade goes on and your purse fills. The hotheads grumble.'),
    answer('shun', 'Have the towns shun them', [step(['salem', 'newburyport'], 1), coin(-10)],
      'No one buys from them, and the ports to the north grow bolder for it. Trade is thin.'),
    answer('promise', 'Promise them safety', [patience(1), step(['charlestown', 'cambridge'], -1)],
      'London hears that order holds. Your neighbors think you too polite.'),
  ],
  happened: 'Hutchinson sailed on 1 June 1774 and never returned. After Boston destroyed the tea, Parliament closed the port from that same day.',
};

const government: CardSpec = {
  id: 'government', title: 'A new government', by: 'gage', from: 'General Gage, governor',
  text: 'Parliament has decided that you no longer elect the governor’s council, and that your towns may meet less often. I expect the courts to sit and the peace to be kept.',
  answers: [
    answer('courts', 'Close the county courts', [step('inland', 1), patience(-1)],
      'Crowds fill the court yards and the judges go home.', { real: true }),
    answer('meet', 'Meet, but break nothing', [gift('meeting'), coin(-8)],
      'The towns go on meeting and call it something else. One of them builds a house for it.'),
    answer('obey', 'Keep the peace', [patience(1), coin(10), step('leaning', -1)],
      'The governor has his quiet. Your friends wonder what you are for.'),
  ],
  happened: 'The Massachusetts Government Act of May 1774 took away the elected council and limited town meetings. Crowds then closed the courts, as at Worcester.',
};

const congress: CardSpec = {
  id: 'congress', title: 'A congress is called', by: 'jadams',
  text: 'The colonies are to meet at Philadelphia. We may ask them for a boycott, or for more. What shall our delegates carry?',
  answers: [
    answer('boycott', 'Ask for a boycott', [step('ports', 1), coin(-18)],
      'Your delegates carry it. The seaports take heart, though trade costs you dear.'),
    answer('resolves', 'Carry a bold protest', [{ k: 'choose', count: 3 }, men(100), patience(-1)],
      'Your protest is read out in Philadelphia. London will not miss the meaning.', { real: true }),
    answer('home', 'Send only good wishes', [coin(12), patience(1), step('inland', -1)],
      'Your purse is full and London is easier. The farm towns feel left out.'),
  ],
  happened: 'The First Continental Congress met on 5 September 1774. It backed the Suffolk Resolves, a protest drafted by Joseph Warren, and in October it agreed on a boycott of British goods.',
};

const powder: CardSpec = {
  id: 'powder', title: 'Powder at Portsmouth', by: 'revere',
  text: 'The fort at Portsmouth holds the King’s powder, and few men guard it. The town may move first. Do they go?',
  when: (g) => g.places.portsmouth.store === 'crown',
  answers: [
    answer('take', 'Storm the little fort', [{ k: 'store', at: 'portsmouth', whose: 'us' }, step(['portsmouth'], 1), patience(-1)],
      'The fort fires its cannon, but your men get in. The barrels are carried off.', { real: true }),
    answer('watch', 'Watch and wait', [patience(1), step(['portsmouth'], -1)],
      'The powder stays where it is. Portsmouth wonders if you will ever act.'),
    answer('buy', 'Buy powder, drill men', [men(150), coin(-18)],
      'You pay for what you might have taken, and your companies grow.'),
  ],
  happened: 'In December 1774 patriots raided Fort William and Mary, taking about 100 barrels of powder and then 16 cannon. The defenders fired three cannon.',
};

const bridge: CardSpec = {
  id: 'bridge', title: 'The drawbridge', by: 'revere',
  when: regulars,
  text: 'Regulars may come to Salem for its cannon. The town has a drawbridge and a temper. What shall they do?',
  answers: [
    answer('hide', 'Raise the bridge', [step(['salem'], 2), patience(-1)],
      'The bridge goes up and the guns go into hiding.', { real: true }),
    answer('let', 'Let them look', [patience(1), step(['salem'], -1)],
      'They find little and march home. Salem feels you gave way.'),
    answer('move', 'Cart the guns inland', [{ k: 'cache', near: 'salem' }, coin(-12)],
      'Teamsters haul guns and powder inland by night.'),
  ],
  happened: 'In February 1775 regulars marched on Salem for cannon. The drawbridge was raised while the guns were hidden. After a standoff they crossed a short way and left without them.',
};

const snow: CardSpec = {
  id: 'snow', title: 'A quiet winter', by: null, from: 'A letter from your committees',
  text: 'Snow closes the roads. No regulars are in the country, and men have time on their hands. What shall they do with it?',
  answers: [
    answer('drill', 'Drill through the winter', [{ k: 'drill' }, coin(-10)],
      'They drill in barns and on frozen commons.', { real: true }),
    answer('trade', 'Cut wood and sell it', [income(5, 3, 'Winter wood'), step(['cambridge'], -1)],
      'The sleds go out loaded and come home with coin. Cambridge hears more of prices than of rights.'),
    answer('build', 'Build while it is cheap', [{ k: 'half' }, step(['providence'], -1)],
      'Beams go up in the snow. Providence had hoped for a visit.'),
  ],
  happened: 'By early 1775 militia in Rhode Island drilled most days. An April muster brought out about 2,000.',
};

export const CARDS_74: CardSpec[][] = [
  [disgrace, stayOrCome],
  [
    ...PORTS.flatMap((card) => wartime(card, { pay: { title: 'Sell what you can', fx: [coin(15), step('ports', -1)], did: 'Some cargo slips past. The seaports say you look to your own purse.' } })),
    ...wartime(agents, { promise: { fx: [coin(10), step(['charlestown', 'cambridge'], -1)], did: 'The merchants pay for your protection. Your neighbors think you too polite.' } }),
    ...wartime(government, {
      courts: { fx: [step('inland', 1), coin(-10)], did: 'Crowds fill the court yards and the judges go home.' },
      obey: { title: 'Keep your heads down', fx: [coin(10), step('leaning', -1)], did: 'Trade goes on quietly. Your friends wonder what you are for.' },
    }),
  ],
  wartime(congress, {
    resolves: { fx: [{ k: 'choose', count: 3 }, men(100), coin(-15)], did: 'Your protest is read out in Philadelphia. Raising men costs money.' },
    home: { fx: [quiet(1), coin(12), step('inland', -1)], did: 'Your purse is full, and the governor’s friends rest. The farm towns feel left out.' },
  }),
  [
    ...wartime(powder, {
      take: { fx: [{ k: 'store', at: 'portsmouth', whose: 'us' }, step(['portsmouth'], 1), coin(-10)], did: 'The barrels are carried off. The men who did it want paying.' },
      watch: { fx: [coin(10), step(['portsmouth'], -1)], did: 'You save your coin. Portsmouth wonders if you will ever act.' },
    }),
    ...wartime(bridge, {
      hide: { fx: [step(['salem'], 2), coin(-10)], did: 'The bridge goes up and the guns go into hiding.' },
      let: { fx: [coin(10), step(['salem'], -1)], did: 'They find little and pay for their lodging. Salem feels you gave way.' },
    }),
    snow,
  ],
];
