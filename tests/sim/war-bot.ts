import { sim } from '../../src/war/sim';
import type { Choice, Tactic, War } from '../../src/war/types';
import { TOWN_IDS } from '../../src/war/sim/data';

export type BotName = 'hint' | 'random' | 'rusher' | 'builder' | 'persuader' | 'idle' | 'stormer' | 'starver';
export const BOTS: BotName[] = ['hint', 'random', 'rusher', 'builder', 'persuader', 'idle', 'stormer', 'starver'];

const open = (w: War): Choice[] => TOWN_IDS.flatMap((t) => sim.choices(w, t)).filter((c) => !c.blocked);

const first = (list: Choice[], ...want: ((c: Choice) => boolean)[]): string | undefined => {
  for (const f of want) { const c = list.find(f); if (c) return c.key; }
  return undefined;
};
const ends = (s: string) => (c: Choice): boolean => c.key.endsWith(s);
const inLines = (c: Choice): boolean => c.town === 'cambridge' || c.town === 'charlestown';
const toLines = (c: Choice): boolean => c.kind === 'march' && c.town === 'cambridge' && c.army !== 'ward' && c.army !== 'arnold';

/** makes ready, and goes in only when the choice says the chance is fair */
function stormer(w: War, list: Choice[]): string | undefined {
  const lack = sim.choices(w, 'boston').find((c) => c.title.startsWith('Storm'))?.does ?? '';
  return first(list, (c) => c.title.startsWith('Storm') && c.does.includes('A fair chance'),
    (c) => lack.includes('powder') && (/powder|askpowder|ship|arms/.test(c.key)),
    ends('|raid'), toLines, (c) => c.kind === 'raise' && c.key.includes('new-') && !c.key.includes('arnold'), (c) => c.kind === 'raise' && inLines(c), ends(':regiment'), ends(':heal'),
    ends(':regular'), ends(':hard'), ends(':crews'), (c) => c.kind === 'drill' && inLines(c), ends(':mend'),
    ends('|cellars'), (c) => c.kind === 'raise', ends('|meeting'), ends(':slow'), ends(':doctor'), ends(':route'), ends(':ship'), ends('|drill'), ends('|wharf'), ends(':loan'));
}

/** shuts the town and strips the islands */
function starver(_w: War, list: Choice[]): string | undefined {
  return first(list, ends('|raid'), toLines, ends('|meeting'), ends(':slow'), ends(':doctor'), ends(':meeting'), ends(':push'), ends(':speak'),
    (c) => c.kind === 'raise' && c.key.includes('new-') && !c.key.includes('arnold'), ends(':route'), ends('|wharf'),
    (c) => c.kind === 'raise' && inLines(c), ends(':ship'), ends(':askpowder'), ends('|cellars'), ends(':case'), (c) => c.kind === 'drill' && inLines(c));
}

function chooser(seed: number): () => number {
  let s = seed * 2654435761 >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export interface Log { war: War; steps: number; trace: string[]; shotsBeforeWar: boolean }

export function playBot(seed: number, bot: BotName, level: War['level'] = 'fair', check?: (w: War) => void): Log {
  const w = sim.create(seed, level), r = chooser(seed + 7), trace: string[] = [];
  let steps = 0, shotsBeforeWar = false;
  while (w.phase !== 'end') {
    if (++steps > 600) throw new Error(`${bot} ${seed} never ended: ${w.phase} ${w.season.n}`);
    check?.(w);
    if (w.phase === 'news') {
      const c = w.news[0]!.choices;
      const key = bot === 'random' ? c[Math.floor(r() * c.length)]!.key
        : bot === 'rusher' ? (c.find((x) => /stand|dig|press/.test(x.key.split(':')[1]!)) ?? c[0]!).key
        : bot === 'stormer' || bot === 'starver' ? (c.find((x) => /washington:give|rouse:yes|newyear:pay|harvest:pay/.test(x.key)) ?? c[0]!).key
        : bot === 'idle' ? c[c.length - 1]!.key : c[0]!.key;
      must(sim.answer(w, key));
    } else if (w.phase === 'orders') {
      for (let i = 0; i < 8 && w.orders.length < w.ordersMax; i++) {
        const list = open(w);
        let pick: string | undefined;
        if (bot === 'hint') pick = sim.hint(w)?.key;
        else if (bot === 'random') pick = list[Math.floor(r() * list.length)]?.key;
        else if (bot === 'rusher') pick = (list.find((c) => c.title.startsWith('Storm')) ?? list.find((c) => c.kind === 'march' && c.to === 'cambridge') ?? list.find((c) => c.kind === 'raise') ?? list.find((c) => c.kind === 'drill'))?.key;
        else if (bot === 'builder') pick = (list.find((c) => c.kind === 'build') ?? list.find((c) => c.title === 'Open a trade route') ?? list[Math.floor(r() * list.length)])?.key;
        else if (bot === 'persuader') pick = (list.find((c) => c.kind === 'send' && (/warms/i.test(c.does) || c.title === 'Open a trade route')) ?? list.find((c) => c.key.endsWith('|meeting') || c.key.endsWith('|press')))?.key;
        else if (bot === 'stormer') pick = stormer(w, list);
        else if (bot === 'starver') pick = starver(w, list);
        if (!pick) break;
        trace.push(pick);
        must(sim.give(w, pick));
      }
      sim.play(w);
    } else if (w.phase === 'battle') {
      if (!w.war) shotsBeforeWar = w.battle!.them.army !== 'column';
      if (w.battle!.over) sim.go(w);
      else {
        const ok = w.battle!.orders.filter((o) => !o.blocked).map((o) => o.id);
        const t: Tactic = bot === 'random' ? ok[Math.floor(r() * ok.length)]! : bot === 'rusher' ? (ok.includes('charge') ? 'charge' : ok.includes('volley') ? 'volley' : 'back')
          : w.battle!.us.spirit < 35 && ok.includes('back') ? 'back' : ok.includes('volley') ? 'volley' : 'back';
        must(sim.tactic(w, t));
      }
    } else if (w.phase === 'mirror') sim.go(w);
    else throw new Error(`stuck in ${w.phase}`);
  }
  return { war: w, steps, trace, shotsBeforeWar };
}

function must(e: string | null): void {
  if (e) throw new Error(e);
}
