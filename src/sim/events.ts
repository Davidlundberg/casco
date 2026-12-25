import type { EventDef, TownState } from '../types';
import { SEASON_SECONDS } from './balance';

interface Effect {
  food?: number; timber?: number; coin?: number;
  /** permanent change to income per minute */
  incFood?: number; incTimber?: number; incCoin?: number;
  /** added to raid size (0.1 = a tenth bigger) */
  raid?: number;
  /** battle modifiers as fractions */
  resolve?: number; accuracy?: number; melee?: number;
  /** change to every company's strength */
  men?: number;
}
interface SimEvent extends EventDef { at: number; effects: [Effect, Effect] }

const at = (season: number, sec: number) => season * SEASON_SECONDS + sec;

const LIST: SimEvent[] = [
  {
    id: 'masts', at: at(1, 20), title: 'The Broad Arrow', date: 'Summer 1754',
    body: "A surveyor has blazed three cuts, the King's Broad Arrow, on the great pines behind the village. White pines 24 inches and up are reserved for the navy. Your men meant to saw them.",
    choices: [
      { label: 'Haul them as masts', result: 'The marked pines go down to the shore whole.', effectText: 'Coin +35 now. Timber income 1 less a minute.' },
      { label: 'Saw them anyway', result: 'The marked pines become boards, quietly.', effectText: 'Timber +50 now. Coin income 1 less a minute.' },
    ],
    effects: [{ coin: 35, incTimber: -1 }, { timber: 50, incCoin: -1 }],
  },
  {
    id: 'halifax', at: at(2, 25), title: 'Forts on the Kennebec', date: 'Autumn 1754',
    body: "The Province and the Kennebec Proprietors are pushing Fort Halifax and Fort Western up the river, into Wabanaki country. Dummer's Treaty never settled who holds that land. Some neighbours here fear what follows.",
    choices: [
      { label: 'Sell timber to the forts', result: 'Your boards go up the Kennebec.', effectText: 'Coin +45 now. The raid will be larger.' },
      { label: 'Keep out of it', result: 'No boards from this village go upriver.', effectText: 'No money. The raid will be a little smaller.' },
    ],
    effects: [{ coin: 45, raid: 0.08 }, { raid: -0.06 }],
  },
  {
    id: 'penobscot', at: at(5, 20), title: 'Traders at the door', date: 'Summer 1755',
    body: 'Massachusetts has declared war on the eastern nations, but not on the Penobscot. A few Penobscot come to trade, as before. In July men under James Cargill killed about a dozen Penobscot regardless.',
    choices: [
      { label: 'Trade with them', result: 'Pelts and cloth change hands at the shore.', effectText: 'Coin income 2 more a minute. Raid smaller. Neighbours quarrel: resolve 6% lower.' },
      { label: 'Send them on', result: 'They leave without trading. The men go back to work.', effectText: 'Timber +35 now. Resolve 4% higher. Raid a little larger.' },
    ],
    effects: [{ incCoin: 2, raid: -0.06, resolve: -0.06 }, { timber: 35, resolve: 0.04, raid: 0.04 }],
  },
  {
    id: 'phips', at: at(6, 20), title: 'The proclamation', date: '3 November 1755',
    body: "Lieutenant Governor Phips has declared the Penobscot enemies and offers money for their scalps, children's included. The Penobscot you know have done this village no harm.",
    choices: [
      { label: 'Keep trading quietly', result: 'The back door stays open after dark.', effectText: 'Food +25, coin +15. Raid smaller. A divided village: resolve 8% lower.' },
      { label: 'Shut the door', result: 'The village bars its door to them.', effectText: 'Resolve 7% higher. The raid will be larger.' },
    ],
    effects: [{ food: 25, coin: 15, raid: -0.07, resolve: -0.08 }, { resolve: 0.07, raid: 0.08 }],
  },
  {
    id: 'quake', at: at(6, 50), title: 'The ground shakes', date: '18 November 1755',
    body: 'Before dawn the earth heaved all over New England. Chimneys are cracked and fences are down. The mending can be done now, or the men can stay at their own work.',
    choices: [
      { label: 'Mend together', result: 'Every chimney is sound before the snow.', effectText: 'Timber 40 less. Resolve 5% higher.' },
      { label: 'Each sees to his own', result: 'Some houses stay cold and cracked.', effectText: 'Food +20. Resolve 5% lower.' },
    ],
    effects: [{ timber: -40, resolve: 0.05 }, { food: 20, resolve: -0.05 }],
  },
  {
    id: 'levy', at: at(12, 20), title: 'The Province asks for men', date: 'Spring 1757',
    body: 'A letter from Boston asks the village to send men to the war. You can let some go, or plead your exposed place on the Eastward and pay to keep them home.',
    choices: [
      { label: 'Send men', result: 'Wages come home, and a few men return seasoned.', effectText: 'Coin +45. Each company 2 men fewer. Shooting 8% truer.' },
      { label: 'Pay to keep them', result: 'The companies stay whole.', effectText: 'Coin 35 less. Each company keeps its men.' },
    ],
    effects: [{ coin: 45, men: -2, accuracy: 0.08 }, { coin: -35 }],
  },
  {
    id: 'winter', at: at(15, 25), title: 'A hard winter', date: 'Winter 1757',
    body: 'Snow lies to the window sills and some families will run short before the thaw. The stores can be opened to all, or each house can keep what it has.',
    choices: [
      { label: 'Open the stores', result: 'Nobody goes hungry, and they remember it.', effectText: 'Food 45 less. Resolve 8% higher.' },
      { label: 'Each house keeps its own', result: 'The surplus is sold down the coast.', effectText: 'Coin +25. Resolve 6% lower.' },
    ],
    effects: [{ food: -45, resolve: 0.08 }, { coin: 25, resolve: -0.06 }],
  },
];

export const EVENTS: Record<string, EventDef> = Object.fromEntries(
  LIST.map(({ id, title, date, body, choices }) => [id, { id, title, date, body, choices }]),
);
export const EVENT_SCHEDULE: { id: string; at: number }[] = LIST.map((e) => ({ id: e.id, at: e.at }));

/** resources are clamped by the caller to 0..capacity */
export function applyEvent(s: TownState, id: string, choice: 0 | 1): void {
  const ev = LIST.find((e) => e.id === id);
  if (!ev) return;
  const fx = ev.effects[choice];
  for (const r of ['food', 'timber', 'coin'] as const) s.res[r] += fx[r] ?? 0;
  for (const k of ['incFood', 'incTimber', 'incCoin', 'raid', 'resolve', 'accuracy', 'melee', 'men'] as const) {
    if (fx[k] !== undefined) s.flags[k] = (s.flags[k] ?? 0) + fx[k]!;
  }
  s.flags[`choice_${id}`] = choice;
}
