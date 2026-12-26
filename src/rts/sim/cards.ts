/**
 * Written from docs/HISTORY.md, "1765 to October 1777", word for word: one card to a chapter. Do not reword here.
 * `effects` are the game's own: what each choice does to the fictional town's stores.
 */
import type { EventCard, SimApi, Stores } from '../types';

export interface Card extends EventCard {
  effects: Partial<Stores>[];
}
const card = (id: string, title: string, date: string, body: string, choices: [string, string][], effects: Partial<Stores>[]): Card => ({
  id, title, date, body, effects,
  choices: choices.map(([label, result], i) => ({
    label, result,
    effectText: Object.entries(effects[i]).map(([k, n]) => `${n! > 0 ? '+' : ''}${n} ${k}`).join(', ') || 'No cost.',
  })),
});

/** told with the result, since they happen after the card's night */
const ESTABROOK = 'At Lexington Prince Estabrook, an enslaved man, stood with the militia and was wounded.';
const POOR = 'Salem Poor, born enslaved, had bought his freedom. Officers praised his bravery in this fight.';

export const CARDS: Card[] = [
  card('stamp', 'The stamped paper', 'August 1765',
    'Parliament would tax newspapers, deeds and dice with stamps. A crowd is gathering at the great elm on the Neck road, with an effigy of the stamp master, Andrew Oliver.',
    [['Join at the tree', 'The crowd wrecks his house. He resigns.'], ['Bar your shutters', 'You hear it all from indoors.']],
    [{ food: -20 }, {}]),
  card('liberty', 'The press and the sloop', 'June 1768',
    'HMS Romney is short of men and takes them off boats in the harbour. Now the customs men have seized Mr Hancock\'s sloop, and her crew is towing it under the man-of-war\'s guns.',
    [['Crowd the wharf', 'A crowd turns on them. The customs men flee to the castle.'], ['Keep your boats in', 'No man is pressed. No fish comes in.']],
    [{ coin: 30 }, { food: -40 }]),
  card('pittpacket', 'The harpoon', '22 April 1769',
    'A press gang from HMS Rose boards a Marblehead brig. Michael Corbet and his mates shut themselves below with a harpoon and say they will not be taken. You are near in your fishing boat.',
    [['Stand witness', 'The court finds the killing justified.'], ['Sheer away', 'You keep your crew. Others tell the court.']],
    [{ coin: -20 }, {}]),
  card('kingstreet', 'King Street', '5 March 1770',
    'A boy, Christopher Seider, is lately dead by a customs informer\'s gun. Tonight a crowd presses a sentry and seven soldiers at the Custom House. Shots are fired. Five are dead or dying. Among the dead is Crispus Attucks, a sailor of African and Native ancestry.',
    [['Demand the troops go', 'Your name is on the town\'s protest.'], ['Urge a fair trial', 'The court clears most. Two are convicted.']],
    [{ coin: -20 }, {}]),
  card('tea', 'Three tea ships', '16 December 1773',
    'Tea lies in three ships, and the town will not let the duty be paid. Men disguised as Indians are going down to the water. Parliament will surely answer.',
    [['Carry a hatchet', 'Chests go over. The port will close.'], ['Watch from the wharf', 'You see it done and name nobody.']],
    [{ timber: -20 }, {}]),
  card('salem', 'The drawbridge', '26 February 1775',
    'Regulars are marching on Salem for the province\'s cannon. The drawbridge is up and the crowd is thick. Last autumn thousands turned out over powder. Nobody has yet fired. In 1773 and 1774, enslaved and free people petitioned Massachusetts for freedom. None succeeded.',
    [['Hold the bridge up', 'The guns are moved. The regulars later march back.'], ['Lower it at once', 'Soldiers cross into a town ready for them.']],
    [{ powder: 20 }, {}]),
  card('lexington', 'The road to Lexington', '18-19 April 1775',
    'Soldiers are marching to the bottom of the Common. The regulars mean to march on Concord. Riders must get word out, and every man with a fowling piece must be on the road by morning.',
    [['Ride with the alarm', `Towns are awake before the column arrives. ${ESTABROOK}`], ['Muster on the road', `Your company joins the fight going back. ${ESTABROOK}`]],
    [{ food: -30 }, { powder: -10 }]),
  card('ticonderoga', 'The fort on the lake', '10 May 1775',
    'The army outside Boston has few great guns. Far up Lake Champlain a small British garrison sits on many. Allen\'s Green Mountain Boys and Colonel Arnold mean to cross by night.',
    [['Leave a garrison', 'The fort is held. You have fewer men at Boston.'], ['Bring all men home', 'Your lines are stronger. Others keep the fort.']],
    [{}, {}]),
  card('siege', 'Islands and lanterns', 'May to July 1775',
    'The army rings the town. Cattle and hay on the islands feed the regulars, their light guides the ships, and someone is needed inside Boston to send word out.',
    [['Raid by whaleboat', 'Stock and hay are denied to the town.'], ['Send a man inside', 'Word comes out, until somebody talks.']],
    [{ food: 60 }, { coin: -30 }]),
  card('charlestown', 'Breed\'s Hill', '17 June 1775',
    'Men have dug a fort on Breed\'s Hill in one night. Ships and regulars are coming at it. Mohicans from Stockbridge, who want their land rights upheld, serve in the same army.',
    [['Reinforce the hill', `The line holds twice, then powder runs short. ${POOR}`], ['Guard the Neck', `You cover the men as they fall back. ${POOR}`]],
    [{ powder: -30 }, { timber: -20 }]),
  card('guntrain', 'Guns in the snow', 'November 1775 to January 1776',
    'Colonel Knox is bringing Ticonderoga\'s cannon over lake, river and mountain. He needs boats, oxen, drivers and ice thick enough to bear them. Washington waits at Cambridge.',
    [['Drive your own oxen', 'The guns come on over the mountains.'], ['Hire Springfield teams', 'Fresh crews take over where others turn home.']],
    [{ food: -40 }, { coin: -60 }]),
  card('dorchester', 'One night\'s work', '4-17 March 1776',
    'The cannon are here. If they stand on Dorchester Heights by daylight, the King\'s ships cannot lie safely in the harbour. The work must be done in one night, quietly.',
    [['Cart through the night', 'At dawn the works look down on Boston.'], ['Draw their eyes west', 'Your guns roar while others dig.']],
    [{ timber: -40 }, { powder: -20 }]),
  card('northern', 'The road from Canada', 'June to August 1777',
    'Ticonderoga is lost and Burgoyne is coming for the Hudson. Trees across his road will slow him. Oneida choose your side; Mohawk, to guard their lands, hold to the King.',
    [['Fell the road', 'His army crawls, and eats its stores.'], ['March to Bennington', 'Militia break his foraging force.']],
    [{ timber: -30 }, { food: -60 }]),
  card('saratoga', 'Saratoga', '19 September to 17 October 1777',
    'Gates holds Bemis Heights above the Hudson. Burgoyne must break through or starve. Boston is free but short of goods, and every man sent west leaves work undone at home.',
    [['Send the militia', 'They help close the ring at Saratoga.'], ['Keep them working', 'Boston is supplied. Others close the ring.']],
    [{ food: -60 }, { coin: 80 }]),
];
export const EVENTS: Record<string, EventCard> = Object.fromEntries(CARDS.map((c) => [c.id, c]));

export const STORY: SimApi['STORY'] = {
  age1: 'Shawmut. A spring, three hills and a narrow neck, in the country of the Massachusett. Build houses and plant before winter.',
  age2: 'A town. Wharves reach into the harbour, a fort guards the channel, and French war calls for your ships.',
  age3: 'A city. Long Wharf, the Town House and Faneuil Hall are busy, and Parliament wants its share.',
  age4: 'War. Regulars hold the town and the country is in arms around it. Get guns, keep secrets, take the heights.',
  won: '17 October 1777. Burgoyne\'s army lays down its arms by the Hudson. The road from Canada is broken. In November the prisoners march into Cambridge. The war goes on.',
  lost: 'Your people are scattered and your works are lost. Elsewhere the story went on: Boston was freed, and in October 1777 Burgoyne surrendered at Saratoga.',
};
/** the turning point before the end: shown when dorchester is done */
export const EVACUATION = '17 March 1776. With guns on Dorchester Heights, the King\'s army and many loyalists sail for Halifax. Boston is free, battered and short of nearly everything.';
