/** Every number the rules use lives here, so tuning never means hunting through logic. */
import type { Age, BuildingDef, BuildingType, Stores, Tech, TroopKind } from '../types';
import { LORE } from './words';

export const STEP = 0.1;
/** a new game's stores, by the age it starts in */
export const START_STORES: Record<Age, Stores> = {
  1: { food: 200, timber: 260, coin: 60, powder: 0 },
  2: { food: 300, timber: 350, coin: 120, powder: 20 },
  3: { food: 300, timber: 450, coin: 200, powder: 20 },
  4: { food: 400, timber: 450, coin: 250, powder: 60 },
};

export const VILLAGER = { speed: 1.8, cartSpeed: 2.3, cartCarry: 14, hp: 25, cost: { food: 50 }, time: 12, carry: 10 };
export const RATE = { berries: 0.45, corn: 0.34, fish: 0.5, deer: 0.7, timber: 0.4, coin: 0.18, /** powder a powder mill makes by itself, per second */ powder: 0.08 };
/** 1775: the King's ships watch the harbour, so trade and fishing are thin */
export const WAR = { coin: 0.6, fish: 0.7 };
/** a raid that gets its way carries off this share of every store */
export const LOOT = 0.25;
export const IDLE_AUTO = 6;
export const IDLE_MOVED = 20;
/** how far from himself a villager looks for work of his own accord */
export const WORK_RANGE = 45;
/** woodcutters will walk farther than pickers, so the timber never runs out under the town */
export const TIMBER_RANGE = 80;
export const BERRY_LEFT = 90;
export const TREE_LEFT = 120;
export const DEER_LEFT = 250;
/** a hunter brings home a bigger load than a berry picker */
export const HUNT_LOAD = 1.6;

export const POP = { centre: 15, house: 5, clapboardHouse: 6, cap: 80, company: 3 };
export const COMPANY = { max: 4, cost: { food: 60, coin: 20 }, time: 25, refillFood: 3, refillRate: 0.25, reform: 45 };

export const RING_DEF = { work: 80, builders: 4, wallHp: 200, gateHp: 160, mend: 6 };

export interface Troop { name: string; men: number; acc: number; speed: number; range: number; reload: number; /** how much less the king's soldiers are shaken */ firm?: number }
export const TROOPS: Record<TroopKind, Troop> = {
  militia: { name: 'Militia', men: 12, acc: 0.065, speed: 1.3, range: 7, reload: 7 },
  minutemen: { name: 'Minutemen', men: 14, acc: 0.072, speed: 1.45, range: 7, reload: 7 },
  continentals: { name: 'Continentals', men: 16, acc: 0.09, speed: 1.35, range: 7, reload: 7, firm: 0.35 },
  rangers: { name: 'Rangers', men: 8, acc: 0.085, speed: 1.6, range: 8, reload: 8 },
  allies: { name: 'Allies', men: 10, acc: 0.075, speed: 1.5, range: 6.5, reload: 7.5 },
  canadians: { name: 'Canadians', men: 8, acc: 0.05, speed: 1.2, range: 6, reload: 8 },
  french: { name: 'French', men: 11, acc: 0.09, speed: 1.1, range: 6, reload: 7.5, firm: 0.45 },
  warriors: { name: 'Warriors', men: 8, acc: 0.06, speed: 1.4, range: 6, reload: 8 },
  robbers: { name: 'Road robbers', men: 6, acc: 0.05, speed: 1.05, range: 5, reload: 8 },
  pressgang: { name: 'Press gang', men: 9, acc: 0, speed: 1.1, range: 1.5, reload: 2 },
  regulars: { name: 'Regulars', men: 11, acc: 0.11, speed: 1.1, range: 6, reload: 7.5, firm: 0.55 },
  grenadiers: { name: 'Grenadiers', men: 12, acc: 0.11, speed: 1.05, range: 6, reload: 7.5, firm: 0.65 },
  marines: { name: 'Marines', men: 9, acc: 0.105, speed: 1.15, range: 6, reload: 7.5, firm: 0.55 },
  gun: { name: 'Field gun', men: 5, acc: 0.1, speed: 0.6, range: 9, reload: 9, firm: 0.55 },
};

/** what the town's foot companies are in each age */
export const OWN_KIND: Record<Age, TroopKind> = { 1: 'militia', 2: 'militia', 3: 'militia', 4: 'minutemen' };

