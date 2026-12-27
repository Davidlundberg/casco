/** Five ways of playing the whole war, used by the tests. */
import { sim } from '../../src/war/sim';
import { TOWN_IDS } from '../../src/war/sim/data';
import type { Choice, Tactic, War } from '../../src/war/types';

export const BOTS = ['hint', 'arms', 'purse', 'union', 'random'] as const;
export type BotName = (typeof BOTS)[number];
export type Level = War['level'];

export const everything = (w: War): Choice[] => [...TOWN_IDS.flatMap((t) => sim.choices(w, t)), ...sim.abroad(w)];
export const open = (w: War): Choice[] => everything(w).filter((c) => !c.blocked);

function chooser(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

const arg = (c: Choice): string => c.key.split('|')[2]!;
const place = (c: Choice): string => c.key.split('|')[1]!;

/** wants in order of preference; each turn every want that can be had is taken */
type Want = (c: Choice, w: War) => boolean;
const ends = (s: string): Want => (c) => c.key.endsWith(s);
const build = (kind: string, max = 3): Want => (c, w) => c.kind === 'build' && arg(c) === kind && (w.towns[c.town!].built.find((b) => b.id === kind)?.level ?? 0) < max;
const calm: Want = (c, w) => !w.war && w.temper >= 30 && c.key.endsWith('jadams:law');
const free: Want = (c) => arg(c).startsWith('free:');
const colony: Want = (c) => place(c).startsWith('colony:');
const spare = (w: War): boolean => w.stores.coin >= 8;
/** the companies, on any road: face a guard, get ahead of them, stand in the towns */
const talk = (c: Choice, w: War): boolean => w.rumour.includes(`posted at ${w.towns[c.town!].name}`) || w.rumour.includes(`column for ${w.towns[c.town!].name}`);
const posted = (c: Choice, w: War): boolean => w.armies.some((a) => a.id === `post-${c.town}`);
const COMPANIES: Want[] = [
  (c) => arg(c).startsWith('face:'),
  (c, w) => c.kind === 'march' && !w.war && (posted(c, w) || talk(c, w)) && !w.armies.some((a) => a.side === 'us' && a.at === c.town),
  (c, w) => c.kind === 'raise' && !w.war && posted(c, w) && w.stores.coin >= 10,
  (c, w) => c.key.startsWith('guard|') && !w.war,
];
const SINKS: Want[] = [
  ends('|privateer'),
  (c, w) => c.kind === 'build' && w.stores.coin >= 45,
  (c, w) => arg(c).startsWith('arm:') && w.stores.coin >= 35,
  ends(':cannon'),
];

const ARMS: Want[] = [
  (c, w) => c.kind === 'attack' && place(c) === 'boston' && w.war && c.does.includes('A fair chance'),
  ends('|heights'),
  (c, w) => c.kind === 'attack' && !arg(c).startsWith('raid') && place(c) !== 'boston' && w.war && c.does.includes('A fair chance'),
  (c, w) => c.kind === 'march' && place(c) === 'cambridge' && w.war && w.armies.find((a) => a.id === arg(c))!.at !== 'charlestown',
  (c, w) => c.kind === 'attack' && arg(c).startsWith('raid') && w.war,
  (c, w) => c.kind === 'raise' && arg(c).startsWith('new-') && (w.war || w.temper > 55),
  (c, w) => c.kind === 'raise' && w.war && w.stores.coin > 8,
  ends(':haul'), ends(':guns'),
  (c, w) => c.kind === 'drill' && w.war && spare(w),
  ends('franklin:argue'),
  (c, w) => place(c).startsWith('colony:') && w.colonies.filter((x) => x.with).length < 8 && (w.war || w.temper < 70),
  (c, w) => c.kind === 'send' && (c.person === 'washington' || arg(c) === 'knox:train') && spare(w),
  (c, w) => arg(c).endsWith(':powder') && w.stores.powder < 10,
  ends('|cargo'),
  (c, w) => arg(c).endsWith(':money') && w.stores.coin < 6,
  free,
  ends('|unmask'), (c) => c.kind === 'spy' && place(c) === 'boston' && arg(c) === 'ring',
  build('wharf', 2), build('cellars', 2), build('powder', 2), build('drill', 1), build('fishery', 1),
  ends(':route'),
  (c, w) => !w.war && arg(c) === 'adams:rouse' && w.stores.influence > 3,
  ...COMPANIES, ...SINKS,
];

const PURSE: Want[] = [
  free, calm,
  ends('franklin:argue'), ends('franklin:letters'), ends(':refuse'),
  ends('|unmask'), (c) => c.kind === 'spy' && place(c) === 'boston' && arg(c) === 'ring', ends('|mail'),
  (c, w) => (arg(c) === 'cargo' || arg(c) === 'cutter') && (w.temper < 60 || w.war) && !/even|two chances/i.test(c.risk ?? ''),
  build('wharf', 2), build('fishery', 2), build('press', 2), build('committee', 1), ends(':route'),
  (c, w) => arg(c).endsWith(':money') && w.stores.coin < 5,
  (c, w) => c.kind === 'send' && /warms/.test(c.does) && c.town !== null && w.towns[c.town].lean < 40,
  ...COMPANIES, ...SINKS,
];

const UNION: Want[] = [
  free, calm,
  (c) => place(c) === 'congress', ends('franklin:letters'), colony,
  ends('|unmask'), (c) => c.kind === 'spy' && place(c) === 'boston' && arg(c) === 'ring',
  ends('franklin:argue'),
  (c, w) => arg(c) === 'cargo' && (w.temper < 60 || w.war) && !/even|two chances/i.test(c.risk ?? ''),
  build('committee'), build('press'), build('meeting', 2), build('wharf', 2), build('fishery', 1), ends(':route'),
  (c, w) => arg(c).endsWith(':money') && w.stores.coin < 5,
  (c, w) => c.kind === 'send' && /warms/.test(c.does) && c.town !== null && w.towns[c.town].lean < 36,
  ...COMPANIES, ...SINKS,
];

/** enlists, drills and holds the roads round Boston, and never attacks anything */
const SIEGE: Want[] = [
  (c, w) => c.kind === 'march' && place(c) === 'cambridge' && w.war && !['cambridge', 'charlestown'].includes(w.armies.find((a) => a.id === arg(c))!.at),
  (c, w) => c.kind === 'raise' && arg(c).startsWith('new-') && (w.war || w.temper > 55),
  (c, w) => c.kind === 'raise' && w.war && w.stores.coin > 8 && ['cambridge', 'charlestown'].includes(c.town!),
  (c, w) => c.kind === 'drill' && w.war && spare(w) && ['cambridge', 'charlestown'].includes(c.town!),
  (c, w) => arg(c).endsWith(':powder') && w.stores.powder < 6,
  (c, w) => arg(c).endsWith(':money') && w.stores.coin < 6,
  free,
  build('wharf', 2), build('fishery', 1), build('powder', 1), build('cellars', 2),
  ...COMPANIES,
];

function policies(w: War, bot: BotName | 'siege', r: () => number): void {
  const want: Partial<Record<BotName | 'siege', string[]>> = { siege: ['smuggle', 'muster'], arms: ['smuggle', 'muster'], purse: ['boycott'], union: ['boycott'] };
  if (bot === 'random') { if (r() < 0.08) sim.policy(w, (['boycott', 'smuggle', 'muster'] as const)[Math.floor(r() * 3)]!); return; }
  for (const p of w.policies) {
    let on = !!want[bot]?.includes(p.id);
    // the war bot stops running goods once there is war and pay to find
    if ((bot === 'arms' || bot === 'siege') && w.war && p.id === 'smuggle') on = true;
    if (p.on !== on && !p.blocked) sim.policy(w, p.id);
  }
}

function orders(w: War, bot: BotName | 'siege', r: () => number, trace: string[]): void {
  if (bot === 'random') {
    const n = Math.floor(r() * 7);
    for (let i = 0; i < n; i++) {
      const list = open(w);
      const c = list[Math.floor(r() * list.length)];
      if (!c) return;
      trace.push(c.key);
      must(sim.give(w, c.key));
    }
    return;
  }
  if (bot === 'hint') {
    for (let i = 0; i < 40; i++) {
      const h = sim.hint(w);
      if (!h) return;
      if (h.text.startsWith('Switch on the boycott')) must(sim.policy(w, 'boycott'));
      trace.push(h.key);
      must(sim.give(w, h.key));
    }
    return;
  }
  const wants = bot === 'siege' ? SIEGE : bot === 'arms' ? ARMS : bot === 'purse' ? PURSE : UNION;
  // asked again only after an order: prices and people change
  let list: Choice[] | null = null;
  for (const want of wants) {
    for (let i = 0; i < 24; i++) {
      list ??= sim.abroad(w).concat(TOWN_IDS.flatMap((t) => sim.choices(w, t)));
      const c = list.find((x) => !x.blocked && want(x, w));
      if (!c) break;
      trace.push(c.key);
      must(sim.give(w, c.key));
      list = null;
    }
  }
}

export interface Log { war: War; turns: number; trace: string[] }

/** what a test may watch: every step, each turn before its orders, and after them */
export interface Watch { step?(w: War): void; given?(w: War): void }

export function playBot(seed: number, bot: BotName | 'siege', level: Level = 'fair', check?: (w: War) => void, watch: Watch = {}): Log {
  const w = sim.create(seed, level), r = chooser(seed + 7), trace: string[] = [];
  let steps = 0, turns = 0;
  while (w.phase !== 'end') {
    if (++steps > 1500) throw new Error(`${bot} ${seed} never ended: ${w.phase} ${w.when.n}`);
    watch.step?.(w);
    if (w.phase === 'news') {
      const list = w.news[0]!.choices;
      const key = bot === 'random' ? list[Math.floor(r() * list.length)]!.key
        : (bot === 'arms' || bot === 'siege') && w.news[0]!.id === 'r-column' ? 'r-column:stand'
        : list[0]!.key;
      must(sim.answer(w, key));
    } else if (w.phase === 'orders') {
      if (++turns > 200) throw new Error(`${bot} ${seed} took over 200 turns`);
      check?.(w);
      if (bot !== 'hint') policies(w, bot, r);
      orders(w, bot, r, trace);
      watch.given?.(w);
      sim.play(w);
    } else if (w.phase === 'battle') {
      if (w.battle!.over) sim.go(w);
      else {
        const ok = w.battle!.orders.filter((o) => !o.blocked).map((o) => o.id);
        const t: Tactic = bot === 'random' ? ok[Math.floor(r() * ok.length)]!
          : w.battle!.us.spirit < 35 && ok.includes('back') ? 'back' : ok.includes('volley') ? 'volley' : 'back';
        must(sim.tactic(w, t));
      }
    } else if (w.phase === 'mirror') sim.go(w);
    else throw new Error(`stuck in ${w.phase}`);
  }
  return { war: w, turns, trace };
}

function must(e: string | null): void {
  if (e) throw new Error(e);
}
