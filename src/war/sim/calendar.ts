/** Real events on their real dates. Every word here is backed by docs/HISTORY.md ("The long road"). */
import type { FixedEvent } from './calendar-types';

export const CALENDAR: FixedEvent[] = [
  // 1765
  {
    id: 'braintree', year: 1765, month: 9, by: 'jadams',
    title: 'Braintree speaks',
    text: 'I have drafted Braintree’s orders against the Stamp Act. It takes our consent to taxes and our trial by jury. Shall other towns have them?',
    choices: [
      { key: 'send', title: 'Send them to every town', fx: { influence: -2, lean: { inland: 6 } }, real: true },
      { key: 'printers', title: 'Print them for all colonies', fx: { coin: -3, colonies: 5, temper: 3 } },
      { key: 'keep', title: 'Let each town find its way', fx: { influence: 1, temper: -3 } },
    ],
  },
  {
    id: 'stamp-congress', year: 1765, month: 10, by: 'adams',
    title: 'Nine colonies meet',
    text: 'Word from New York: nine colonies are meeting on the Stamp Act. They hold that only our own assemblies may tax us. How hard do we lean on them?',
    choices: [
      { key: 'resolve', title: 'Back their resolutions', fx: { colonies: { ri: 8, ct: 8, ny: 8, nj: 8, pa: 8, de: 8, md: 8, sc: 8 }, will: -3 }, real: true },
      { key: 'absent', title: 'Court the colonies not there', fx: { coin: -4, colonies: { nh: 10, va: 10, nc: 10, ga: 10 } } },
      { key: 'home', title: 'Mind our own towns', fx: { lean: { all: 4 } } },
    ],
  },
  {
    id: 'stamp-act', year: 1765, month: 11, by: 'adams',
    title: 'The Stamp Act is in force',
    text: 'The Stamp Act is law from this day. Boston crowds have already hanged the stamp man in effigy and wrecked Hutchinson’s house. What now?',
    arrive: { colonies: 5, temper: 5 },
    choices: [
      { key: 'crowd', title: 'Keep the streets hot', fx: { will: -8, temper: 10, lean: { ports: 6 } }, real: true },
      { key: 'petition', title: 'Petition London lawfully', fx: { temper: -8, influence: 3, will: 3 } },
      { key: 'quiet', title: 'Keep our heads and coin', fx: { coin: 4, temper: -3, lean: { all: -3 } } },
    ],
    mirror: { title: 'The Stamp Act', happened: 'The act took force on 1 November 1765. Crowds had already attacked the stamp distributor in Boston, and nine colonies had met in New York against it. Parliament repealed it in March 1766.' },
  },
  // 1766
  {
    id: 'franklin-commons', year: 1766, month: 2, by: 'franklin',
    title: 'Franklin before the Commons',
    text: 'The Commons have called me to answer on the Stamp Act. Asked our pride now, I mean to say: to wear old clothes till we make new. Shall I speak boldly?',
    choices: [
      { key: 'bold', title: 'Speak boldly', fx: { will: -10, colonies: 5 }, real: true },
      { key: 'soft', title: 'Soothe the members', fx: { temper: -8, will: -3 } },
      { key: 'money', title: 'Send him funds to win friends', fx: { coin: -6, will: -12 } },
    ],
  },
  {
    id: 'repeal', year: 1766, month: 3, by: 'franklin',
    title: 'Repealed, with a sting',
    text: 'Word from London: the Stamp Act is repealed. With it comes an act claiming power to bind the colonies in all cases whatsoever.',
    arrive: { will: -5, temper: -10 },
    choices: [
      { key: 'cheer', title: 'Ring the bells', fx: { temper: -5, lean: { all: 4 } } },
      { key: 'warn', title: 'Warn of the sting', fx: { influence: -2, colonies: 8, temper: 5 } },
      { key: 'trade', title: 'Get the ships moving', fx: { coin: 6, lean: { ports: -3 } } },
    ],
    mirror: { title: 'Repeal', happened: 'Parliament repealed the Stamp Act in March 1766 and passed the Declaratory Act with it, claiming power to legislate for the colonies in all cases whatsoever.' },
  },
  {
    id: 'ny-quarters', year: 1766, month: 12, by: 'jadams',
    title: 'New York will not pay',
    text: 'New York’s assembly has again refused to supply the King’s troops in full, as the Quartering Act asks. Do we stand beside them?',
    choices: [
      { key: 'back', title: 'Send our support', fx: { influence: -2, colonies: { ny: 15 }, temper: 5 } },
      { key: 'lawyers', title: 'Argue it as a matter of law', fx: { colonies: { ny: 5, nj: 5, pa: 5 }, influence: -1 } },
      { key: 'stay', title: 'Keep out of it', fx: { temper: -5, colonies: { ny: -5 } } },
    ],
  },
  // 1767
  {
    id: 'townshend', year: 1767, month: 6, by: 'franklin',
    title: 'New duties',
    text: 'Word from London: new duties on glass, lead, paint, paper and tea, and a board of customs to sit in Boston to collect them.',
    arrive: { temper: 5, will: 5, colonies: 5 },
    choices: [
      { key: 'refuse', title: 'Stir a refusal to buy', fx: { coin: -5, will: -8, colonies: 8 }, real: true },
      { key: 'write', title: 'Answer them in print', fx: { influence: -2, colonies: 6, temper: -3 } },
      { key: 'smuggle', title: 'Land goods past the board', fx: { coin: 8, temper: 8 } },
    ],
  },
  {
    id: 'ny-restrained', year: 1767, month: 7, by: 'franklin',
    title: 'An assembly is silenced',
    text: 'Word from London: New York’s assembly may pass no laws until it supplies the troops. If they can bar one assembly, they can bar ours.',
    arrive: { colonies: { ny: 8 } },
    choices: [
      { key: 'alarm', title: 'Raise the alarm everywhere', fx: { influence: -3, colonies: 8, temper: 5 } },
      { key: 'counsel', title: 'Counsel New York to settle', fx: { temper: -6, colonies: { ny: -5 }, coin: 2 } },
      { key: 'towns', title: 'Warn our own towns', fx: { lean: { inland: 6 } } },
    ],
  },
  // 1768
  {
    id: 'circular', year: 1768, month: 2, by: 'adams',
    title: 'A letter to every assembly',
    text: 'Otis and I have a letter against the new duties, for the House to send every colony. London will not like it. Send it?',
    choices: [
      { key: 'send', title: 'Send the letter', fx: { colonies: { nj: 10, ct: 10, va: 10 }, temper: 8 }, real: true },
      { key: 'mild', title: 'Send a milder petition', fx: { influence: 2, colonies: 5, temper: -3 } },
      { key: 'hold', title: 'Wait for a better day', fx: { temper: -8, lean: { all: -3 } } },
    ],
  },
  {
    id: 'liberty', year: 1768, month: 6, by: 'hancock',
    title: 'They have seized my sloop',
    text: 'The customs men have taken my sloop Liberty. A great crowd is on the docks and it is in an ugly mood. What shall it do?',
    arrive: { temper: 5 },
    choices: [
      { key: 'court', title: 'Fight it in court', fx: { coin: -4, temper: -8, influence: 2 }, real: true },
      { key: 'crowd', title: 'Let the crowd have its way', fx: { temper: 12, will: -5, lean: { ports: 8 } } },
      { key: 'pay', title: 'Settle quietly', fx: { coin: -8, temper: -10 } },
    ],
  },
  {
    id: 'troops-land', year: 1768, month: 10, by: 'revere', when: ['troops'],
    title: 'Regulars on the Common',
    text: 'The regulars have come ashore and marched to the Common. Boston has soldiers at its doors now. How do we meet them?',
    arrive: { temper: 5, will: 3, lean: { boston: 5 } },
    choices: [
      { key: 'press', title: 'Tell the colonies of it', fx: { influence: -3, colonies: 10 } },
      { key: 'taunt', title: 'Make their stay hateful', fx: { temper: 12, will: -6 } },
      { key: 'order', title: 'Keep the town orderly', fx: { temper: -10, lean: { boston: -3 } } },
    ],
    mirror: { title: 'The troops land', happened: 'Regulars landed in Boston on 1 October 1768 and marched to the Common. In March 1770, after soldiers fired on a crowd, the two regiments were moved out to Castle William.' },
  },
  {
    id: 'stanwix', year: 1768, month: 11, by: 'adams',
    title: 'A line at Fort Stanwix',
    text: 'The Six Nations and Sir William Johnson have set a boundary line. The Oneida argued for their own hold on the carrying place. They have aims of their own.',
    choices: [
      { key: 'kirkland', title: 'Help Kirkland’s mission', fx: { coin: -4, powder: 2, influence: 1 } },
      { key: 'land', title: 'Speak against land grabbers', fx: { influence: -2, colonies: { ny: -5 }, lean: { inland: -3, ticonderoga: 10 } } },
      { key: 'leave', title: 'Leave them their own counsel', fx: { influence: 1 } },
    ],
  },
  // 1769
  {
    id: 'virginia-69', year: 1769, month: 5, by: 'adams',
    title: 'Virginia joins the refusal',
    text: 'Virginia’s Burgesses say only Virginia may tax Virginians. Their governor sent them home, and they met to agree not to import.',
    arrive: { colonies: { va: 12 } },
    choices: [
      { key: 'hold', title: 'Hold our merchants to theirs', fx: { coin: -5, will: -8, colonies: 6 }, real: true },
      { key: 'write', title: 'Write to the other colonies', fx: { influence: -3, colonies: 10 } },
      { key: 'ease', title: 'Let trade breathe', fx: { coin: 7, will: 6, lean: { ports: 4 } } },
    ],
  },
  {
    id: 'bernard', year: 1769, month: 8, by: 'adams',
    title: 'Bernard sails home',
    text: 'Governor Bernard has left for England. Hutchinson now acts as governor. Do we welcome him or watch him?',
    choices: [
      { key: 'watch', title: 'Set a watch on him', fx: { influence: -2, lean: { boston: 6 } } },
      { key: 'bells', title: 'Make a feast of the parting', fx: { coin: -3, temper: 5, lean: { ports: 6 } } },
      { key: 'court', title: 'Give the new man a chance', fx: { temper: -8, coin: 3, lean: { all: -3 } } },
    ],
  },
  // 1770
  {
    id: 'seider', year: 1770, month: 2, by: 'warren',
    title: 'A boy is shot',
    text: 'A customs man has shot dead a boy, Christopher Seider. The town is raw with it. How shall we bury him?',
    arrive: { temper: 5 },
    choices: [
      { key: 'great', title: 'A great public funeral', fx: { coin: -3, temper: 8, lean: { boston: 8, ports: 4 } } },
      { key: 'court', title: 'Leave it to the courts', fx: { temper: -6, influence: 2 } },
      { key: 'ride', title: 'Carry the story abroad', fx: { influence: -3, colonies: 8, temper: 3 } },
    ],
  },
  {
    id: 'massacre', year: 1770, month: 3, by: 'revere', when: ['troops'],
    title: 'Blood in the street',
    text: 'The soldiers have fired into a crowd. Five are dead. The town wants the troops gone, and some want far more than that.',
    arrive: { temper: 8, will: 5, colonies: 8, flag: 'massacre' },
    choices: [
      { key: 'withdraw', title: 'Demand the troops move out', fx: { temper: -8, influence: 3, lean: { boston: 6 } }, real: true },
      { key: 'print', title: 'Send the picture everywhere', fx: { coin: -4, colonies: 12, temper: 8, will: -5 } },
      { key: 'calm', title: 'Clear the streets', fx: { temper: -12, lean: { boston: -5 } } },
    ],
    mirror: { title: 'The Massacre', happened: 'On 5 March 1770 soldiers fired on a Boston crowd and killed five. At the town’s demand both regiments were moved to Castle William.' },
  },
  {
    id: 'partial-repeal', year: 1770, month: 4, by: 'franklin',
    title: 'All gone but the tea',
    text: 'Word from London: the duties on glass, lead, paint and paper are repealed. The tea duty stays, and so does the customs board.',
    arrive: { temper: -8 },
    choices: [
      { key: 'trade', title: 'Take up trade again', fx: { coin: 8, will: 5 }, real: true },
      { key: 'hold', title: 'Hold out until tea goes too', fx: { coin: -6, will: -8, lean: { ports: -5 }, colonies: 5 } },
      { key: 'teaonly', title: 'Refuse only the tea', fx: { coin: 3, will: -3, influence: 1 } },
    ],
  },
  {
    id: 'trials', year: 1770, month: 12, by: 'jadams', when: ['massacre'],
    title: 'The soldiers stand trial',
    text: 'The soldiers need a lawyer, and I am asked. Facts are stubborn things. A fair trial may cost us friends in the street. Shall I defend them?',
    choices: [
      { key: 'defend', title: 'Defend them well', fx: { temper: -12, will: 3, colonies: 10, lean: { boston: -5 }, note: 'John Adams defended the soldiers.' }, real: true },
      { key: 'aside', title: 'Leave them to others', fx: { temper: 8, lean: { boston: 8 }, trust: { jadams: -10 } } },
    ],
    mirror: { title: 'The trials', happened: 'John Adams led the defence. Captain Preston and six soldiers were acquitted. Two were found guilty of manslaughter and branded on the thumb.' },
  },
  // 1771
  {
    id: 'governor', year: 1771, month: 3, by: 'adams',
    title: 'Hutchinson is governor',
    text: 'Hutchinson’s commission as governor has come from the King. How shall we meet him?',
    choices: [
      { key: 'stir', title: 'Keep the quarrel alive', fx: { influence: -2, temper: 6, lean: { inland: 6 } } },
      { key: 'build', title: 'Use the calm to prosper', fx: { coin: 6, temper: -5, lean: { all: -3 } } },
      { key: 'friends', title: 'Tend our friends abroad', fx: { coin: -3, colonies: 8 } },
    ],
  },
  {
    id: 'spy-press', year: 1771, month: 11, by: 'warren',
    title: 'The Spy on trial',
    text: 'The Massachusetts Spy has attacked the governor. He means to have the printer charged. A grand jury will decide.',
    choices: [
      { key: 'press', title: 'Stand by the press', fx: { influence: 2, temper: 6, lean: { boston: 5 } }, real: true },
      { key: 'fund', title: 'Buy the printers more type', fx: { coin: -5, influence: 4 } },
      { key: 'temper', title: 'Ask him to soften his pen', fx: { temper: -8, influence: -1 } },
    ],
  },
  // 1772
  {
    id: 'gaspee', year: 1772, month: 6, by: 'revere',
    title: 'The Gaspee burns',
    text: 'Rhode Islanders have boarded the revenue schooner Gaspee, aground, and burned her. The Crown will want names.',
    arrive: { temper: 10, colonies: { ri: 10 } },
    choices: [
      { key: 'silence', title: 'Let nobody know anything', fx: { will: -6, lean: { providence: 10 } }, real: true },
      { key: 'praise', title: 'Praise the deed in print', fx: { temper: 8, will: -5, colonies: 6 } },
      { key: 'disown', title: 'Disown such violence', fx: { temper: -10, colonies: { ri: -8 } } },
    ],
    mirror: { title: 'The Gaspee', happened: 'On the night of 9 June 1772 Rhode Islanders burned the revenue schooner Gaspee. A Crown commission could not gather evidence, and no one was sent to England for trial.' },
  },
  {
    id: 'committee', year: 1772, month: 11, by: 'adams',
    title: 'Who pays the judges',
    text: 'The Crown will pay the governor and judges now, not our assembly. I want a committee in Boston to write to every town.',
    arrive: { temper: 3 },
    choices: [
      { key: 'form', title: 'Form the committee', fx: { influence: 4, lean: { inland: 8 }, temper: 5 }, real: true },
      { key: 'petition', title: 'Petition against the salaries', fx: { temper: -5, influence: 2 } },
      { key: 'save', title: 'Keep our means for now', fx: { coin: 4, lean: { all: -3 } } },
    ],
    mirror: { title: 'Committees of correspondence', happened: 'In November 1772 Boston set up a committee of correspondence after the Crown took over the judges’ pay. More than 100 towns formed their own.' },
  },
  // 1773
  {
    id: 'tea-act', year: 1773, month: 5, by: 'franklin',
    title: 'The East India tea',
    text: 'Word from London: the East India Company may now send tea straight to its own agents in America, with the duty still on it.',
    arrive: { temper: 3, will: 3 },
    choices: [
      { key: 'agents', title: 'Press the agents to resign', fx: { influence: -2, temper: 6, colonies: { ny: 8, pa: 8, sc: 8 } }, real: true },
      { key: 'warn', title: 'Warn buyers off the tea', fx: { coin: -3, lean: { all: 5 }, will: -3 } },
      { key: 'sell', title: 'Let merchants take it', fx: { coin: 8, will: 5, lean: { ports: -8 } } },
    ],
  },
  {
    id: 'letters', year: 1773, month: 6, by: 'franklin',
    title: 'The governor’s letters',
    text: 'I sent home private letters of Hutchinson and Oliver and asked that they not be published. Your people want them in print.',
    choices: [
      { key: 'print', title: 'Print the letters', fx: { temper: 8, lean: { all: 8 }, trust: { franklin: -8 } }, real: true },
      { key: 'honour', title: 'Keep faith with Franklin', fx: { trust: { franklin: 10 }, will: -5 } },
      { key: 'recall', title: 'Petition for his removal', fx: { influence: -3, colonies: 8 } },
    ],
  },
  {
    id: 'tea', year: 1773, month: 12, by: 'adams',
    title: 'The tea ships',
    text: 'The tea lies at the wharf. New York and Philadelphia have made their tea agents resign. Our ships are still here. What is your word?',
    choices: [
      { key: 'dump', title: 'Destroy the tea', fx: { temper: 15, will: -8, lean: { ports: 8 }, flag: 'tea-dumped', note: 'The tea went into Boston harbour.' }, real: true },
      { key: 'guard', title: 'Let it sit under guard', fx: { temper: -5, influence: -2, lean: { boston: -5 } } },
      { key: 'land', title: 'Let it land and be locked up', fx: { temper: -10, will: 5, coin: 4 } },
    ],
    mirror: { title: 'The tea', happened: 'On 16 December 1773 Boston destroyed the East India tea. Elsewhere it was sent back, or in Charleston landed and held by the customs.' },
  },
  // 1774
  {
    id: 'cockpit', year: 1774, month: 1, by: 'franklin',
    title: 'Abused in the Cockpit',
    text: 'I stood before the Privy Council while I was abused over those letters. Your petition is refused and my post office place is gone.',
    arrive: { will: 5, trust: { franklin: 8 } },
    choices: [
      { key: 'stay', title: 'Ask him to stay in London', fx: { coin: -4, will: -8 } },
      { key: 'tell', title: 'Publish the insult', fx: { temper: 5, colonies: 8 } },
      { key: 'ignore', title: 'Spend nothing on London', fx: { coin: 3, will: 3 } },
    ],
  },
  {
    id: 'port-act', year: 1774, month: 6, by: 'warren', when: ['tea-dumped'],
    title: 'The port is shut',
    text: 'From this month Boston harbour is closed until the tea is paid for. General Gage has come as governor. The town will go hungry.',
    arrive: { temper: 5, will: 5, colonies: 12, lean: { inland: 8 } },
    choices: [
      { key: 'relief', title: 'Raise relief for the town', fx: { coin: -5, colonies: 10, lean: { boston: 8 } }, real: true },
      { key: 'pay', title: 'Offer to pay for the tea', fx: { coin: -10, temper: -15, will: -3, colonies: -8 } },
      { key: 'defy', title: 'Call for an end to all trade', fx: { will: -10, temper: 8, lean: { ports: -8 } } },
    ],
    mirror: { title: 'The port is shut', happened: 'From 1 June 1774 the Boston Port Act closed the harbour until the tea was paid for. Gage had arrived as governor in May.' },
  },
  {
    id: 'congress-call', year: 1774, month: 6, by: 'adams',
    title: 'A call for a congress',
    text: 'Virginia members want a general congress. I can lock the House door at Salem against the governor’s man while we choose delegates.',
    choices: [
      { key: 'lock', title: 'Lock the door and choose', fx: { influence: 3, colonies: 10, temper: 6 }, real: true },
      { key: 'gage', title: 'Ask the governor’s leave', fx: { temper: -8, colonies: -5 } },
      { key: 'riders', title: 'Send riders to all colonies', fx: { coin: -6, colonies: 15 } },
    ],
  },
  {
    id: 'government-act', year: 1774, month: 8, by: 'warren',
    title: 'Our charter is cut',
    text: 'Parliament has taken away our elected council and bound our town meetings. Crowds are closing the courts, as at Worcester.',
    arrive: { temper: 5, will: 3, lean: { inland: 8 }, colonies: 5 },
    choices: [
      { key: 'courts', title: 'Shut the Crown’s courts', fx: { temper: 10, will: -8, lean: { worcester: 10, springfield: 10 } }, real: true },
      { key: 'meet', title: 'Keep town meetings going', fx: { influence: 3, temper: 3 } },
      { key: 'obey', title: 'Protest but obey', fx: { temper: -12, will: 8, lean: { all: -5 } } },
    ],
  },
  {
    id: 'powder-alarm', year: 1774, month: 9, by: 'revere', when: ['troops', '!war'],
    title: 'The powder is gone',
    text: 'Gage has taken the province’s powder. Thousands marched on Cambridge with their guns before they learned that nobody had been shot.',
    arrive: { powder: -4, temper: 5 },
    choices: [
      { key: 'ready', title: 'Keep the men ready', fx: { coin: -5, temper: 8, lean: { inland: 8 } }, real: true },
      { key: 'buy', title: 'Buy powder and hide it', fx: { coin: -8, powder: 8, temper: 3 } },
      { key: 'home', title: 'Send them home quietly', fx: { temper: -10, lean: { inland: -4 } } },
    ],
  },
  {
    id: 'congress', year: 1774, month: 9, by: 'jadams', when: ['congress'],
    title: 'Congress and the Resolves',
    text: 'Word from Philadelphia: twelve colonies sit, all but Georgia. Revere has brought Warren’s Suffolk Resolves. Shall we press them?',
    choices: [
      { key: 'resolves', title: 'Press for the Resolves', fx: { influence: -3, temper: 8, will: -10, colonies: 10 }, real: true },
      { key: 'petition', title: 'Lead with a petition', fx: { temper: -8, colonies: { ny: 10, pa: 10, de: 10, sc: 10 } } },
      { key: 'boycott', title: 'Ask only for a boycott', fx: { will: -6, coin: -3, colonies: 8 } },
    ],
    mirror: { title: 'The First Congress', happened: 'Twelve colonies met in Philadelphia in September 1774. Congress endorsed the Suffolk Resolves and in October agreed a boycott of British goods from 1 December.' },
  },
  {
    id: 'fort-wm', year: 1774, month: 12, by: 'revere', when: ['!war'],
    title: 'Portsmouth storms the fort',
    text: 'Portsmouth men have stormed Fort William and Mary and carried off powder and cannon. Shots were fired. Shall we share, or cheer?',
    arrive: { temper: 6, colonies: { nh: 10 } },
    choices: [
      { key: 'share', title: 'Ask for a share of powder', fx: { powder: 6, influence: -2 } },
      { key: 'cheer', title: 'Praise them loudly', fx: { temper: 6, lean: { portsmouth: 12 } } },
      { key: 'hush', title: 'Keep it quiet', fx: { temper: -5, powder: 2 } },
    ],
  },
  // 1775
  {
    id: 'salem', year: 1775, month: 2, by: 'warren', when: ['troops', '!war'],
    title: 'The bridge at Salem',
    text: 'Regulars have come to Salem for cannon. The guns are being hidden and the drawbridge is up. What shall the crowd do?',
    choices: [
      { key: 'bridge', title: 'Stall them at the bridge', fx: { temper: 5, will: -5, lean: { salem: 12 } }, real: true },
      { key: 'yield', title: 'Give up a few old guns', fx: { temper: -8, powder: -2 } },
      { key: 'muster', title: 'Call in the county in arms', fx: { coin: -4, temper: 12, lean: { salem: 8, newburyport: 8 } } },
    ],
  },
  {
    id: 'conciliatory', year: 1775, month: 3, by: 'franklin',
    title: 'An offer and a net',
    text: 'Word from London: North would spare taxes to a colony that pays its share on Parliament’s terms. Parliament also bars New England from the fisheries.',
    arrive: { coin: -4, temper: 3, lean: { ports: 5 } },
    choices: [
      { key: 'refuse', title: 'Refuse the offer', fx: { colonies: 8, temper: 6, will: -3 }, real: true },
      { key: 'talk', title: 'Keep the offer talking', fx: { temper: -12, colonies: -6, will: -5 } },
      { key: 'fish', title: 'Help the idle fishermen', fx: { coin: -7, lean: { gloucester: 12, plymouth: 12 } } },
    ],
  },
  {
    id: 'march-orders', year: 1775, month: 4, by: 'warren', when: ['troops', '!war'],
    title: 'Gage has his orders',
    text: 'Orders from London have reached Gage: act, and arrest the leaders of our Congress. We watch for his column. What do you do?',
    arrive: { temper: 12 },
    choices: [
      { key: 'move', title: 'Move the stores and watch', fx: { coin: -4, influence: 2, lean: { concord: 10 } }, real: true },
      { key: 'muster', title: 'Stand the minute men to', fx: { coin: -5, temper: 8, lean: { inland: 8 } } },
      { key: 'lie-low', title: 'Lie low and give no cause', fx: { temper: -15, lean: { all: -5 } } },
    ],
    mirror: { title: 'April 1775', happened: 'Gage received London’s orders on 14 April. On the 19th his column marched to Concord. Most stores had been moved. The regulars fought their way back to Boston under fire.' },
  },
  {
    id: 'heights', year: 1775, month: 6, by: 'warren', when: ['war'],
    title: 'The heights of Charlestown',
    text: 'Three new British generals are in Boston with more men. A committee of ours advises works on Bunker Hill. Shall we dig?',
    arrive: { temper: 3 },
    choices: [
      { key: 'dig', title: 'Fortify the heights', fx: { powder: -6, will: -10, lean: { charlestown: 8 } }, real: true },
      { key: 'save', title: 'Husband our powder', fx: { powder: 4, lean: { charlestown: -8 } } },
      { key: 'gather', title: 'Call in more men first', fx: { coin: -6, lean: { all: 4 } } },
    ],
  },
  {
    id: 'washington', year: 1775, month: 7, by: 'washington', when: ['war', 'congress'],
    title: 'Washington takes command',
    text: 'Congress has taken the army as its own and given me the command. I am come to Cambridge. Tell me what I may count upon.',
    arrive: { colonies: { va: 12 } },
    choices: [
      { key: 'support', title: 'Give him your full support', fx: { coin: -6, colonies: 10, trust: { washington: 10 } }, real: true },
      { key: 'ours', title: 'Keep our own captains', fx: { lean: { all: 5 }, colonies: -8, trust: { washington: -15 } } },
    ],
  },
  {
    id: 'olive', year: 1775, month: 7, by: 'jadams', when: ['congress'],
    title: 'One more petition',
    text: 'Congress is sending the King a last petition for peace. I doubt it will move him. Do we lend it our names with a good grace?',
    choices: [
      { key: 'sign', title: 'Back the petition', fx: { temper: -6, colonies: { ny: 10, pa: 10, nj: 10, md: 10 } }, real: true },
      { key: 'scorn', title: 'Say it is too late', fx: { temper: 8, will: -5, colonies: -6 } },
      { key: 'london', title: 'Pay agents to press it', fx: { coin: -7, will: -12 } },
    ],
  },
  {
    id: 'falmouth', year: 1775, month: 10, by: 'adams', when: ['war'],
    title: 'Falmouth burns',
    text: 'The navy has burned Falmouth, to the eastward. Every seaport now wonders if it is next.',
    arrive: { colonies: 8, will: 3, lean: { ports: -5 } },
    choices: [
      { key: 'ships', title: 'Arm ships of our own', fx: { coin: -8, will: -8, lean: { newburyport: 8 } } },
      { key: 'guns', title: 'Guard the harbours', fx: { powder: -5, lean: { ports: 8 } } },
      { key: 'news', title: 'Send the tale to London', fx: { influence: -3, will: -6 } },
    ],
  },
  {
    id: 'prohibitory', year: 1775, month: 12, by: 'jadams',
    title: 'All trade cut off',
    text: 'The King has called us rebels, and now Parliament cuts off our trade. Any ship of ours may be seized as an enemy’s.',
    arrive: { coin: -5, colonies: 10, will: 3 },
    choices: [
      { key: 'prizes', title: 'Send out privateers', fx: { coin: 8, temper: 6, will: -3 }, real: true },
      { key: 'make', title: 'Make what we lack', fx: { coin: -5, powder: 6 } },
      { key: 'peace', title: 'Keep a door open to talks', fx: { temper: -10, colonies: -8 } },
    ],
  },
  // 1776
  {
    id: 'common-sense', year: 1776, month: 1, by: 'adams',
    title: 'Common Sense',
    text: 'A pamphlet called Common Sense is out in Philadelphia, unsigned. It is selling in great numbers, and people talk of parting from Britain.',
    arrive: { colonies: 10 },
    choices: [
      { key: 'spread', title: 'Spread it in every town', fx: { coin: -5, colonies: 10, lean: { all: 5 }, temper: 5 }, real: true },
      { key: 'careful', title: 'Do not frighten the timid', fx: { temper: -6, colonies: { ny: 8, md: 8, de: 8 } } },
    ],
    mirror: { title: 'Common Sense', happened: 'Thomas Paine’s pamphlet appeared unsigned in Philadelphia on 10 January 1776. It sold in great numbers and strengthened the case for independence.' },
  },
  {
    id: 'knox-guns', year: 1776, month: 1, by: 'knox', when: ['war'],
    title: 'A noble train of artillery',
    text: 'Ticonderoga’s guns are coming over lake, river and mountain on sleds. They are near the camp. Where do you want them?',
    choices: [
      { key: 'lines', title: 'Bring them up to the lines', fx: { coin: -5, powder: -4, will: -10, lean: { cambridge: 8 } }, real: true },
      { key: 'coast', title: 'Send some to the seaports', fx: { coin: -3, lean: { ports: 8 } } },
      { key: 'hold', title: 'Hold them until we have powder', fx: { powder: 5, will: 3 } },
    ],
    mirror: { title: 'Knox’s guns', happened: 'Henry Knox hauled Ticonderoga’s artillery to the army over the winter of 1775 to 1776. In March the guns went up to Dorchester Heights.' },
  },
  {
    id: 'dorchester', year: 1776, month: 3, by: 'washington', when: ['war', 'congress'],
    title: 'The heights at Dorchester',
    text: 'Guns on Dorchester Heights would command the King’s ships. It must be done in one night, or not at all. What say you?',
    choices: [
      { key: 'night', title: 'Fortify them in one night', fx: { coin: -6, powder: -6, will: -15 }, real: true },
      { key: 'wait', title: 'Wait and gather powder', fx: { powder: 6, will: 5 } },
    ],
    mirror: { title: 'Dorchester Heights', happened: 'On the night of 4 March 1776 the Americans put guns on Dorchester Heights. The ships could not lie safely under them, and on 17 March the British left Boston.' },
  },
  {
    id: 'halifax', year: 1776, month: 4, by: 'adams',
    title: 'North Carolina moves first',
    text: 'Word from the south: North Carolina has passed resolves at Halifax for independence. It is the first colony to do so.',
    arrive: { colonies: { nc: 15 } },
    choices: [
      { key: 'follow', title: 'Stir the others to follow', fx: { influence: -3, colonies: 10 } },
      { key: 'slow', title: 'Do not rush the middle', fx: { colonies: { ny: 8, pa: 8 }, temper: -5 } },
    ],
  },
  {
    id: 'declaration', year: 1776, month: 7, by: 'jadams', when: ['congress'],
    title: 'Independence',
    text: 'Lee has moved it and I have seconded. The question is whether these colonies are free and independent states. How do you vote?',
    choices: [
      { key: 'aye', title: 'Vote for independence', fx: { colonies: 15, will: -10, temper: 15, lean: { all: 6 }, note: 'We voted for independence.' }, real: true },
      { key: 'delay', title: 'Wait until all are ready', fx: { colonies: { ny: 10, pa: 8, md: 8 }, lean: { all: -4 } } },
      { key: 'terms', title: 'Seek terms once more', fx: { temper: -15, colonies: -12, will: -5 } },
    ],
    mirror: { title: 'Independence', happened: 'On 2 July 1776 twelve colonies voted for independence, New York not voting. On 4 July Congress approved the Declaration.' },
  },
  {
    id: 'crisis', year: 1776, month: 12, by: 'washington', when: ['war', 'congress'],
    title: 'The times that try us',
    text: 'The enemy holds New York and my army is worn thin. Paine has a new paper, The American Crisis. I mean to cross the Delaware.',
    arrive: { colonies: -5 },
    choices: [
      { key: 'cross', title: 'Cross and strike at Trenton', fx: { powder: -6, will: -12, colonies: 12 }, real: true },
      { key: 'winter', title: 'Rest the army this winter', fx: { coin: 4, powder: 4, will: 6 } },
      { key: 'print', title: 'Put Paine in every hand', fx: { coin: -6, lean: { all: 6 }, colonies: 5 } },
    ],
  },
];
