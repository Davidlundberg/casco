/** What the bars and the map say: the game turned into map data and short lines. */
import type { Act, Force, Game, Option, PersonId, PlaceId, SiteId } from '../types';
import type { MapData, MapPiece, MapSpot } from './parts';

const ABROAD = {
  stockbridge: 'Stockbridge', oneida: 'Oneida', london: 'London', philadelphia: 'Philadelphia',
} as const;

const num = (n: number) => Math.round(n).toLocaleString('en-US');
export const isPerson = (g: Game, piece: string): piece is PersonId => Object.prototype.hasOwnProperty.call(g.people, piece);
export const siteName = (g: Game, id: SiteId): string => (id in g.places ? g.places[id as PlaceId].name : ABROAD[id as keyof typeof ABROAD]);
export const isHeld = (g: Game, id: PersonId) => (g.people[id].heldUntil ?? 0) > g.turn;
const companies = (g: Game): Force[] => g.forces.filter((f) => f.side === 'us');
/** who has a plate at the foot: the table, then the companies */
export const roster = (g: Game): string[] => [
  ...Object.values(g.people).filter((p) => p.seated && !p.fallen).map((p) => p.id),
  ...companies(g).map((c) => c.id),
];
export const offered = (g: Game) => Object.values(g.people).filter((p) => p.known && !p.seated && !p.fallen);
export const surname = (name: string) => name.replace(/^Samuel /, 'S. ').replace(/^John Adams/, 'J. Adams').replace(/^(Benjamin|Paul|John|Joseph|Henry|George) /, '');

/** the towns a company walks through, as the rules would take it: never through the Crown's men */
function way(g: Game, from: PlaceId, to: PlaceId): PlaceId[] {
  const back = new Map<PlaceId, PlaceId>();
  const queue = [from];
  const shut = (p: PlaceId) => g.forces.some((f) => f.side === 'crown' && f.at === p && f.role !== 'column');
  for (const at of queue) {
    for (const next of g.places[at].roads) {
      if (next === from || back.has(next) || (next !== to && shut(next))) continue;
      back.set(next, at);
      queue.push(next);
    }
  }
  if (!back.has(to)) return [from, to];
  const out = [to];
  while (out[0] !== from) out.unshift(back.get(out[0]!)!);
  return out;
}

function londonLine(g: Game): string {
  return g.war ? 'war' : `patience ${g.patience}${g.half ? '½' : ''} of 4`;
}

function spots(g: Game): MapSpot[] {
  const plain = { support: 0, held: false, store: null, works: 0, route: false, line: null, shut: false, taken: false, hat: null };
  const towns: MapSpot[] = Object.values(g.places).map((p) => {
    const taken = p.support >= 2 && g.forces.some((f) => f.side === 'crown' && f.at === p.id && f.role !== 'column');
    const press = g.phase === 'orders' ? g.intents.find((i) => i.kind === 'pressure' && i.path[0] === p.id) : undefined;
    return {
      id: p.id, name: p.name, kind: p.fort ? 'fort' : 'town', support: p.support, held: p.held, store: p.store, works: p.works, route: p.route,
      line: taken ? 'regulars hold it' : null, shut: p.id === 'boston' && g.shut, taken,
      hat: press ? { id: press.id, takes: press.takes ?? 1 } : null,
    };
  });
  const nations: MapSpot[] = Object.values(g.nations).map((n) => ({ ...plain, id: n.id, name: n.name, kind: 'nation', line: n.people, route: n.trade }));
  return [...towns, ...nations,
    { ...plain, id: 'london', name: 'London', kind: 'london', line: londonLine(g) },
    { ...plain, id: 'philadelphia', name: 'Philadelphia', kind: 'philadelphia' }];
}

export interface Hand { piece: string | null; can: SiteId[] | null; lit: SiteId[] }

