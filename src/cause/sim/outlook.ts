/** What the season would bring as things and orders stand: played to its end on a copy. The aim, the news of the Crown and the hint all read it. */
import type { Battle, Game, PlaceId } from '../types';
import { LAST_TURN } from './data';
import { forecastFor, settle } from './fight';
import { force, heldIds, hid, type Fight, type Pressed } from './lib';
import { carry } from './options';
import { close, copyOf, nextFight, read, setMoving } from './season';

export interface Outlook {
  held: PlaceId[]; losing: PlaceId[]; winning: PlaceId[];
  support: Record<PlaceId, number>;
  pressed: Partial<Record<PlaceId, Pressed>>;
}
/** a fight counts as won when it is won at least so often */
const LIKELY = 0.6;

/** the likely end of a fight, with middling losses */
function assume(g: Game, f: Fight): void {
  const p = forecastFor(g, f), men = force(g, f.theirs)!.men;
  const mid = (r: [number, number]): number => Math.round((r[0] + r[1]) / 2);
  const none = { ours: 0, theirs: 0, oursAtFirst: 0, theirsAtFirst: 0 };
  g.battle = {
    title: '', over: { won: p.chance >= LIKELY, text: '' },
    wings: [{ ours: p.ours - mid(p.ourLoss), oursAtFirst: p.ours, theirs: men - mid(p.theirLoss), theirsAtFirst: men }, none, none],
  } as unknown as Battle;
  hid(g).fight = f;
  settle(g);
}

export function outlook(g: Game): Outlook {
  const now = heldIds(g);
  const c = copyOf(g);
  if (c.phase === 'news' && c.turn < LAST_TURN) read(c);
  if (c.phase !== 'orders') carry(c);
  setMoving(c, true);
  for (let f = nextFight(c); f; f = nextFight(c)) assume(c, f);
  close(c);
  const held = heldIds(c);
  return {
    held, losing: now.filter((p) => !held.includes(p)), winning: held.filter((p) => !now.includes(p)),
    support: Object.fromEntries(Object.values(c.places).map((p) => [p.id, p.support])) as Record<PlaceId, number>,
    pressed: hid(c).pressedBy,
  };
}