/** sight radii in tiles; `hill` is added when standing on one */
export const SIGHT = { centre: 12, building: 8, lighthouse: 18, villager: 6, company: 9, hill: 4, start: 24 };

export const FIGHT = {
  volleyCooldown: 20, volleyClose: 4, volleyMult: 3, shaken: 25,
  chargeSpeed: 2.1, chargeRange: 10, melee: 0.045, resolvePerHit: 7,
  burnSeconds: 12, centreBurnSeconds: 80, gateDamage: 0.55, landingGateDamage: 0.2,
};

/** defences that shoot by themselves */
export const GUNS: Partial<Record<BuildingType, { range: number; reload: number; hits: number }>> = {
  /** only while people shelter in it */
  centre: { range: 7, reload: 5, hits: 0.45 },
  garrison: { range: 6.5, reload: 6, hits: 0.22 },
  tower: { range: 7.5, reload: 5, hits: 0.28 },
  battery: { range: 10, reload: 4.5, hits: 0.7 },
};

export interface RaidPlan { kind: TroopKind; sizes: number[]; burnLimit: number; title: string }
/** the trouble that comes by itself in each age, every 4 to 7 minutes. Before April 1775 nobody shoots at the King's troops. */
export const RAIDS: Record<Age, { first: number; gap: [number, number]; warn: number; plans: RaidPlan[] }> = {
  1: { first: 360, gap: [240, 420], warn: 60, plans: [] },
  2: { first: 360, gap: [240, 420], warn: 60, plans: [{ kind: 'canadians', sizes: [7], burnLimit: 2, title: 'A raiding party on the road' }] },
  3: { first: 360, gap: [240, 420], warn: 60, plans: [] },
  4: {
    first: 240, gap: [240, 420], warn: 60,
    plans: [
      { kind: 'regulars', sizes: [8], burnLimit: 2, title: 'A British sortie' },
      { kind: 'marines', sizes: [7, 7], burnLimit: 3, title: 'Marines are landing' },
      { kind: 'regulars', sizes: [11, 9], burnLimit: 3, title: 'A British sortie in strength' },
    ],
  },
};

export const ADVANCE: Record<2 | 3 | 4, { name: string; year: number; cost: Partial<Stores>; time: number }> = {
  2: { name: 'Town', year: 1690, cost: { food: 350, coin: 120 }, time: 40 },
  3: { name: 'City', year: 1765, cost: { food: 500, coin: 250 }, time: 45 },
  4: { name: 'Revolution', year: 1775, cost: { food: 450, coin: 300 }, time: 45 },
};

