/** Everything a piece can be told to do this turn, with the reason when it cannot. */
import type { Force, Game, Leader, Option, PlaceId } from '../types';
import { COMMITTEE_MAX, LAST_TURN, LEADERS, MAX_MEN, MAX_TRAINING, MAX_WORKS, MUSTER_STEP, PLACES } from './data';
import { companies, crownHolds, fmt, force, hid, nameOf } from './lib';

const opt = (piece: string, key: string, place: PlaceId, title: string, does: string, blocked: string | null = null, more: Partial<Option> = {}): Option =>
  ({ key, piece, kind: 'act', place, title, does, fight: false, far: false, blocked, ...more });

export function musterSize(g: Game, at: PlaceId): number {
  const s = g.places[at].support;
  if (s <= 0) return 0;
  const n = (s + PLACES[at].roads.filter((p) => g.places[p].support >= 2).length) * MUSTER_STEP;
  return Math.max(MUSTER_STEP, n);
}

/** places within `n` roads; `clear` says whether a way there avoids every place the Crown's men hold */
function within(g: Game, from: PlaceId, n: number, passBoston: boolean): { to: PlaceId; roads: number; clear: boolean }[] {
  const all = new Map<PlaceId, number>();
  const clean = new Map<PlaceId, number>([[from, 0]]);
  let edge: PlaceId[] = [from];
  let cleanEdge: PlaceId[] = [from];
  for (let i = 1; i <= n; i++) {
    edge = edge.flatMap((a) => PLACES[a].roads).filter((b) => b !== from && !all.has(b) && !!all.set(b, i));
    cleanEdge = cleanEdge
      .filter((a) => a === from || !crownHolds(g, a) || (passBoston && a === 'boston'))
      .flatMap((a) => PLACES[a].roads).filter((b) => !clean.has(b) && !!clean.set(b, i));
  }
  return [...all].map(([to, roads]) => ({ to, roads: clean.get(to) ?? roads, clear: clean.has(to) }));
}

function leaderOptions(g: Game, l: Leader): Option[] {
  if (l.held) return [];
  const out: Option[] = [];
  for (const m of within(g, l.at, LEADERS[l.id].reach, true)) {
    const regulars = m.to !== 'boston' && crownHolds(g, m.to);
    out.push(opt(l.id, `move:${l.id}:${m.to}`, m.to, `Go to ${nameOf(m.to)}`, `${LEADERS[l.id].name} goes to ${nameOf(m.to)}.`,
      regulars ? `Regulars hold ${nameOf(m.to)}.` : m.clear ? null : 'Regulars hold the road.', { kind: 'move' }));
  }
  const at = l.at;
  if (at === 'boston') return out;
  const place = g.places[at];
  const watched = crownHolds(g, at) ? 'The regulars are watching.' : null;
  const step = l.id === 'adams' ? 2 : 1;
  const gain = Math.min(step, 3 - place.support);
  out.push(opt(l.id, `act:${l.id}:speak`, at, 'Speak for the cause', `Support in ${place.name} rises by ${gain || step}.`,
    watched ?? (gain <= 0 ? 'Everyone here is already with us.' : null)));
  const need = l.id === 'warren' ? 1 : 2;
  const settled = PLACES[at].roads.every((p) => p === 'boston' || g.places[p].support > COMMITTEE_MAX - 1);
  const does = [
    'Twice the minute men here.',
    settled ? 'Every neighbour is with us already.' : 'Each month it wins a neighbour toward us.',
    PLACES.boston.roads.includes(at) ? 'Shows the Crown\'s real plan.' : '',
  ].filter(Boolean).join(' ');
  out.push(opt(l.id, `act:${l.id}:committee`, at, 'Found a committee', does,
    watched ?? (place.committee ? 'There is already a committee here.' : place.support < need ? `Too few here are with us yet. Support must be ${need} or more.` : null)));
  return out;
}

const keepOrder = (g: Game, to: PlaceId): string =>
  (g.places[to].support <= 0 && !crownHolds(g, to) ? ' Our men would keep order there, and the town comes a step toward us.' : '');

