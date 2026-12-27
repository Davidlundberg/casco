/** Every order open in a town or abroad, with its price, its effect in words and why it is blocked. */
import type { Choice, TownId, War } from '../types';
import { abroadSpecs } from './abroad';
import { armySpecs } from './army';
import { buildSpecs } from './build';
import { TOWNS } from './data';
import { hid, warns } from './lib';
import { lines } from './odds';
import { secretSpecs } from './secret';
import { sendSpecs } from './send';
import type { Spec } from './spec';

export const specsAt = (w: War, town: TownId): Spec[] => [...sendSpecs(w, town), ...armySpecs(w, town), ...secretSpecs(w, town), ...buildSpecs(w, town)];

/** the spec behind a key, wherever it lives */
export function findSpec(w: War, key: string): Spec | undefined {
  const place = key.split('|')[1] as TownId;
  return (TOWNS[place] ? specsAt(w, place) : abroadSpecs(w, true)).find((s) => s.key === key);
}

const phaseBlock = (w: War): string | null =>
  w.phase === 'orders' ? null : w.phase === 'news' ? 'Answer the news first.' : w.phase === 'end' ? 'The war is over.' : 'Wait until this is settled.';

const queued = (w: War): Set<string> => new Set(hid(w).queue.map((q) => q.key));

function blocked(w: War, s: Spec, phase: string | null, done: Set<string>): string | null {
  if (phase) return phase;
  if (done.has(s.key)) return 'Already ordered.';
  if (s.why) return s.why;
  if (s.person && w.people[s.person].spent) return `${w.people[s.person].name} is already busy this turn.`;
  if (s.army && w.armies.find((a) => a.id === s.army)?.spent) return 'That army already has orders.';
  for (const k of ['coin', 'powder', 'influence'] as const) if ((s.cost[k] ?? 0) > w.stores[k]) {
    return `Needs ${s.cost[k]} ${k}.${k === 'powder' ? ' Powder comes from powder mills, from Hancock by sea, and from the forts.' : ''}`;
  }
  return null;
}

function show(w: War, list: Spec[]): Choice[] {
  const phase = phaseBlock(w), done = queued(w), hot = hid(w).queue.reduce((n, q) => n + q.heat, 0);
  return list.map((s): Choice => {
    const { why: _why, run: _run, says, risk, heat, ...rest } = s;
    return { ...rest, does: `${rest.does}${warns(w, heat ?? 0, done.has(s.key) ? 0 : hot)}`, ...(says ? { says } : {}), ...(risk ? { risk } : {}), blocked: blocked(w, s, phase, done) };
  });
}

export const choices = (w: War, town: TownId): Choice[] => (TOWNS[town] ? show(w, specsAt(w, town)) : []);
export const abroad = (w: War): Choice[] => show(w, abroadSpecs(w));

export function give(w: War, key: string): string | null {
  const s = findSpec(w, key);
  if (!s) return 'There is no such order.';
  const why = blocked(w, s, phaseBlock(w), queued(w));
  if (why) return why;
  const coin = s.cost.coin ?? 0, powder = s.cost.powder ?? 0, influence = s.cost.influence ?? 0;
  w.stores.coin -= coin;
  w.stores.powder -= powder;
  w.stores.influence -= influence;
  if (s.person) w.people[s.person].spent = true;
  // an assault or the guns take every army in the lines
  const together = key === 'dig|boston|heights' || (s.kind === 'attack' && s.town === 'boston' && !key.includes('raid'));
  const armies = !s.army ? [] : together ? lines(w).map((a) => a.id) : [s.army];
  for (const a of w.armies) if (armies.includes(a.id)) a.spent = true;
  // anything else for a standing guard takes its place
  const h = hid(w);
  for (const k of h.kept.filter((k) => armies.includes(k.split('|')[2]!))) {
    h.queue = h.queue.filter((q) => q.key !== k);
    w.orders = w.orders.filter((o) => o.key !== k);
    h.kept = h.kept.filter((x) => x !== k);
    for (const a of w.armies) if (armies.includes(a.id)) delete a.guarding;
  }
  hid(w).tally[s.road]++;
  hid(w).queue.push({ heat: s.heat ?? 0, key, town: s.town, coin, powder, influence, person: s.person ?? null, armies });
  const named = s.kind === 'send' && s.person && s.town ? `${w.people[s.person].name}: ${s.title}` : s.title;
  const where = s.town && s.kind !== 'march' && !s.title.includes(TOWNS[s.town].name) ? `, ${TOWNS[s.town].name}` : '';
  w.orders.push({ key, title: `${named}${where}` });
  return null;
}

export function undo(w: War, key: string): string | null {
  if (w.phase !== 'orders') return 'It is too late to take that back.';
  const q = hid(w).queue, i = q.findIndex((x) => x.key === key);
  if (i < 0) return 'That order was not given.';
  const [o] = q.splice(i, 1);
  const road = findSpec(w, key)?.road;
  const h = hid(w);
  if (road && !h.kept.includes(key)) h.tally[road]--;
  if (h.kept.includes(key)) {
    h.kept = h.kept.filter((x) => x !== key);
    for (const a of w.armies) if (a.id === key.split('|')[2]) delete a.guarding;
  }
  w.stores.coin += o!.coin;
  w.stores.powder += o!.powder;
  w.stores.influence += o!.influence;
  if (o!.person) w.people[o!.person].spent = false;
  for (const a of w.armies) if (o!.armies.includes(a.id)) a.spent = false;
  w.orders = w.orders.filter((x) => x.key !== key);
  return null;
}
