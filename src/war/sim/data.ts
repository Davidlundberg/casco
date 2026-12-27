/** The places, people, colonies and nations. */
import type { PersonId, TownId, War } from '../types';

export type BuildKind = 'wharf' | 'fishery' | 'shipyard' | 'meeting' | 'press' | 'committee' | 'powder' | 'smithy'
  | 'drill' | 'storehouse' | 'battery' | 'hospital' | 'cellars' | 'watch' | 'fur';

export interface TownSpec {
  name: string; at: [number, number] | null; edge?: 'west' | 'north' | 'south';
  roads: TownId[]; lean: number; gives: string; port: boolean;
  cover: number; ground: string;
  /** starting size */
  size: 1 | 2 | 3 | 4;
  places: number;
  builds: BuildKind[];
}

const at = (x: number, y: number): [number, number] => [x / 1024, y / 1536];
const t = (name: string, pos: [number, number] | null, roads: TownId[], lean: number, gives: string, port: boolean,
  cover: number, ground: string, size: 1 | 2 | 3 | 4, places: number, builds: BuildKind[], edge?: TownSpec['edge']): TownSpec =>
  ({ name, at: pos, roads, lean, gives, port, cover, ground, size, places, builds, edge });

export const TOWNS: Record<TownId, TownSpec> = {
  boston: t('Boston', at(740, 625), ['cambridge', 'charlestown'], 45, 'The great port, its presses and its people', true, 0.35, 'the Neck and the town streets', 4, 8,
    ['wharf', 'shipyard', 'press', 'committee', 'meeting', 'hospital', 'cellars', 'watch', 'smithy', 'storehouse']),
  charlestown: t('Charlestown', at(735, 410), ['boston', 'cambridge', 'salem'], 50, 'A ferry and a hill facing Boston', true, 0.25, 'the hill above the river', 2, 4,
    ['wharf', 'battery', 'shipyard', 'meeting', 'storehouse']),
  cambridge: t('Cambridge', at(372, 545), ['boston', 'charlestown', 'concord', 'worcester', 'plymouth', 'providence'], 55, 'Where an army can gather', false, 0.15, 'the college fields', 2, 5,
    ['drill', 'press', 'committee', 'hospital', 'meeting', 'storehouse']),
  concord: t('Concord', at(372, 340), ['cambridge', 'worcester'], 60, 'Stores and country powder', false, 0.2, 'the bridge and stone walls', 1, 4,
    ['powder', 'drill', 'storehouse', 'cellars', 'meeting', 'smithy']),
  salem: t('Salem', at(690, 250), ['charlestown', 'gloucester', 'newburyport'], 30, 'Ships and ironwork', true, 0.2, 'the drawbridge', 2, 5,
    ['wharf', 'fishery', 'shipyard', 'smithy', 'battery', 'meeting', 'press']),
  gloucester: t('Gloucester', at(822, 190), ['salem'], 15, 'Coin from its fishing fleet', true, 0.15, 'the harbour rocks', 2, 4,
    ['wharf', 'fishery', 'shipyard', 'meeting', 'storehouse']),
  newburyport: t('Newburyport', at(505, 160), ['salem', 'portsmouth'], 25, 'A river port that builds ships', true, 0.15, 'the river bank', 2, 4,
    ['wharf', 'shipyard', 'fishery', 'meeting', 'smithy']),
  worcester: t('Worcester', at(295, 725), ['cambridge', 'concord', 'springfield', 'providence'], 46, 'Country militia and the road west', false, 0.1, 'the hill road', 2, 5,
    ['meeting', 'drill', 'smithy', 'press', 'committee', 'powder', 'storehouse']),
  plymouth: t('Plymouth', at(592, 940), ['cambridge', 'providence'], 5, 'Coin from its fishing boats', true, 0.1, 'the shore', 1, 4,
    ['wharf', 'fishery', 'meeting', 'storehouse']),
  providence: t('Providence', at(170, 1115), ['cambridge', 'worcester', 'plymouth'], 40, 'Merchants and drilled militia', true, 0.15, 'the riverside', 3, 5,
    ['wharf', 'shipyard', 'press', 'meeting', 'committee', 'drill', 'smithy']),
  portsmouth: t('Portsmouth', null, ['newburyport'], 20, 'A harbour with a fort and powder', true, 0.2, 'the river forts', 2, 4,
    ['wharf', 'shipyard', 'battery', 'storehouse', 'meeting', 'powder'], 'north'),
  springfield: t('Springfield', null, ['worcester', 'ticonderoga'], 30, 'The road west: furs, powder and the river trade', false, 0.1, 'the river meadows', 1, 4,
    ['powder', 'smithy', 'storehouse', 'meeting', 'fur', 'drill'], 'west'),
  ticonderoga: t('Ticonderoga', null, ['springfield'], -90, 'A fort full of cannon', false, 0.2, 'the old fort walls', 1, 4,
    ['battery', 'storehouse', 'fur'], 'west'),
};
export const TOWN_IDS = Object.keys(TOWNS) as TownId[];
export const SIZE_NAMES = ['village', 'town', 'port town', 'city'] as const;