type Def = Omit<BuildingDef, 'type' | 'lore'>;
const DEFS: Record<BuildingType, Def> = {
  centre: { name: 'Town house', does: 'Trains villagers, takes every load and rings the bell.', age: 1, size: 4, cost: {}, hp: 1100, work: 200, max: 1 },
  house: { name: 'House', does: 'Room for 5 more people.', age: 1, size: 2, cost: { timber: 40 }, hp: 160, work: 30, max: 14 },
  field: { name: 'Corn field', does: 'Food without end for 3 villagers.', age: 1, size: 3, cost: { timber: 45 }, hp: 90, work: 25, max: 10, jobs: [{ store: 'food', slots: 3 }] },
  mill: { name: 'Lumber yard', does: 'Takes timber near the woods, so loads are short.', age: 1, size: 2, cost: { timber: 60 }, hp: 180, work: 30, max: 4 },
  wharf: { name: 'Wharf', does: 'Fishing for 4 and trade for 3.', age: 1, size: 3, cost: { timber: 80 }, hp: 220, work: 45, shore: true, max: 3, jobs: [{ store: 'food', slots: 4 }, { store: 'coin', slots: 3 }] },
  stockade: { name: 'Stockade', does: 'A wall with three gates. It holds raiders up, and guards shoot from it.', age: 1, size: 0, cost: { timber: 100 }, hp: 200, work: RING_DEF.work, max: 1 },
  garrison: { name: 'Garrison house', does: 'Raises companies, shelters people and shoots.', age: 1, size: 3, cost: { timber: 90, coin: 20 }, hp: 420, work: 60, max: 2 },
  post: { name: 'Trading post', does: 'Trade for 3; raids are a third smaller.', age: 1, size: 2, cost: { timber: 60, coin: 20 }, hp: 180, work: 35, max: 2, jobs: [{ store: 'coin', slots: 3 }] },
  smithy: { name: 'Smithy', does: 'Better locks, better drill, better tools.', age: 2, size: 2, cost: { timber: 80, coin: 30 }, hp: 220, work: 40, max: 1 },
  tower: { name: 'Blockhouse', does: 'Shoots at anyone hostile who comes near.', age: 2, size: 1, cost: { timber: 60, coin: 40 }, hp: 260, work: 40, max: 6 },
  shipyard: { name: 'Shipyard', does: 'All trade brings half as much coin again.', age: 2, size: 3, cost: { timber: 120, coin: 60 }, hp: 260, work: 70, shore: true, max: 1, jobs: [{ store: 'coin', slots: 3 }] },
  powdermill: { name: 'Powder mill', does: 'Makes powder by itself.', age: 2, size: 2, cost: { timber: 100, coin: 80 }, hp: 200, work: 50, max: 2 },
  market: { name: 'Market hall', does: 'Trade for 4.', age: 3, size: 3, cost: { timber: 200, coin: 100 }, hp: 420, work: 90, max: 1, jobs: [{ store: 'coin', slots: 4 }], great: true },
  longwharf: { name: 'Long Wharf', does: 'Trade for 6, far out into the harbour.', age: 3, size: 4, cost: { timber: 260, coin: 100 }, hp: 500, work: 120, shore: true, max: 1, jobs: [{ store: 'coin', slots: 6 }], great: true },
  lighthouse: { name: 'Lighthouse', does: 'Sees far over the harbour.', age: 3, size: 1, cost: { timber: 80, coin: 60 }, hp: 260, work: 50, shore: true, max: 1 },
  battery: { name: 'Shore battery', does: 'Guns that reach ships and boats.', age: 3, size: 2, cost: { timber: 100, coin: 80 }, hp: 320, work: 45, shore: true, max: 3 },
  meetinghouse: { name: 'Meeting house', does: 'The bell calls people in, and settlers come.', age: 3, size: 3, cost: { timber: 180, coin: 100 }, hp: 420, work: 80, max: 1 },
  tavern: { name: 'Tavern', does: 'Rumours: finds in the country, and word of trouble.', age: 3, size: 2, cost: { timber: 100, coin: 80 }, hp: 200, work: 45, max: 1 },
  printshop: { name: 'Print shop', does: 'The country hears of you: stores come in, companies muster sooner.', age: 3, size: 2, cost: { timber: 100, coin: 150 }, hp: 180, work: 45, max: 1 },
  ropewalk: { name: 'Ropewalk', does: 'Rigging: ships sail faster and cost less timber.', age: 3, size: 3, cost: { timber: 150, coin: 80 }, hp: 220, work: 50, shore: false, max: 1 },
  warehouse: { name: 'Warehouse', does: 'Keeps half of what a raid would carry off.', age: 3, size: 2, cost: { timber: 180, coin: 60 }, hp: 340, work: 55, max: 1 },
  well: { name: 'Well', does: 'Clean water for 30 people.', age: 3, size: 1, cost: { timber: 20, coin: 30 }, hp: 90, work: 15, max: 4 },
  liberty: { name: 'Liberty tree', does: 'Companies stand firmer.', age: 3, size: 1, cost: { timber: 40, coin: 20 }, hp: 100, work: 15, max: 1 },
  breastwork: { name: 'Breastwork', does: 'Cover for a company.', age: 1, size: 1, cost: {}, hp: 120, work: 10 },
};
export const BUILDINGS = Object.fromEntries(
  Object.entries(DEFS).map(([type, d]) => [type, { type: type as BuildingType, lore: LORE[type as BuildingType], ...d }]),
) as Record<BuildingType, BuildingDef>;

export const ORDER: BuildingType[] = [
  'house', 'field', 'mill', 'stockade', 'wharf', 'post', 'longwharf', 'market', 'garrison', 'smithy', 'tower', 'shipyard',
  'powdermill', 'lighthouse', 'battery', 'liberty', 'well', 'meetinghouse', 'tavern', 'warehouse', 'ropewalk', 'printshop',
];

/**
 * Studies come in pairs: taking one closes the other. Listed in the order the goal line asks for them, so the first key
 * at the smithy is the one wanted.
 */
