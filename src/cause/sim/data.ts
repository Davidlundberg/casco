/** Every number and every fixed name of the rules (docs/BUILD-V4.md), so balance is tuned here. */
import type { BuildKind, Level, NationId, PersonId, PlaceId } from '../types';

export interface PlaceSpec { name: string; roads: PlaceId[]; port: boolean; support: number; plots: number; cover: number; about: string }
const p = (name: string, roads: PlaceId[], port: boolean, support: number, plots: number, cover: number, about: string): PlaceSpec =>
  ({ name, roads, port, support, plots, cover, about });

export const PLACES: Record<PlaceId, PlaceSpec> = {
  boston: p('Boston', ['cambridge', 'charlestown'], true, 2, 6, 0.35, 'The great port. Ships, presses and people.'),
  charlestown: p('Charlestown', ['boston', 'cambridge', 'salem'], true, 0, 4, 0.25, 'A ferry and a hill facing Boston.'),
  cambridge: p('Cambridge', ['boston', 'charlestown', 'concord', 'worcester', 'plymouth', 'providence'], false, 1, 5, 0.15, 'Where an army can gather.'),
  concord: p('Concord', ['cambridge', 'worcester'], false, 3, 4, 0.2, 'Hidden powder and a bridge.'),
  salem: p('Salem', ['charlestown', 'gloucester', 'newburyport'], true, 0, 5, 0.2, 'Ships, a drawbridge and a stubborn town.'),
  gloucester: p('Gloucester', ['salem'], true, -2, 3, 0.15, 'A fishing fleet and its coin.'),
  newburyport: p('Newburyport', ['salem', 'portsmouth'], true, -1, 4, 0.15, 'A river port that builds ships.'),
  worcester: p('Worcester', ['cambridge', 'concord', 'springfield', 'providence'], false, 2, 5, 0.1, 'Country militia and the road west.'),
  plymouth: p('Plymouth', ['cambridge', 'providence'], true, -2, 3, 0.1, 'Fishing boats on the south shore.'),
  providence: p('Providence', ['cambridge', 'worcester', 'plymouth'], true, 0, 5, 0.15, 'Merchants and drilled militia.'),
  portsmouth: p('Portsmouth', ['newburyport'], true, -2, 4, 0.2, 'A harbor, a fort and its powder.'),
  springfield: p('Springfield', ['worcester', 'ticonderoga'], false, -1, 4, 0.1, 'The road west, and the river.'),
  ticonderoga: p('Ticonderoga', ['springfield'], false, -3, 2, 0.35, 'A fort full of cannon. It can only be taken.'),
};
export const PLACE_IDS = Object.keys(PLACES) as PlaceId[];
/** every place but the fort: these can be won over */
export const TOWN_IDS = PLACE_IDS.filter((id) => id !== 'ticonderoga');
export const PORT_IDS = PLACE_IDS.filter((id) => PLACES[id].port);
export const NATION_IDS: NationId[] = ['stockbridge', 'oneida'];

export interface NationSpec {
  name: string; people: string;
  /** what the sentences call them: "The Mohicans receive Paul Revere." */
  short: string;
  wants: string;
  /** how they stand toward you: before you answer their question, once they have your word, and once you refused it */
  stance: string; trusts: string; doubts: string;
}
export const NATIONS: Record<NationId, NationSpec> = {
  stockbridge: {
    name: 'Stockbridge', people: 'Mohican nation', short: 'Mohicans', wants: 'Their land claims heard and upheld.',
    stance: 'Open to hearing you.', trusts: 'They have your word and are waiting.', doubts: 'They expect little from you.',
  },
  oneida: {
    name: 'Oneida', people: 'Oneida nation', short: 'Oneida', wants: 'To stay out of a quarrel between brothers.',
    stance: 'Wary of a quarrel that is not theirs.', trusts: 'They know you respect their choice.', doubts: 'They keep their distance.',
  },
};

export const PEOPLE: Record<PersonId, { name: string; role: string; gift: string; at: 'boston' | 'london' | 'philadelphia' }> = {
  franklin: { name: 'Benjamin Franklin', role: 'Agent in London', gift: 'The only one who can calm London.', at: 'london' },
  adams: { name: 'Samuel Adams', role: 'Organizer', gift: 'Brings a town two steps at once, but London’s patience falls a step.', at: 'boston' },
  jadams: { name: 'John Adams', role: 'Lawyer', gift: 'Makes a town firm: the Crown cannot take a step from it.', at: 'boston' },
  revere: { name: 'Paul Revere', role: 'Silversmith and rider', gift: 'Secret work at half the risk, and warnings.', at: 'boston' },
  hancock: { name: 'John Hancock', role: 'Merchant', gift: 'Opens trade routes from your ports.', at: 'boston' },
  warren: { name: 'Joseph Warren', role: 'Doctor', gift: 'Raises 300 men at a time. If he stands where you lose a battle, he may be killed.', at: 'boston' },
  knox: { name: 'Henry Knox', role: 'Bookseller who studies guns', gift: 'Brings the cannon from Ticonderoga.', at: 'boston' },
  washington: { name: 'George Washington', role: 'Virginia officer', gift: 'Companies with him fight 25% better.', at: 'philadelphia' },
};
export const PERSON_IDS = Object.keys(PEOPLE) as PersonId[];
export const SEATS = 5;
export const AT_START: PersonId[] = ['franklin', 'adams', 'jadams', 'revere'];
export const OFFERED_AT_START: PersonId[] = ['hancock', 'warren'];

