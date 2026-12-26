import type { PersonId, TownId } from '../types';

export interface TownSpec {
  name: string; at: [number, number] | null; edge?: 'west' | 'north' | 'south';
  roads: TownId[]; lean: number; gives: string; port: boolean;
  /** how much the ground helps whoever holds it */
  cover: number; ground: string;
  builds: Build[];
}
export type Build = 'meeting' | 'powder' | 'wharf' | 'drill' | 'works' | 'press' | 'cellars' | 'watch' | 'committee' | 'hospital' | 'smithy' | 'storehouse';

const at = (x: number, y: number): [number, number] => [x / 1024, y / 1536];
const t = (name: string, pos: [number, number] | null, roads: TownId[], lean: number, gives: string,
  port: boolean, cover: number, ground: string, builds: Build[], edge?: TownSpec['edge']): TownSpec =>
  ({ name, at: pos, roads, lean, gives, port, cover, ground, builds, edge });

export const TOWNS: Record<TownId, TownSpec> = {
  boston: t('Boston', at(740, 625), ['cambridge', 'charlestown'], 45, 'The port and its people', true, 0.35, 'the Neck and the town streets', ['press', 'cellars', 'watch', 'committee', 'hospital']),
  charlestown: t('Charlestown', at(735, 410), ['boston', 'cambridge', 'salem'], 50, 'A ferry and a hill facing Boston', true, 0.25, 'the hill above the river', ['works', 'wharf']),
  cambridge: t('Cambridge', at(372, 545), ['boston', 'charlestown', 'concord', 'worcester', 'plymouth', 'providence'], 55, 'Where the army can gather', false, 0.15, 'the college fields', ['drill', 'hospital', 'press']),
  concord: t('Concord', at(372, 340), ['cambridge', 'worcester'], 60, 'Provincial stores', false, 0.2, 'the bridge and stone walls', ['powder', 'drill', 'storehouse']),
  salem: t('Salem', at(690, 250), ['charlestown', 'gloucester', 'newburyport'], 30, 'Cannon to hide, and ships', true, 0.2, 'the drawbridge', ['wharf', 'smithy', 'works']),
  gloucester: t('Gloucester', at(822, 190), ['salem'], 15, 'Coin from its harbour', true, 0.15, 'the harbour rocks', ['wharf', 'meeting', 'storehouse']),
  newburyport: t('Newburyport', at(505, 160), ['salem', 'portsmouth'], 25, 'A river port', true, 0.15, 'the river bank', ['wharf', 'meeting', 'smithy']),
  worcester: t('Worcester', at(295, 725), ['cambridge', 'concord', 'springfield', 'providence'], 46, 'Country militia and the road west', false, 0.1, 'the hill road', ['meeting', 'drill', 'smithy']),
  plymouth: t('Plymouth', at(592, 940), ['cambridge', 'providence'], 5, 'Coin from its harbour', true, 0.1, 'the shore', ['wharf', 'meeting']),
  providence: t('Providence', at(170, 1115), ['cambridge', 'worcester', 'plymouth'], 40, 'Drilled militia and merchants', true, 0.15, 'the riverside', ['wharf', 'press', 'meeting']),
  portsmouth: t('Portsmouth', null, ['newburyport'], 20, 'Powder and cannon from its fort', true, 0.2, 'the river forts', ['works', 'storehouse'], 'north'),
  springfield: t('Springfield', null, ['worcester', 'ticonderoga'], 0, 'A powder store on the road west', false, 0.1, 'the river meadows', ['powder', 'smithy', 'meeting'], 'west'),
  ticonderoga: t('Ticonderoga', null, ['springfield'], -90, 'A fort full of cannon', false, 0.2, 'the old fort walls', ['works'], 'west'),
};
export const TOWN_IDS = Object.keys(TOWNS) as TownId[];

