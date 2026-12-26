/** Every tunable number lives here. */
import type { BandKind, BuildingDef, BuildingType, Lane, PlotKind, Res } from '../types';

export const SEASON_SECONDS = 60;
/** late summer 1758: season index 17 (spring 1754 = 0), half way through */
export const FORCED_TIME = 17 * SEASON_SECONDS + 30;
export const MAX_TOWN_DT = 5;
export const MAX_COMPANIES = 3;

export const START_RES: Record<Res, number> = { food: 90, timber: 130, coin: 45 };
export const BASE_INCOME: Record<Res, number> = { food: 12, timber: 29, coin: 13 };
export const BASE_CAP = 150;
export const STORAGE: Partial<Record<BuildingType, [number, number]>> = {
  wharf: [30, 50], flakes: [30, 50], cooperage: [70, 110],
};
export const REPAIR_FRACTION = 0.4;
export const REFUND_FRACTION = 0.5;

type L = BuildingDef['levels'][1];
const lv = (name: string, cost: L['cost'], buildSeconds: number, income: L['income'], effect: string): L =>
  ({ name, cost, buildSeconds, income, effect });
function def(type: BuildingType, name: string, kind: PlotKind, max: number, blurb: string, l1: L, l2: L): BuildingDef {
  return { type, name, kind, max, blurb, levels: { 1: l1, 2: l2 } };
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  homestead: def('homestead', 'Homestead', 'green', 3,
    'Men from 16 to 60 mustered with their own guns.',
    lv('Homestead', { timber: 30, food: 30 }, 20, { coin: 2, food: 2 }, 'Musters one company of 14.'),
    lv('Framed house', { timber: 35, food: 40, coin: 10 }, 25, { coin: 3, food: 3 }, 'Its company grows to 19.')),
  meetinghouse: def('meetinghouse', 'Meetinghouse', 'green', 1,
    'A New England village gathered at its meetinghouse.',
    lv('Meetinghouse', { timber: 40, food: 10, coin: 15 }, 25, {}, 'Needed to call the muster.'),
    lv('Enlarged meetinghouse', { timber: 35, food: 20, coin: 25 }, 25, {}, 'Companies hold their nerve longer.')),
  smithy: def('smithy', 'Smithy', 'green', 1,
    'Farmers carried fowling pieces, the guns they hunted with.',
    lv('Smithy', { timber: 25, food: 10, coin: 20 }, 20, {}, 'Better locks: truer shooting, quicker loading.'),
    lv('Gunsmith', { timber: 25, food: 10, coin: 40 }, 25, {}, 'Truer and quicker again.')),
  muster: def('muster', 'Muster ground', 'green', 1,
    'The 1693 militia law had men muster with their own arms.',
    lv('Muster ground', { timber: 20, food: 30 }, 15, {}, 'Drill: quicker loading, steadier men.'),
    lv('Drill field', { timber: 25, food: 40, coin: 10 }, 20, {}, 'More drill, steadier men.')),
  garrison: def('garrison', 'Garrison house', 'green', 1,
    'Garrison houses were built of thick squared logs, often with an overhanging upper story.',
    lv('Garrison house', { timber: 45, food: 15, coin: 10 }, 30, {}, 'Strong cover for the rear line.'),
    lv('Garrison and swivel gun', { timber: 30, food: 20, coin: 40 }, 25, {}, 'A swivel gun fires on the raiders.')),
  truckhouse: def('truckhouse', 'Truckhouse', 'green', 1,
    'The Province ran truckhouses to trade with the Wabanaki at set rates, partly to keep them from the French.',
    lv('Truckhouse', { timber: 25, food: 20, coin: 10 }, 20, { coin: 6 }, 'Coin from fair trade, and a smaller raid.'),
    lv('Fair-price truckhouse', { timber: 25, food: 25, coin: 25 }, 20, { coin: 10 }, 'More coin, a smaller raid again.')),
  corn: def('corn', 'Corn field', 'field', 2,
    'Corn was a staple crop in New England.',
    lv('Corn field', { timber: 15, coin: 8 }, 15, { food: 10 }, 'Food.'),
    lv('Broad corn field', { timber: 20, food: 10, coin: 18 }, 20, { food: 16 }, 'More food.')),
  cattle: def('cattle', 'Cattle pasture', 'field', 1,
    'Most field fences of the time were wooden.',
    lv('Cattle pasture', { timber: 20, food: 10, coin: 15 }, 15, { food: 7, coin: 4 }, 'Some food and coin.'),
    lv('Fenced herd', { timber: 25, food: 25, coin: 20 }, 20, { food: 11, coin: 7 }, 'More of both.')),
  sawmill: def('sawmill', 'Sawmill', 'stream', 1,
    'Falmouth lived on masts, lumber, staves and fish.',
    lv('Sawmill', { timber: 15, food: 15, coin: 15 }, 20, { timber: 14 }, 'Timber.'),
    lv('Double sawmill', { timber: 25, food: 25, coin: 25 }, 25, { timber: 22 }, 'More timber.')),
  wharf: def('wharf', 'Wharf', 'shore', 1,
    'Lumber and fish left Falmouth by sea.',
    lv('Wharf', { timber: 30, food: 15, coin: 5 }, 25, { coin: 8 }, 'Coin, and more storage.'),
    lv('Long wharf', { timber: 40, food: 20, coin: 15 }, 25, { coin: 13 }, 'More coin and storage.')),
  flakes: def('flakes', 'Fish flakes', 'shore', 1,
    'Cod was split, salted and dried on open racks called flakes.',
    lv('Fish flakes', { timber: 25, food: 5, coin: 5 }, 15, { food: 9 }, 'Food, and more storage.'),
    lv('Long flakes', { timber: 25, coin: 18 }, 20, { food: 14, coin: 2 }, 'More food and storage.')),
  cooperage: def('cooperage', 'Cooperage', 'shore', 1,
    'Barrel staves were one of the trades Falmouth lived on.',
    lv('Cooperage', { timber: 25, food: 15, coin: 10 }, 20, { coin: 6 }, 'Coin from staves, much more storage.'),
    lv('Stave yard', { timber: 30, food: 20, coin: 20 }, 25, { coin: 10 }, 'More coin and storage.')),
};