export const TECH: (Tech & { closes: string })[] = [
  { id: 'clapboards', name: 'Clapboards', does: 'The houses are raised anew: 6 people in each.', age: 2, cost: { timber: 220, coin: 80 }, time: 30, closes: 'shops' },
  { id: 'tools', name: 'Better tools', does: 'Villagers gather a fifth faster.', age: 2, cost: { timber: 110, coin: 70 }, time: 25, closes: 'carts' },
  { id: 'carts', name: 'Ox carts', does: 'Villagers walk faster and carry more.', age: 2, cost: { food: 100, timber: 130 }, time: 25, closes: 'tools' },
  { id: 'locks', name: 'Better locks', does: 'Every company shoots truer.', age: 2, cost: { food: 100, coin: 110 }, time: 30, closes: 'drill' },
  { id: 'drill', name: 'Better drill', does: 'Companies reload faster and stand firmer.', age: 2, cost: { food: 180, coin: 80 }, time: 30, closes: 'locks' },
  { id: 'earthworks', name: 'Earthworks', does: 'The gates are twice as stout.', age: 3, cost: { timber: 360, coin: 120 }, time: 30, closes: 'logwall' },
  { id: 'cartridges', name: 'Cartridges', does: 'Every company fires faster.', age: 4, cost: { food: 240, coin: 180 }, time: 30, closes: 'bayonets' },
  { id: 'logwall', name: 'Log wall', does: 'The whole stockade takes half as much again.', age: 3, cost: { timber: 480, coin: 80 }, time: 30, closes: 'earthworks' },
  { id: 'shops', name: 'Shops below', does: 'Every house earns a little coin by itself.', age: 2, cost: { timber: 250, coin: 60 }, time: 30, closes: 'clapboards' },
  { id: 'husbandry', name: 'Husbandry', does: 'Corn fields give a third more food.', age: 3, cost: { food: 300, timber: 240 }, time: 35, closes: 'nets' },
  { id: 'nets', name: 'Better nets', does: 'Fishing at the wharves brings a third more.', age: 3, cost: { timber: 360, coin: 120 }, time: 35, closes: 'husbandry' },
  { id: 'deerstalking', name: 'Deer stalking', does: 'Hunters bring in half as much again.', age: 3, cost: { food: 200, coin: 160 }, time: 30, closes: 'orchards' },
  { id: 'orchards', name: 'Berry plots', does: 'Berry bushes give far more food.', age: 3, cost: { food: 240, timber: 200 }, time: 30, closes: 'deerstalking' },
  { id: 'sawpits', name: 'Saw pits', does: 'Timber is cut a quarter faster.', age: 3, cost: { timber: 320, coin: 200 }, time: 35, closes: 'shipwrights' },
  { id: 'shipwrights', name: 'Shipwrights', does: 'Sea voyages bring home a third more.', age: 3, cost: { timber: 440, coin: 240 }, time: 35, closes: 'sawpits' },
  { id: 'drovers', name: 'Drovers', does: 'Trade wagons travel much faster.', age: 3, cost: { food: 400, coin: 200 }, time: 35, closes: 'convoys' },
  { id: 'convoys', name: 'Sail in company', does: 'Sea voyages are lost half as often.', age: 3, cost: { timber: 300, coin: 360 }, time: 35, closes: 'drovers' },
  { id: 'envoys', name: 'Envoys', does: 'Gifts to the nations count double.', age: 3, cost: { food: 400, coin: 300 }, time: 35, closes: 'scouts' },
  { id: 'scouts', name: 'Scouts', does: 'Companies and traders lift far more of the map.', age: 3, cost: { food: 400, coin: 200 }, time: 30, closes: 'envoys' },
  { id: 'ciphers', name: 'Ciphers', does: 'The spy is caught half as often.', age: 3, cost: { coin: 440 }, time: 35, closes: 'couriers' },
  { id: 'couriers', name: 'Couriers', does: 'The spy is back in half the time.', age: 3, cost: { food: 160, coin: 400 }, time: 35, closes: 'ciphers' },
  { id: 'bayonets', name: 'Bayonets', does: 'A charge does far more harm.', age: 4, cost: { timber: 160, coin: 400 }, time: 35, closes: 'cartridges' },
  { id: 'surgeons', name: 'Surgeons', does: 'Companies fill their ranks twice as fast.', age: 4, cost: { food: 400, coin: 320 }, time: 35, closes: 'recruits' },
  { id: 'recruits', name: 'Recruiting', does: 'Two more men in every company.', age: 4, cost: { food: 600, coin: 240 }, time: 35, closes: 'surgeons' },
];
/** how much each study changes, where the rules read it */
export const STUDY = { husbandry: 1.34, nets: 1.34, deerstalking: 1.5, orchards: 1.8, sawpits: 1.25, shipwrights: 1.33, drovers: 1.45, logwall: 1.5, bayonets: 2, shops: 0.025, recruits: 2 };
/** why techCan refuses the other half of a pair; the smithy should leave such a study off its keys */
export const CLOSED = 'Closed';