export function mapData(g: Game, hand: Hand): MapData {
  const ordered = (id: string) => g.orders.some((o) => o.piece === id);
  const pieces: MapPiece[] = g.forces.filter((f) => f.men > 0).map((f) => ({
    id: f.id, kind: f.side === 'us' ? 'company' : f.role === 'garrison' ? 'garrison' : 'crown', at: f.at, name: f.name, men: f.men,
    tick: ordered(f.id), picked: hand.piece === f.id, guns: f.guns,
  }));
  for (const p of Object.values(g.people)) {
    if (!p.seated || p.fallen || isHeld(g, p.id)) continue;
    pieces.push({ id: p.id, kind: 'person', at: p.at, name: p.name, men: 0, tick: ordered(p.id), picked: hand.piece === p.id, guns: false });
  }
  const lines: MapData['lines'] = [];
  for (const o of g.orders) {
    const company = g.forces.find((f) => f.id === o.piece);
    const from = company?.at ?? (isPerson(g, o.piece) ? g.people[o.piece].at : null);
    if (!from || from === o.place) continue;
    lines.push({ piece: o.piece, from, to: o.place, path: company ? way(g, company.at, o.place as PlaceId) : [from, o.place] });
  }
  return {
    spots: spots(g),
    roads: Object.values(g.places).flatMap((p) => p.roads.filter((q) => p.id < q).map((q): [PlaceId, PlaceId] => [p.id, q])),
    pieces,
    fleet: g.fleet && g.phase !== 'end' ? { to: g.fleet.to, men: g.fleet.men, when: g.fleet.turns <= 1 ? 'lands next season' : `in ${g.fleet.turns} seasons` } : null,
    arrows: g.phase === 'orders' || g.phase === 'card' || g.phase === 'pick' ? g.intents.filter((i) => i.kind === 'march').map((i) => ({
      id: i.id, kind: i.kind, path: i.path, bySea: i.bySea,
      label: `${i.text.startsWith('About') ? 'About ' : ''}${num(i.men)}\nto ${siteName(g, i.path[i.path.length - 1]!)}`,
    })) : [],
    lines,
    can: hand.can,
    lit: hand.lit,
    season: g.season,
  };
}

const andList = (names: string[]) => (names.length < 3 ? names.join(' and ') : `${names.length} towns`);

/** the line of the key: who has no orders */
export const idleLine = (idle: string[]) => (idle.length ? `${idle.length} ${idle.length === 1 ? 'has' : 'have'} no orders` : 'Everyone has orders');
/** why ending now wants a second tap; empty when it does not */
export function endRisk(g: Game, idle: string[]): string {
  const lost = (g.goal.losing ?? []).map((id) => g.places[id].name);
  if (lost.length) return `${andList(lost)} would be lost.`;
  return idle.length ? `${idleLine(idle)}.` : '';
}
/** the next useful thing, above the key; a beginner is told how to move */
export function tipOf(g: Game): NonNullable<Game['goal']['hint']> | null {
  if (g.turn === 0 && !g.orders.length) return { text: 'Tap a person, then a town that glows.', places: [], piece: null };
  return g.goal.hint;
}

/** where a piece is and, for a company, what it has */
export function pieceLine(g: Game, piece: string): string {
  if (isPerson(g, piece)) {
    const at = g.people[piece].at;
    return `${at === 'london' || at === 'philadelphia' ? 'In' : 'At'} ${siteName(g, at)}. ${g.people[piece].gift}`;
  }
  const f = g.forces.find((x) => x.id === piece)!;
  const has = [f.drill ? `drill level ${f.drill}` : '', f.armed ? 'armed' : '', f.guns ? 'cannon' : ''].filter(Boolean);
  return `At ${siteName(g, f.at)}. ${num(f.men)} men${has.length ? `, ${has.join(', ')}` : ''}.`;
}

/** what the chosen act does, said of no town in particular when there are several to choose from */
export function actLine(g: Game, act: Act, options: Option[]): string {
  if (act.blocked) return act.blocked;
  if (act.act === 'calm' && g.patience === 4) return 'London is already as patient as it can be. This only helps if something bold is done this season.';
  if (act.places.length === 1) return options.find((o) => o.act === act.act && o.place === act.places[0])!.does;
  if (act.act === 'march') return 'Tap a glowing town. It is yours while your men stand there. Regulars there mean a fight.';
  // told of the town that has the most to win: in a town nearly won, two steps read as one
  const at = [...act.places].sort((a, b) => (g.places[a as PlaceId]?.support ?? 0) - (g.places[b as PlaceId]?.support ?? 0))[0]!;
  const plain = (options.find((o) => o.act === act.act && o.place === at)?.does ?? act.does).split(siteName(g, at)).join('the town');
  return `Tap a glowing place. ${plain.charAt(0).toUpperCase()}${plain.slice(1)}`;
}