export const LAST_TURN = 12;
export const TURN = { congress: 5, franklinHome: 7, knox: 7, washington: 8 };
export const NEED = 9;
/** a plain speech, a press or a company standing by brings a town this far: the last step takes more */
export const SPOKEN = 2;

/** quiet work goes fastest where people are against you and will not listen to a speech */
export const swayed = (support: number): number => (support < 0 ? 2 : 1);

export const START_COIN = 24;
export const PRICE = [12, 18, 24];
export const BUILDS = 2;
export const BUILDINGS: Record<BuildKind, { name: string; group: 'trade' | 'cause' | 'war'; coin?: number[]; where?: PlaceId[]; /** trade kinds tell their coin as it stands now: see economy.ts */ does?: [string, string, string] }> = {
  market: { name: 'Market', group: 'trade', coin: [2, 4, 6] },
  wharf: { name: 'Wharf', group: 'trade', coin: [3, 5, 8], where: PORT_IDS },
  fishery: { name: 'Fishery', group: 'trade', coin: [2, 4, 6], where: ['gloucester', 'plymouth', 'salem', 'newburyport'] },
  fur: { name: 'Trading post', group: 'trade', coin: [3, 5, 7], where: ['springfield', 'ticonderoga'] },
  shipyard: { name: 'Shipyard', group: 'trade', coin: [1, 2, 3], where: PORT_IDS },
  press: { name: 'Press', group: 'cause', does: ['Each season one town next to this one comes a step to you, up to two steps.', 'Each season two towns next to this one come a step to you, up to two steps.', 'Each season three towns next to this one come a step to you, up to two steps.'] },
  meeting: { name: 'Meeting house', group: 'cause', does: ['Saves this town from a step the Crown would take, then needs a season to recover.', 'Each season this town is saved from the first step the Crown would take.', 'As before, and the town comes a step to you each season.'] },
  committee: { name: 'Committee room', group: 'cause', does: ['You see the true numbers of the Crown’s marches, and all its plans in a fight here or next to here.', 'And 100 more townsmen turn out here.', 'And 100 more townsmen turn out when a town next to this one is attacked.'] },
  drill: { name: 'Drill ground', group: 'war', does: ['A company here gains a drill level and 50 men each season.', 'A company here gains a drill level and 100 men each season.', 'A company here gains a drill level and 150 men each season.'] },
  armory: { name: 'Armory', group: 'war', does: ['Arms one company that stands here: it fights 30% better.', 'Can arm two companies in all.', 'Can arm three companies in all.'] },
  battery: { name: 'Gun battery', group: 'war', does: ['Cannon guard the town: its defenders lose 10% fewer men.', 'Its defenders lose 20% fewer men.', 'Its defenders lose 30% fewer men.'] },
  cellars: { name: 'Hidden cellars', group: 'war', does: ['A powder store here is safe when regulars take the town.', 'And secret work here is caught half as often.', 'And 150 more townsmen turn out here.'] },
};
export const BUILD_KINDS = Object.keys(BUILDINGS) as BuildKind[];
export const FORT_BUILDS: BuildKind[] = ['fur', 'battery'];
/** may still be built in Boston with regulars in it: these can be hidden */
export const HIDDEN_BUILDS: BuildKind[] = ['press', 'meeting', 'committee', 'cellars'];
export const START_BUILT: Partial<Record<PlaceId, [BuildKind, 1 | 2 | 3][]>> = {
  boston: [['wharf', 2], ['market', 1], ['press', 1], ['meeting', 1]],
  salem: [['wharf', 1]], gloucester: [['fishery', 1]], concord: [['cellars', 1]], providence: [['wharf', 1]],
};
export const START_STORES: Partial<Record<PlaceId, 'us' | 'crown'>> = { concord: 'us', worcester: 'us', portsmouth: 'crown', ticonderoga: 'crown' };

export const ROUTE_COIN = 3;
export const CONGRESS = { coin: 10, men: 200 };