/**
 * What the town eats and burns, per second. The first `free` people cost nothing, so a young town is never pinched.
 * Stores never go below nothing and nobody starves; a short store only means the next thing waits.
 */
export const UPKEEP = { free: 15, food: 0.15, houses: 3, timber: 0.12, companyCoin: 0.25, /** town dues: each person past `dues` */ dues: 30, coin: 0.07, /** nothing is drawn below this */ reserve: 500 };
/** a market hall or long wharf buys powder by itself when coin is plentiful and powder short */
export const POWDER_BUY = { over: 600, under: 300, coin: 40, powder: 5, every: 10 };
/** idle hands even out the stores by themselves: move one worker when a store is over `rich` and another under `poor` */
export const REBALANCE = { every: 8, rich: 500, poor: 250, /** this much is a heap whatever the others hold */ heap: 2000, after: 90 };

export const TRADE = {
  wagon: { speed: 1.7, hp: 100 }, ship: { speed: 1.5, hp: 100 },
  /** seconds spent loading at each end */
  wait: 7,
  outfit: { wagon: { timber: 40, coin: 20 }, ship: { timber: 80, coin: 30 } },
  /** routes the town can keep going: these, and one more for each market hall, long wharf, trading post */
  base: 2,
  /** a store over this goes out on the wagon as extra goods and comes back as coin */
  surplus: 500, extra: 80, rate: 0.45,
  /** with this much coin in the chest the market is glutted: coin cargoes bring a quarter */
  glut: 3000,
  /** seconds a company has to reach a wagon the robbers hold */
  rescue: 60, nearby: 3.5,
  /** standing needed to trade with a nation */
  standing: -20,
};

export const NATION = {
  start: { massachusett: 5, nipmuc: 0, mohican: 10, mohawk: -5, oneida: 10 },
  friend: 30, ally: 50, peace: { food: 80, coin: 40 }, allyCost: { coin: 80 }, menCost: { food: 120, coin: 150 },
  gift: 15, early: 4, giftWait: 120, trade: 1.5, tradeCap: 60,
  /** building or taking anything this near their town is taking their land */
  land: 8, buildLoss: 25, takeLoss: 0.5, landFloor: -35,
};

export const SPY = {
  watch: { time: 50, risk: 0.1, cost: { coin: 30 } },
  steal: { time: 75, risk: 0.3, cost: { coin: 40 } },
  mislead: { time: 65, risk: 0.25, cost: { coin: 60 } },
  /** added to the risk once the war is on */
  war: 0.05, gone: 180, delay: 150,
};

/** the stores villagers work at; powder is made, not gathered */
export const STORES = ['food', 'timber', 'coin'] as const;