export const PEOPLE: Record<PersonId, { name: string; side: 'us' | 'crown'; role: string; skill: string; at: TownId | null; trust: number }> = {
  adams: { name: 'Samuel Adams', side: 'us', role: 'Politician', skill: 'Rouses a town or a colony, and raises the temper', at: 'boston', trust: 75 },
  jadams: { name: 'John Adams', side: 'us', role: 'Lawyer', skill: 'Keeps things lawful and wins the careful', at: 'boston', trust: 65 },
  hancock: { name: 'John Hancock', side: 'us', role: 'Merchant', skill: 'Money, ships and trade routes', at: 'boston', trust: 70 },
  revere: { name: 'Paul Revere', side: 'us', role: 'Silversmith and rider', skill: 'Spy rings, warnings and night work', at: 'boston', trust: 80 },
  warren: { name: 'Joseph Warren', side: 'us', role: 'Doctor', skill: 'Keeps the cause and the men together', at: 'boston', trust: 70 },
  knox: { name: 'Henry Knox', side: 'us', role: 'Bookseller who studies guns', skill: 'Guns, and moving them', at: 'boston', trust: 65 },
  franklin: { name: 'Benjamin Franklin', side: 'us', role: 'Agent in London', skill: 'Wears down the will of London', at: null, trust: 60 },
  church: { name: 'Benjamin Church', side: 'us', role: 'Doctor of the committee', skill: 'Trusted by all who sit on the committee', at: 'boston', trust: 75 },
  washington: { name: 'George Washington', side: 'us', role: 'Commander in chief', skill: 'Turns a crowd into an army', at: null, trust: 60 },
  gage: { name: 'Thomas Gage', side: 'crown', role: 'General of the regulars', skill: 'Holds what the Crown holds', at: null, trust: 0 },
  hutchinson: { name: 'Thomas Hutchinson', side: 'crown', role: 'Crown official', skill: 'His letters show the other side', at: null, trust: 0 },
};
export const PERSON_IDS = Object.keys(PEOPLE) as PersonId[];
/** Henry Knox joins the cause in 1771 */
export const KNOX_FROM = 68;

export const COLONIES: [string, string, number][] = [
  ['ma', 'Massachusetts', 80], ['nh', 'New Hampshire', 40], ['ri', 'Rhode Island', 48], ['ct', 'Connecticut', 46], ['ny', 'New York', 28], ['nj', 'New Jersey', 26], ['pa', 'Pennsylvania', 30],
  ['de', 'Delaware', 26], ['md', 'Maryland', 30], ['va', 'Virginia', 42], ['nc', 'North Carolina', 28], ['sc', 'South Carolina', 28], ['ga', 'Georgia', 16],
];
export const COLONY_IDS = COLONIES.map((c) => c[0]);
export const WITH_US = 60;

export type NationId = 'stockbridge' | 'oneida' | 'mohawk';
export const NATIONS: { id: NationId; name: string; stance: string; wants: string; towns: TownId[] }[] = [
  { id: 'stockbridge', name: 'Stockbridge Mohicans', stance: 'Open to hearing you', wants: 'Their land claims heard fairly', towns: ['springfield', 'worcester'] },
  { id: 'oneida', name: 'Oneida', stance: 'Wary of a quarrel that is not theirs', wants: 'Fair trade and to be left in peace', towns: ['springfield', 'ticonderoga'] },
  { id: 'mohawk', name: 'Mohawk', stance: 'Holding to their own counsel', wants: 'To keep their country and their own friendships', towns: ['springfield', 'ticonderoga'] },
];