function companyOptions(g: Game, c: Force): Option[] {
  const out: Option[] = [];
  const at = c.at;
  const place = g.places[at];
  for (const m of within(g, at, 2, false)) {
    const to = m.to;
    if (to === 'boston') {
      if (m.roads === 1) out.push(opt(c.id, `move:${c.id}:boston`, to, 'March on Boston', 'Boston is held by 3,000 regulars.', 'Boston is too strong to storm.', { kind: 'move' }));
      continue;
    }
    const fight = crownHolds(g, to);
    const far = m.roads > 1;
    const order = fight ? (g.places[to].support < 3 ? ' If we win and stay, the town comes toward us.' : '') : keepOrder(g, to);
    const does = `${fight ? `Attack the regulars at ${nameOf(to)}.` : `The men march to ${nameOf(to)}.`}${far ? ' Two roads in a month leaves them tired.' : ''}${order}`;
    out.push(opt(c.id, `move:${c.id}:${to}`, to, fight ? `Strike at ${nameOf(to)}` : `March to ${nameOf(to)}`, does,
      m.clear ? null : 'Regulars hold the road.', { kind: 'move', fight, far }));
  }
  if (place.store) {
    /* the other company may already be taking this store away */
    const taken = g.orders.some((o) => o.piece !== c.id && o.key.startsWith('carry:') && force(g, o.piece)?.at === at);
    /* in April their road is already chosen, and moving the powder no longer moves the fight */
    const { plan, stores } = hid(g);
    const april = stores.concord !== at ? ''
      : g.turn === LAST_TURN && plan.kind === 'column' ? ` The regulars are already on their way to ${nameOf(plan.path[plan.path.length - 1]!)} and will not follow it.`
        : ' The regulars come for this powder in April, so where it stands is where that fight will be.';
    for (const to of PLACES[at].roads) {
      if (to === 'boston') continue;
      const bound = g.orders.some((o) => o.piece !== c.id && o.key.startsWith('carry:') && o.key.endsWith(`:${to}`));
      const blocked = taken ? 'The powder is already going with the other company.' : bound ? `The other company is already taking powder to ${nameOf(to)}.` : crownHolds(g, to) ? 'We cannot carry powder into a fight.' : g.places[to].store ? `There is already a store at ${nameOf(to)}.` : null;
      out.push(opt(c.id, `carry:${c.id}:${to}`, to, `Carry the stores to ${nameOf(to)}`, `The powder goes with the men to ${nameOf(to)}.${keepOrder(g, to)}${april}`, blocked, { kind: 'move' }));
    }
  }
  const n = Math.min(musterSize(g, at), MAX_MEN - c.men);
  out.push(opt(c.id, `act:${c.id}:muster`, at, 'Muster', n > 0 ? `${fmt(n)} more ${n === 1 ? 'man joins' : 'men join'} the company.` : 'Calls men to the company.',
    place.support <= 0 ? 'No one here will turn out.' : c.men >= MAX_MEN ? 'The company is as large as it can be.' : null));
  out.push(opt(c.id, `act:${c.id}:drill`, at, 'Drill', 'The men learn to fight better, for good.', c.training >= MAX_TRAINING ? 'The men are as well drilled as they can be.' : null));
  out.push(opt(c.id, `act:${c.id}:dig`, at, 'Dig in', `Earthworks at ${place.name} help our companies when they defend it.`, place.works >= MAX_WORKS ? 'The works here are as strong as we can make them.' : null));
  return out;
}

export function options(g: Game, piece: string): Option[] {
  if (g.phase === 'end') return [];
  const l = (g.leaders as Record<string, Leader | undefined>)[piece];
  if (l) return leaderOptions(g, l);
  const c = force(g, piece);
  return c && c.side === 'us' ? companyOptions(g, c) : [];
}

export const pieces = (g: Game): string[] => [...Object.values(g.leaders).filter((l) => !l.held).map((l) => l.id), ...companies(g).map((c) => c.id)];
