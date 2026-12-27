/** Our orders carried out. The forecast and the turn both start from here, so they agree. */
import type { Beat, Game, LeaderId, PlaceId } from '../types';
import { MAX_MEN, MAX_TRAINING, MAX_WORKS } from './data';
import { distance, fmt, force, hid, nameOf, sync } from './lib';
import { musterSize } from './options';

export const copy = (g: Game): Game => structuredClone(g);

export function march(g: Game, id: string, to: PlaceId): void {
  const c = force(g, id)!;
  const far = distance(c.at, to) > 1;
  if (to !== c.at) {
    c.tired = far || c.tired;
    c.at = to;
  }
}

/** moves, musters, drill, works and carried powder; speeches and committees wait for the month's end */
export function carryOut(g: Game, beats: Beat[]): void {
  const moved = new Set<string>();
  for (const o of g.orders) {
    const [verb, piece, arg] = o.key.split(':') as [string, string, string];
    const leader = (g.leaders as Record<string, Game['leaders'][LeaderId] | undefined>)[piece];
    if (leader) {
      if (verb === 'move' && !leader.held) {
        beats.push({ kind: 'move', piece, from: leader.at, to: arg as PlaceId, text: `${leader.name} goes to ${nameOf(arg as PlaceId)}.` });
        leader.at = arg as PlaceId;
      }
      continue;
    }
    const c = force(g, piece);
    if (!c) continue;
    if (verb === 'move' || verb === 'carry') {
      const to = arg as PlaceId;
      beats.push({ kind: 'move', piece, from: c.at, to, men: c.men, text: `${c.name} marches to ${nameOf(to)}.` });
      moved.add(piece);
      if (verb === 'carry') {
        const s = hid(g).stores;
        const k = s.concord === c.at ? 'concord' : s.salem === c.at ? 'salem' : null;
        if (k) {
          s[k] = to;
          beats.push({ kind: 'store', place: to, text: `The powder is carried to ${nameOf(to)}.` });
        }
      }
      march(g, piece, to);
    } else if (arg === 'muster') {
      const n = Math.max(0, Math.min(musterSize(g, c.at), MAX_MEN - c.men));
      c.men += n;
      beats.push({ kind: 'word', place: c.at, text: `${fmt(n)} ${n === 1 ? 'man joins' : 'men join'} ${c.name} at ${nameOf(c.at)}.` });
    } else if (arg === 'drill') {
      c.training = Math.min(MAX_TRAINING, c.training + 1);
      beats.push({ kind: 'word', place: c.at, text: `${c.name} drills at ${nameOf(c.at)}.` });
    } else if (arg === 'dig') {
      g.places[c.at].works = Math.min(MAX_WORKS, g.places[c.at].works + 1);
      beats.push({ kind: 'word', place: c.at, text: `${c.name} digs in at ${nameOf(c.at)}.` });
    }
  }
  for (const f of g.forces) if (f.side === 'us' && !moved.has(f.id)) f.tired = false;
  sync(g);
}