export interface Level { name: string; does: string; cost: Partial<Stores>; work: number }
const lv = (name: string, does: string, cost: Partial<Stores>, work: number): Level => ({ name, does, cost, work });
/** each civil building can be bettered twice; the three great works go on for two stages more, the long savings of a rich town */
export const LEVELS: Partial<Record<BuildingType, Level[]>> = {
  centre: [lv('A second floor', 'Villagers are trained a quarter faster.', { timber: 200, coin: 200 }, 90), lv('A cupola', 'Town dues: coin comes in by itself.', { timber: 300, coin: 600, food: 300 }, 180)],
  house: [lv('Sound clapboard', 'Room for 5 and no longer 2.', { timber: 60 }, 30), lv('Brick terrace', 'Stouter, and it pays rent.', { timber: 80, coin: 90 }, 60)],
  field: [lv('A barn', 'Room for one more in the field.', { timber: 80, coin: 20 }, 40), lv('Drained ground', 'A quarter more corn.', { timber: 120, coin: 80 }, 70)],
  mill: [lv('A second saw', 'Loads left here count for more.', { timber: 100, coin: 40 }, 50), lv('A saw house', 'Loads left here count for more still.', { timber: 150, coin: 150 }, 90)],
  wharf: [lv('A stone front', 'One more fishes and one more trades.', { timber: 150, coin: 80 }, 60), lv('Cranes', 'One more again at each.', { timber: 250, coin: 250 }, 120)],
  post: [lv('A counting room', 'One more trades here.', { timber: 80, coin: 60 }, 40), lv('A long store', 'One more again.', { timber: 120, coin: 180 }, 80)],
  smithy: [lv('A second forge', 'Studies go a third faster.', { timber: 120, coin: 150 }, 60), lv('A master smith', 'Better tools: everyone gathers a little faster.', { timber: 200, coin: 400 }, 110)],
  shipyard: [lv('A second slip', 'One more trades here.', { timber: 200, coin: 150 }, 80), lv('A mast yard', 'Sea voyages bring home more.', { timber: 300, coin: 400 }, 150)],
  market: [lv('An upper hall', 'Two more trade here.', { timber: 300, coin: 600 }, 260), lv('A clock and cupola', 'Two more, and one more trade route.', { timber: 700, coin: 1400, food: 500 }, 520),
    lv('Arcades', 'Stalls under the arches pay rent.', { timber: 2200, coin: 2400, food: 2000 }, 700), lv('A great hall above', 'The rents double.', { timber: 3200, coin: 3600, food: 3000 }, 900)],
  longwharf: [lv('Stores along the wharf', 'Two more trade here.', { timber: 500, coin: 800 }, 320), lv('The outer end', 'Two more, and one more trade route.', { timber: 900, coin: 1800, food: 600 }, 640),
    lv('Counting houses', 'Voyages bring home a tenth more.', { timber: 2600, coin: 2800, food: 2200 }, 800), lv('Deep water berths', 'A tenth more again.', { timber: 3800, coin: 4200, food: 3200 }, 1000)],
  lighthouse: [lv('A taller tower', 'Sees much farther over the water.', { timber: 200, coin: 500 }, 180), lv('A great lamp', 'Ships are lost half as often.', { timber: 400, coin: 1000 }, 320),
    lv('A keeper\'s house', 'Sees farther still.', { timber: 1600, coin: 1800, food: 1200 }, 500), lv('A stone tower', 'It stands for good, and draws trade.', { timber: 2600, coin: 3000, food: 2400 }, 700)],
  meetinghouse: [lv('Galleries', 'Settlers come sooner.', { timber: 120, coin: 150 }, 70), lv('A steeple and bell', 'Companies near it take heart faster.', { timber: 200, coin: 450 }, 140)],
  tavern: [lv('A back room', 'Rumours come oftener.', { timber: 120, coin: 150 }, 60), lv('A sign known afar', 'Rumours are worth more.', { timber: 200, coin: 450 }, 120)],
  printshop: [lv('A second press', 'Bigger parcels from the country.', { timber: 120, coin: 150 }, 60), lv('A weekly paper', 'Bigger still, and companies muster sooner.', { timber: 200, coin: 450 }, 120)],
  ropewalk: [lv('A longer walk', 'Voyages bring home a seventh more.', { timber: 120, coin: 150 }, 60), lv('A sail loft', 'Voyages bring home more again.', { timber: 200, coin: 450 }, 120)],
  warehouse: [lv('A brick vault', 'Keeps two thirds from raiders.', { timber: 120, coin: 150 }, 60), lv('Iron doors', 'Keeps four fifths from raiders.', { timber: 200, coin: 450 }, 120)],
  well: [lv('A pump', 'Water for 40 people.', { timber: 30, coin: 40 }, 20), lv('Stone troughs', 'Water for 50 people.', { timber: 40, coin: 100 }, 30)],
};
/** places at work that a raised building adds, by level */
export const LEVEL_SLOTS: Partial<Record<BuildingType, Partial<Record<'food' | 'coin', number[]>>>> = {
  field: { food: [0, 1, 1] }, wharf: { food: [0, 1, 2], coin: [0, 1, 2] }, post: { coin: [0, 1, 2] }, shipyard: { coin: [0, 1, 1] },
  market: { coin: [0, 2, 4, 4, 4] }, longwharf: { coin: [0, 2, 4, 4, 4] },
};
export const CITY = {
  /** a settler walks in this often when little is wanting */
  settlers: 150,
  /** coin each second for each person, when every need is met */
  content: 0.004,
  rent: 0.035, dues: 0.15, /** coin each second from each late stage of the market hall or lighthouse */ stalls: 0.12,
  rumour: [300, 230, 170], parcel: 240, keep: [0.5, 0.67, 0.8],
  siting: { wharf: 12, meeting: 14, market: 14 },
};
