/** 1773: the governor's letters, committees in the towns, the tea. It cannot be war yet, so no card has a war form. History only from docs/HISTORY.md. */
import type { CardSpec } from './inner';
import { answer, coin, flag, gift, patience, step } from './cards-kit';

const NUMBER = ['none', 'one', 'two', 'three'];

const letters: CardSpec = {
  id: 'letters', title: 'The governor’s letters', by: 'franklin',
  text: 'I send you private letters written by Thomas Hutchinson, the King’s governor in Massachusetts. They could turn the people against him. I ask that they not be printed. What will you do?',
  answers: [
    answer('print', 'Print them', [{ k: 'choose', count: 3 }, patience(-1), { k: 'calm', weight: 'quarter', seasons: null }, flag('printed')],
      'The letters are in every hand. London will want to know who sent them.', { real: true }),
    answer('trusted', 'Show them to trusted men', [step(['boston'], 1), step(['salem'], -1)],
      'Your friends in Boston are sure of you now. The governor hears of it and works on Salem.'),
    answer('back', 'Send them back unused', [{ k: 'calm', weight: 'whole', seasons: 4 }, step(['concord'], -1)],
      'Franklin’s word is good in London. In Concord they wanted a fight.'),
  ],
  happened: 'Franklin asked that the letters not be published. They were printed in June 1773, and the assembly petitioned to have Hutchinson removed.',
};

const committees: CardSpec = {
  id: 'committees', title: 'Committees in the towns', by: 'adams',
  text: 'Boston has a committee to write to the towns. Many have answered. How shall we bind them closer?',
  answers: [
    answer('riders', 'Send riders to them', [gift('committee'), coin(-6)],
      'Riders go out with letters, and one more town gives its committee a room to meet in.'),
    answer('papers', 'Fill the newspapers', [gift('press'), patience(-1)],
      'One more town prints your side of it every week. The governor reads it too.'),
    answer('quiet', 'Build quietly at home', [{ k: 'half' }, step(['cambridge'], -1)],
      'Your own works rise cheaply this season. Cambridge hears little from you.'),
  ],
  happened: 'Boston set up a committee of correspondence in November 1772, and over 100 towns followed. In March 1773 Virginia formed a committee to write to the other colonies.',
};

const tea: CardSpec = {
  id: 'tea', title: 'The tea ships', by: 'adams',
  text: 'Three ships lie at the wharf in Boston with taxed tea. The town will not let the duty be paid. What is your word?',
  answers: [
    answer('destroy', 'Destroy the tea', [step('ports', 1), patience(-2), flag('tea')],
      'The chests go into the harbor. No one gives a name.', { real: true }),
    answer('resign', 'Make the tea agents resign', [patience(1), step(['charlestown', 'cambridge'], 1), step(['salem'], -1)],
      'The agents give way and the ships go home. Some in Salem call it a bargain.', {
        needs: { ok: (g) => g.places.boston.support >= 3, say: (g) => `Needs Boston at three steps. It is at ${NUMBER[Math.max(0, g.places.boston.support)]}.` },
      }),
    answer('land', 'Let it land, under lock', [coin(20), step(['charlestown', 'salem'], -1)],
      'The tea is stored and trade goes on through the winter. Many are ashamed of it.'),
  ],
  happened: 'On 16 December 1773 men destroyed the tea at Boston. Parliament answered by shutting the port from 1 June 1774. In New York and Philadelphia the tea agents resigned and the ships went back. In Charleston the tea was landed and held.',
};

export const CARDS_73: CardSpec[][] = [[letters], [committees], [tea]];