/** volunteers who come of their own choice once it is war, if you gave the Mohicans your word */
export const MOHICANS = 50;
export const COMPANY = { most: 4, start: 500, raised: 300, gain: 100, cap: 1500, drill: 3, works: 2, drillMen: [50, 100, 150] };
/** men who join at once for coin; each level of a market in the town makes them cheaper */
export const ENLIST = { men: 300, coin: 15, market: 3 };
export const FIGHT = {
  regular: 1.5, drill: 0.12, armed: 1.3, guns: 1.5, store: 0.1, stores: 3, washington: 1.25,
  militia: 40, committee: 100, cellars: 150, works: 0.15, battery: 0.1, cover: 0.6,
};
export const FORT = { men: 240, cover: 0.35 };
type Three = [number, number, number];
export interface CrownLevel {
  /** the smallest column, in peace and in war, and how much it grows each season of war */
  column: { peace: number; war: number; grows: number };
  /** what a column dares: its worth against the men it expects to meet, 1 = an even fight */
  dares: number;
  /** regulars in Boston: when the port shuts, when war begins, how many land each season, and where that stops */
  garrison: { shut: number; war: number; grows: number; most: number };
  /** the fleets that come once Boston is free: men in the first, more in each one after, more for each season gone, and seasons at sea */
  fleet: { men: number; more: number; late: number; sails: number; /** and London counts your army: at least this many men for each hundred it is worth */ meets: number; /** fleets in one game */ most: number };
  /** towns the governor's friends work on each season: with fewer than 7 held, with 7, with 9. Fewer once regulars hold Boston, where they flee to */
  press: { first: number; free: Three; regulars: Three; /** one town more each so many seasons after the first year */ grows: number };
  /** with this many towns held each of those towns falls two steps: before regulars hold Boston, and after */
  hard: { free: number; war: number };
  /** columns in one season of war at most, posts out at once at most, and how many seasons a post stays */
  columns: number; posts: number; stay: number;
  /** whole seasons between the port shutting and the first day there can be war */
  grace: number;
}
export const CROWN: Record<Level, CrownLevel> = {
  easy: { column: { peace: 450, war: 600, grows: 30 }, dares: 0.9, garrison: { shut: 1200, war: 1500, grows: 100, most: 2400 }, fleet: { men: 800, more: 200, late: 50, sails: 3, meets: 20, most: 1 }, press: { first: 2, free: [3, 5, 9], regulars: [1, 2, 6], grows: 9 }, hard: { free: 8, war: 14 }, columns: 1, posts: 1, stay: 1, grace: 4 },
  fair: { column: { peace: 600, war: 950, grows: 60 }, dares: 1.0, garrison: { shut: 1600, war: 2200, grows: 250, most: 4500 }, fleet: { men: 1600, more: 450, late: 90, sails: 2, meets: 70, most: 9 }, press: { first: 2, free: [4, 7, 10], regulars: [1, 3, 9], grows: 10 }, hard: { free: 5, war: 11 }, columns: 2, posts: 1, stay: 1, grace: 3 },
  hard: { column: { peace: 700, war: 1100, grows: 80 }, dares: 1.0, garrison: { shut: 1700, war: 2500, grows: 350, most: 6000 }, fleet: { men: 2000, more: 700, late: 150, sails: 2, meets: 70, most: 9 }, press: { first: 2, free: [5, 8, 11], regulars: [2, 5, 10], grows: 5 }, hard: { free: 5, war: 10 }, columns: 3, posts: 1, stay: 2, grace: 2 },
};
/** of the regulars in the base, the share that can be out on the roads at once */
export const MARCHES_OUT = 0.6;
/** it keeps so much of the strength it takes to hold out against the two strongest companies near it */
export const HOLDS = 0.8;
/** the least share of the men a goal calls for with which a column still sets out */
export const FEWEST = 0.7;
/** pinned down in its base it still sends out this share for a raid, and never fewer men than that */
export const RAIDS = 0.3;
export const RAID = 300;
/** how far a company marches */
export const ROADS_A_SEASON = 2;
/** a fleet after this season would land too late to be fought */
export const LAST_LANDING = 11;
/** an army around their base worth so many times the regulars in it makes them sail */
export const SIEGE = 1.5;
export const GARRISON_COVER = 0.3;
/** the true size of a column is up to this much more than the size you are shown */
export const UNCERTAIN = 0.2;
/** so many towns fewer once the regulars have sailed, and their friends with them */
export const SAILED = 2;
/** with this many towns held the regulars march even before war, once they are in Boston */
export const ALARM = 8;
export const WINTER = 2;
export const PATIENCE = 4;
/** at this step or below London means to shut Boston's port, this many seasons later and never before spring 1774 */
export const SHUT_AT = 2;
export const SHUT_AFTER = 2;
export const FIRST_SHUT = 3;
/** in the first year the governor's friends take one step from a town, never two */
export const FIRST_YEAR = 2;
export const HELD_SEASONS = 3;