export const STOCKADE_LEVELS = {
  1: { cost: { timber: 55, food: 25, coin: 5 }, buildSeconds: 25 },
  2: { cost: { timber: 60, food: 30, coin: 30 }, buildSeconds: 30 },
} as const;

export const CAPTAINS: [string, string][] = [
  ['Nathaniel', 'Ayer'], ['Josiah', 'Bragdon'], ['Ebenezer', 'Larrabee'], ['Samuel', 'Dyer'],
  ['Moses', 'Plummer'], ['Jonathan', 'Emery'], ['Isaac', 'Skillin'], ['Benjamin', 'Waite'],
  ['Joseph', 'Sawyer'], ['Enoch', 'Frost'], ['Daniel', 'Merrill'], ['Caleb', 'Pennell'],
  ['Abner', 'Gowen'], ['Zebulon', 'Noyes'],
];

/** raid size: 1.0 is an ordinary raid */
export const RAID = {
  /** a village that musters early meets a small raid; one that waits five years meets a large one */
  base: 0.2, growth: 1.1, min: 0.2, max: 1.35,
  truckhouse: [0, 0.08, 0.13],
  sizeWords: [[0.85, 'a small party'], [1.0, 'a strong party'], [1.15, 'a large raid'], [9, 'a very large raid']] as [number, string][],
  /** bands per wave by scale */
  waves: (scale: number): number[] => (scale < 0.75 ? [1, 1, 1] : scale < 0.88 ? [1, 1, 2] : scale < 1.12 ? [1, 2, 2] : [2, 2, 2]),
};

export const MODS = {
  smithyAcc: [0, 0.08, 0.15], smithyReload: [0, 0.07, 0.12], smithyMelee: [0, 0.04, 0.08],
  musterReload: [0, 0.13, 0.2], musterResolve: [0, 0.16, 0.26], musterMelee: [0, 0.1, 0.2],
  meetResolve: [0, 0, 0.1],
  rearBase: 0.3, rearGarrison: [0, 0.25, 0.3], rearStockade: [0, 0.08, 0.14],
  vetAcc: 0.06, vetResolve: 0.06, vetReload: 0.03, vetMax: 3,
  companyMen: [0, 14, 19],
};

export const BATTLE = {
  step: 0.1,
  maxDt: 0.5,
  maxTime: 420,
  reload: 9,
  bandReload: 11,
  /** fire at will is less accurate than a volley on the word */
  raggedAcc: 0.35,
  companyShock: 190,
  /** hit chance = peak * acc * exp(-(d - near) / falloff) */
  peak: 0.36, near: 6, falloff: 11,
  crossLane: 0.6,
  /** companies not holding fire at anything inside this */
  autoRange: 40,
  /** a holding company lets fly when the enemy is this close */
  releaseRange: 7,
  chargeRange: 24,
  chargeSpeed: 8,
  moveSpeed: 4,
  steadyResolve: 50,
  steadyLoaded: 0.6,
  /** resolve lost per fraction of the unit hit */
  shockPerLoss: 160,
  volleyShock: 3, raggedShock: 0.6, releaseShock: 1,
  nearShock: 7,
  rearRecover: 2, forwardRecover: 0.3, coverRecover: 0.6,
  quietBeforeRecover: 6,
  breakMen: 0.25,
  withdrawResolve: 25, withdrawMen: 0.4,
  companyCover: { wall: 0.35, road: 0.15, woods: 0.28 } as Record<Lane, number>,
  bandCover: 0.55,
  /** raid will lost per fraction of all raiders hit, and for all bands driven off */
  willPerMen: 90, willPerBands: 55,
  maxBurns: 3,
  waveTimes: [8, 100, 192],
  waveGap: 18,
  breachBase: 4, breachPerStockade: 6,
  swivelPeriod: 18, swivelRange: 40, swivelShots: 6,
  villageZ: 2,
};

export const BANDS: Record<BandKind, { men: number; acc: number; speed: number; dwell: number; melee: number; steady: number }> = {
  wabanaki: { men: 17, acc: 0.95, speed: 3.4, dwell: 14, melee: 1.1, steady: 1.0 },
  canadian: { men: 18, acc: 0.85, speed: 2.8, dwell: 13, melee: 1.0, steady: 1.0 },
  marine: { men: 20, acc: 0.9, speed: 2.4, dwell: 10, melee: 1.2, steady: 1.3 },
};
