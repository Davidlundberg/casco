/** The board, the pieces and every number the rules use. Change numbers here. */
import type { Game, LeaderId, PlaceId } from '../types';

export const PLACE_IDS: PlaceId[] = ['boston', 'charlestown', 'cambridge', 'concord', 'salem', 'worcester', 'plymouth', 'providence'];
export const TOWN_IDS: PlaceId[] = PLACE_IDS.filter((p) => p !== 'boston');

export interface PlaceSpec { name: string; roads: PlaceId[]; port: boolean; support: number; committee: boolean; store: boolean }
const p = (name: string, roads: PlaceId[], support: number, port = false, committee = false, store = false): PlaceSpec =>
  ({ name, roads, support, port, committee, store });

export const PLACES: Record<PlaceId, PlaceSpec> = {
  boston: p('Boston', ['cambridge', 'charlestown'], -3),
  charlestown: p('Charlestown', ['boston', 'cambridge', 'salem'], 1),
  cambridge: p('Cambridge', ['boston', 'charlestown', 'concord', 'worcester', 'plymouth', 'providence'], 1),
  concord: p('Concord', ['cambridge', 'worcester'], 2, false, false, true),
  salem: p('Salem', ['charlestown'], 0, true, false, true),
  worcester: p('Worcester', ['cambridge', 'concord', 'providence'], 2, false, true),
  plymouth: p('Plymouth', ['cambridge', 'providence'], -1, true),
  providence: p('Providence', ['cambridge', 'worcester', 'plymouth'], 1),
};

export const LEADERS: Record<LeaderId, { name: string; gift: string; reach: number }> = {
  adams: { name: 'Samuel Adams', gift: 'When he speaks, a town moves two steps toward us.', reach: 2 },
  warren: { name: 'Joseph Warren', gift: 'He can found a committee where only a few are with us.', reach: 2 },
  revere: { name: 'Paul Revere', gift: 'He rides three roads, and near Boston he learns what the Crown will really do.', reach: 3 },
};

export const COMPANIES = [
  { id: 'barrett', name: "Barrett's company", leader: 'Barrett', at: 'concord' as PlaceId, men: 300 },
  { id: 'ward', name: "Ward's company", leader: 'Ward', at: 'worcester' as PlaceId, men: 400 },
];

export const START_TRAINING = 1;
export const MAX_TRAINING = 3;
export const MAX_WORKS = 2;
export const MAX_MEN = 1200;
export const MUSTER_STEP = 50;
export const MINUTE_STEP = 20;

/** fight sums */
export const BASE = 0.6;
export const PER_DRILL = 0.15;
export const TIRED = 0.85;
export const UNSUPPLIED = 0.67;
export const PER_WORKS = 0.2;
export const MINUTE = 0.6;
export const REGULAR = 1.2;
export const DUG_IN = 1.15;
export const LUCK = 0.1;
/** a road is shut by this many of our men */
export const SHUT_MEN = 300;
/** or by a town this strongly with us, once the alarm is up */
export const SHUT_SUPPORT = 2;
/** the chance that a post also lands in a month when a column marches out, from the third month */
export const SECOND: Record<Game['level'], number> = { easy: 1, fair: 1, hard: 1 };
export const SECOND_FROM = 2;
/** the April column can be cut off only when we win by this much */
export const RELIEF_R = 1.25;

/** `april` is the column on the march and the relief behind it: the two fight as one body */
export const CROWN: Record<Game['level'], { column: number; sea: number; post: number; april: [number, number] }> = {
  easy: { column: 500, sea: 170, post: 300, april: [500, 700] },
  fair: { column: 700, sea: 240, post: 400, april: [700, 800] },
  hard: { column: 900, sea: 300, post: 700, april: [850, 1150] },
};

export const MONTHS = ['September', 'October', 'November', 'December', 'January', 'February', 'March', 'April'];
export const LAST_TURN = 7;
/** a committee brings a neighbour no further than this */
export const COMMITTEE_MAX = 1;
export const GARRISON = 3000;
export const TOWNS_NEEDED = 6;
export const MAX_POSTS = 2;
export const WEIGHT = { columnNear: 3, columnOpen: 1.6, columnHeld: 0.6, post: 2, arrest: 1, stay: 0.3 };
export const SURE_CHANCE = 0.7;