/** each has a price or a risk; `done` is the plain name kept in Town.built */
export const BUILDS: Record<Build, { title: string; does: string; coin: number; powder?: number; done: string }> = {
  meeting: { title: 'Raise a meeting house', does: 'Warms +10 now, +4 a season; another town cools', coin: 4, done: 'meeting house' },
  powder: { title: 'Set up a powder mill', does: '+2 powder a season; regulars may seize it', coin: 6, done: 'powder mill' },
  wharf: { title: 'Build out the wharf', does: '+2 coin a season; draws British ships', coin: 5, done: 'wharf' },
  drill: { title: 'Lay out a drill ground', does: 'Drill +10 a season here; draws the regulars', coin: 4, done: 'drill ground' },
  works: { title: 'Build a battery', does: 'Defenders here lose a third fewer', coin: 3, powder: 2, done: 'battery' },
  press: { title: 'Set up a press', does: 'All towns warm +2 a season; +200 regulars', coin: 5, done: 'press' },
  cellars: { title: 'Hide arms in cellars', does: '800 men at first shot; the powder stays hidden', coin: 2, powder: 3, done: 'hidden arms' },
  watch: { title: 'Set men to watch Gage', does: 'His plans known for sure; 1 coin a season', coin: 2, done: 'watch' },
  committee: { title: 'Open a committee room', does: 'Sending people costs 1 coin less; +150 regulars', coin: 4, done: 'committee room' },
  hospital: { title: 'Fit out a hospital', does: 'One man in 15 returns; 1 coin a season', coin: 5, done: 'hospital' },
  smithy: { title: 'Set up a smithy', does: '+200 men each enlisting here; draws the regulars', coin: 4, done: 'smithy' },
  storehouse: { title: 'Build a storehouse', does: '+1 coin, +1 powder a season; draws regulars', coin: 5, done: 'storehouse' },
};

/** what a town gives, once, the day it comes over to us */
export const GIFTS: Partial<Record<TownId, { coin?: number; powder?: number; men?: number; from: string }>> = {
  charlestown: { men: 200, from: 'men from across the ferry' }, salem: { powder: 4, from: 'hidden away with its cannon' },
  gloucester: { coin: 5, from: 'from its harbour' }, newburyport: { coin: 5, from: 'from the river port' },
  plymouth: { coin: 5, from: 'from its harbour' }, providence: { men: 300, from: 'drilled militia' },
  cambridge: { men: 300, from: 'militia' }, concord: { powder: 4, from: 'from its stores' }, worcester: { men: 300, from: 'country militia' },
  portsmouth: { powder: 6, from: 'from the fort' }, springfield: { powder: 5, from: 'from its store' },
};

export const PEOPLE: Record<PersonId, { name: string; side: 'us' | 'crown'; role: string; skill: string; at: TownId | null; here: boolean; trust: number }> = {
  adams: { name: 'Samuel Adams', side: 'us', role: 'Politician', skill: 'Turns a town, and makes enemies doing it', at: 'boston', here: true, trust: 75 },
  hancock: { name: 'John Hancock', side: 'us', role: 'Merchant', skill: 'Opens trade routes and finds money', at: 'boston', here: true, trust: 70 },
  revere: { name: 'Paul Revere', side: 'us', role: 'Silversmith and rider', skill: 'Warns a town before the regulars come', at: 'boston', here: true, trust: 80 },
  warren: { name: 'Joseph Warren', side: 'us', role: 'Doctor', skill: 'Keeps the cause and the men together', at: 'boston', here: true, trust: 70 },
  knox: { name: 'Henry Knox', side: 'us', role: 'Bookseller who studies guns', skill: 'Moves and mends cannon', at: 'boston', here: true, trust: 65 },
  washington: { name: 'George Washington', side: 'us', role: 'Commander in chief', skill: 'Turns a crowd into an army', at: null, here: false, trust: 50 },
  gage: { name: 'Thomas Gage', side: 'crown', role: 'General of the regulars', skill: 'Holds Boston for the Crown', at: 'boston', here: true, trust: 0 },
  hutchinson: { name: 'Thomas Hutchinson', side: 'crown', role: 'Former governor, in London', skill: 'His letters show the other side', at: null, here: false, trust: 0 },
};
export const PERSON_IDS = Object.keys(PEOPLE) as PersonId[];

export type CommanderId = 'ward' | 'stark' | 'greene' | 'arnold';
export const COMMANDERS: Record<CommanderId, { leader: string; name: string; town: TownId; men: number; drill: number }> = {
  ward: { leader: 'Artemas Ward', name: "Ward's militia", town: 'cambridge', men: 900, drill: 30 },
  stark: { leader: 'John Stark', name: "Stark's New Hampshire men", town: 'portsmouth', men: 900, drill: 45 },
  greene: { leader: 'Nathanael Greene', name: "Greene's Rhode Islanders", town: 'providence', men: 1000, drill: 40 },
  arnold: { leader: 'Benedict Arnold', name: "Arnold's volunteers", town: 'worcester', men: 600, drill: 40 },
};