export type CommanderId = 'ward' | 'stark' | 'greene' | 'arnold';
export const COMMANDERS: Record<CommanderId, { leader: string; name: string; town: TownId; men: number; drill: number; says: string }> = {
  ward: { leader: 'Artemas Ward', name: "Ward's militia", town: 'cambridge', men: 600, drill: 30, says: 'I am not a well man, but I will command from my bed if I must.' },
  stark: { leader: 'John Stark', name: "Stark's New Hampshire men", town: 'portsmouth', men: 600, drill: 45, says: 'I have fought before. Call, and New Hampshire comes.' },
  greene: { leader: 'Nathanael Greene', name: "Greene's Rhode Islanders", town: 'providence', men: 700, drill: 40, says: 'Rhode Island will send men. I can run a camp.' },
  arnold: { leader: 'Benedict Arnold', name: "Arnold's volunteers", town: 'worcester', men: 500, drill: 40, says: 'I want to do something, not wait. Give me men.' },
};
export const MAX_ARMIES = 4;

/** the two companies already under arms in 1765 */
export const START_COMPANIES: [CommanderId, number][] = [['ward', 300], ['greene', 250]];
/** what already stands when the war opens: Boston is the great town of the province */
export const START_BUILT: Partial<Record<TownId, [BuildKind, 1 | 2][]>> = {
  boston: [['wharf', 2], ['press', 1], ['meeting', 1], ['shipyard', 1]],
  charlestown: [['wharf', 1]], cambridge: [['meeting', 1]], salem: [['wharf', 1]], gloucester: [['fishery', 1]],
  newburyport: [['shipyard', 1]], worcester: [['meeting', 1]], providence: [['wharf', 1]], portsmouth: [['wharf', 1]],
};
/** how many roads a person can cover in a turn */
export const RIDERS: Partial<Record<PersonId, number>> = { revere: 5 };
export const WALK = 3;

/** what the difficulty changes */
export const LEVELS: Record<War['level'], {
  coin: number; powder: number; influence: number;
  /** how well the player's work takes: leans from orders, and London's will */
  warm: number; sting: number;
  /** how strong the Crown is: the garrison and every fleet */
  might: number; settle: number; arrest: number; riskStep: number;
  /** what London's will wins back each season, and how fast colonies drift back */
  recover: number; drift: number;
  /** what a boycott takes from London's will each season */
  boycott: number;
  /** the share of London's recovery that goes on in spite of a boycott */
  stubborn: number;
  /** the chance London pushes the general to march once it grows uneasy */
  push: number;
  /** in war: all the regulars London will ever send after the first, and the most that can stand in Boston */
  fleet: number;
  most: number;
  /** union needs London's will under this */
  unionWill: number;
  /** how hard the news bites: London's will, the colonies, the temper */
  news: { will: number; colonies: number; temper: number };
  /** the share of all the regulars sent that is lost each month they are shut in */
  hunger: number;
  /** how many men for each regular it takes to shut them in */
  hold: number;
}> = {
  easy: { coin: 18, powder: 10, influence: 9, warm: 1.15, sting: 1.1, might: 0.8, settle: 1.6, arrest: 0.3, riskStep: -1, recover: 1, drift: 0.06, boycott: 1, stubborn: 0.5, unionWill: 60, push: 0.35, fleet: 4000, most: 7000, news: { will: 0.3, colonies: 0.25, temper: 0.55 }, hunger: 0.06, hold: 1 },
  fair: { coin: 13, powder: 7, influence: 6, warm: 0.85, sting: 1, might: 0.9, settle: 1.2, arrest: 0.45, riskStep: 0, recover: 2.2, drift: 0.03, boycott: 0.5, stubborn: 1, unionWill: 60, push: 0.55, fleet: 8000, most: 10500, news: { will: 0.18, colonies: 0.16, temper: 0.6 }, hunger: 0.052, hold: 1.3 },
  hard: { coin: 10, powder: 5, influence: 4, warm: 0.7, sting: 1, might: 1.05, settle: 0.9, arrest: 0.6, riskStep: 0, recover: 3.6, drift: 0.035, boycott: 0.5, stubborn: 1, unionWill: 45, push: 0.55, fleet: 14000, most: 11500, news: { will: 0.15, colonies: 0.13, temper: 0.65 }, hunger: 0.042, hold: 1.85 },
};
