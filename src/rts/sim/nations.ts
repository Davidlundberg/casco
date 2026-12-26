/**
 * The native nations: peoples with their own interests. Standing, mood, what they want just now, gifts, guides, warnings
 * and allies. Taking from the country round their towns costs standing. Nothing here makes them a target: their towns
 * cannot be attacked and no harm to them is ever rewarded. Saved state is g.x.nations.
 */
import { MAP } from '../types';
import type { Aim, Goal, Nation, NationId, P, PlaceAct, PlaceId, Stores, Target } from '../types';
import { COMPANY, NATION, POP } from './balance';
import { newCompany } from './companies';
import { reveal } from './fog';
import { halt, openTile } from './path';
import { afford, dist, mid, note, pay, pop, townCompanies, type G } from './state';
import { holdsToKing } from './trade';

/** what each may be wanting. Plain game text: nothing here is said of any nation's history (see words.ts) */
export const WANTS: Record<NationId, { cost: Partial<Stores>; says: string }[]> = {
  massachusett: [
    { cost: { timber: 60 }, says: 'They would welcome timber.' },
    { cost: { coin: 30 }, says: 'They would welcome coin.' },
    { cost: { food: 60 }, says: 'They would welcome food.' },
  ],
  nipmuc: [
    { cost: { food: 70 }, says: 'They ask for food.' },
    { cost: { coin: 40 }, says: 'They ask for coin.' },
    { cost: { timber: 50 }, says: 'They ask for sawn timber.' },
  ],
  mohican: [
    { cost: { coin: 50 }, says: 'Coin, while they press their land claims.' },
    { cost: { food: 80 }, says: 'A gift of food would be welcome.' },
    { cost: { timber: 70 }, says: 'A gift of timber would be welcome.' },
  ],
  mohawk: [
    { cost: { coin: 60 }, says: 'They would accept a gift of coin.' },
    { cost: { food: 90 }, says: 'They would accept a gift of food.' },
    { cost: { timber: 80 }, says: 'They would accept a gift of timber.' },
  ],
  oneida: [
    { cost: { food: 80 }, says: 'Food would be a welcome gift.' },
    { cost: { coin: 50 }, says: 'Coin would be a welcome gift.' },
    { cost: { timber: 70 }, says: 'Timber would be a welcome gift.' },
  ],
};
/** why they take our side, as HISTORY.md has it */
export const ONEIDA_WHY = 'Their missionary Kirkland has ties to Boston, and they resent a boundary Sir William Johnson pushed into their land.';
/** where their guides take you: the country beyond each town */
const SHOWS: Record<NationId, P> = { massachusett: { x: 100, y: 126 }, nipmuc: { x: 70, y: 62 }, mohican: { x: 40, y: 112 }, mohawk: { x: 22, y: 32 }, oneida: { x: 9, y: 100 } };

interface Own { want: number; gave: number; guided: boolean; warned: boolean; lost: number }
export interface NationsState {
  of?: Record<string, Own>;
  /** how far down the list of things used up we have looked, and buildings already counted */
  gone?: number;
  built?: number[];
  company?: { id: number; nation: NationId } | null;
  /** the Oneida have taken our side */
  joined?: boolean;
  [key: string]: unknown;
}
export const newNationsState = (): NationsState => ({});

function ready(g: G): Required<NationsState> {
  const s = g.x.nations as Required<NationsState>;
  if (s.of) {
    // a save from before a nation was added
    for (const n of g.nations) if (!s.of[n.id]) { n.standing = NATION.start[n.id]; s.of[n.id] = { want: 0, gave: -1e9, guided: false, warned: false, lost: 0 }; }
    return s;
  }
  s.of = {}; s.gone = g.x.gone.length; s.built = g.buildings.map((b) => b.id); s.company = null; s.joined ??= false;
  for (const n of g.nations) {
    n.standing = NATION.start[n.id];
    s.of[n.id] = { want: 0, gave: -1e9, guided: false, warned: false, lost: 0 };
    describe(g, n, s);
  }
  return s;
}

export const moodOf = (standing: number) =>
  standing >= 40 ? 'friends' : standing >= 10 ? 'friendly' : standing > -20 ? 'wary' : standing > -50 ? 'angry' : 'at war';

function describe(g: G, n: Nation, s: Required<NationsState>): void {
  n.mood = moodOf(n.standing);
  if (n.id === 'mohawk' && holdsToKing(g)) { n.wants = 'To guard their lands they hold to the King.'; return; }
  if (n.id === 'oneida' && n.allied && holdsToKing(g)) { n.wants = ONEIDA_WHY; return; }
  n.wants = WANTS[n.id][s.of[n.id].want % WANTS[n.id].length].says;
}

const townOf = (g: G, id: NationId) => g.places.find((p) => p.id === id)!;

/** anything cut, hunted, picked or built by their town since we last looked */
function land(g: G, s: Required<NationsState>): void {
  const lose = (n: Nation, by: number, floor: number) => {
    const before = n.standing;
    n.standing = Math.max(Math.min(before, floor), before - by);
    const own = s.of[n.id];
    own.lost += before - n.standing;
    if (before !== n.standing && (!own.warned || own.lost >= 10)) {
      own.warned = true; own.lost = 0;
      note(g, `The ${n.name} say you are taking from their land.`, 'bad', townOf(g, n.id));
    }
  };
  for (; s.gone < g.x.gone.length; s.gone++) {
    const tile = g.x.gone[s.gone] - 1;
    const at = { x: (tile % MAP) + 0.5, y: Math.floor(tile / MAP) + 0.5 };
    for (const n of g.nations) if (dist(at, townOf(g, n.id)) <= NATION.land) lose(n, NATION.takeLoss, NATION.landFloor);
  }
  for (const b of g.buildings) {
    if (s.built.includes(b.id)) continue;
    s.built.push(b.id);
    for (const n of g.nations) if (dist(mid(b), townOf(g, n.id)) <= NATION.land + 2) lose(n, NATION.buildLoss, -100);
  }
}

/** 1777: the Oneida take our side by their own choice; the war rules may call this, and it happens once */
export function oneidaJoin(g: G): void {
  const s = ready(g);
  if (s.joined) return;
  const n = g.nations.find((q) => q.id === 'oneida');
  if (!n) return;
  s.joined = true;
  n.allied = true;
  n.standing = Math.max(n.standing, NATION.ally);
  const town = townOf(g, 'oneida');
  town.known = true;
  note(g, `The Oneida choose your side. ${ONEIDA_WHY}`, 'good', town);
  describe(g, n, s);
}

/** every fixed step of dt seconds */
export function stepNations(g: G, _dt: number): void {
  if (g.x.tick % 10) return;
  const s = ready(g);
  land(g, s);
  if (holdsToKing(g)) oneidaJoin(g);
  for (const n of g.nations) {
    const own = s.of[n.id];
    // old grievances fade slowly
    if (n.standing < 0 && g.x.tick % 600 === 0) n.standing = Math.min(0, n.standing + 2);
    if (n.allied && (n.standing < 20 || (n.id === 'mohawk' && holdsToKing(g)))) {
      n.allied = false;
      note(g, `The ${n.name} are no longer your allies.`, 'bad', townOf(g, n.id));
      if (s.company?.nation === n.id) {
        const i = g.companies.findIndex((c) => c.id === s.company!.id);
        if (i >= 0) g.companies.splice(i, 1);
        s.company = null;
      }
    }
    if (n.standing >= NATION.friend && !own.guided) {
      own.guided = true;
      reveal(g, SHOWS[n.id], 17);
      note(g, `A ${n.name} guide shows you the country.`, 'good', SHOWS[n.id]);
    }
    describe(g, n, s);
  }
  // friends send word of trouble early
  const friend = g.nations.find((n) => n.standing >= NATION.friend);
  const a = g.attack;
  if (friend && a && !a.warned && a.at > a.warn && a.warn < 110) {
    a.warn = 110;
    if (a.at <= a.warn) note(g, `The ${friend.name} send word of an attack.`, 'good', a.from);
  }
}

const theirs = (g: G, s: Required<NationsState>) => (s.company ? g.companies.find((c) => c.id === s.company!.id) ?? null : null);
const can = (ok: boolean, why: string) => ({ ok, why: ok ? '' : why });
const paid = (g: G, cost: Partial<Stores>) => can(afford(g, cost), 'Not enough in store.');
const isNation = (g: G, id: PlaceId) => g.nations.find((n) => n.id === (id as NationId));

export function nationsActs(g: G, id: PlaceId): PlaceAct[] {
  const n = isNation(g, id);
  if (!n || !townOf(g, n.id).known || (n.id === 'mohawk' && holdsToKing(g))) return [];
  const s = ready(g), own = s.of[n.id];
  const want = WANTS[n.id][own.want % WANTS[n.id].length];
  const out: PlaceAct[] = [{ id: 'gift', label: 'Send a gift', says: `${want.says} A gift raises your standing.`, cost: { ...want.cost }, can: paid(g, want.cost) }];
  if (n.standing <= -20) out.push({ id: 'peace', label: 'Make peace', says: 'Presents and an apology. The road opens again.', cost: { ...NATION.peace }, can: paid(g, NATION.peace) });
  if (!n.allied && n.standing >= NATION.ally) out.push({ id: 'ally', label: 'Ask for alliance', says: 'As allies they warn you and will send men when asked.', cost: { ...NATION.allyCost }, can: paid(g, NATION.allyCost) });
  if (n.allied && g.age >= 2) {
    let c = paid(g, NATION.menCost);
    if (theirs(g, s)) c = can(false, 'Allied men are already with you.');
    else if (townCompanies(g).filter((c) => c.kind !== 'gun').length >= COMPANY.max) c = can(false, 'Four companies is all the town can feed.');
    else if (pop(g).now + POP.company > pop(g).max) c = can(false, 'Build a house first.');
    out.push({ id: 'ally', label: 'Ask for their men', says: 'A company of their own comes to Boston.', cost: { ...NATION.menCost }, can: c });
  }
  return out;
}

/** null = not an act of this module */
export function nationsDo(g: G, id: PlaceId, act: PlaceAct['id'], _who?: number): string | null {
  if (act !== 'gift' && act !== 'peace' && act !== 'ally') return null;
  const a = nationsActs(g, id).find((q) => q.id === act);
  if (!a || !a.can.ok) return null;
  const n = isNation(g, id)!, s = ready(g), own = s.of[n.id];
  pay(g, a.cost);
  let said = '';
  if (act === 'gift') {
    const worth = (g.time - own.gave >= NATION.giftWait ? NATION.gift : NATION.early) * (g.tech.includes('envoys') ? 2 : 1);
    n.standing = Math.min(100, n.standing + worth);
    own.gave = g.time; own.want++;
    said = 'The gift is taken.';
  } else if (act === 'peace') {
    n.standing = 0;
    said = 'Peace is made.';
  } else if (!n.allied) {
    n.allied = true;
    said = `The ${n.name} are your allies.`;
    note(g, said, 'good', townOf(g, n.id));
  } else {
    const t = townOf(g, n.id);
    const c = newCompany(g, 'town', 'allies', openTile(g, Math.floor(t.x), Math.floor(t.y)));
    c.name = `${n.name} company`;
    c.post = openTile(g, 108, 99); c.goal = { ...c.post }; c.doing = 'march';
    halt(c);
    g.companies.push(c);
    s.company = { id: c.id, nation: n.id };
    said = 'Their men set out to join you.';
  }
  describe(g, n, s);
  return said;
}

export function nationsOrder(_g: G, _who: { kind: string; id: number }, _to: Target): string | null { return null; }
export function nationsGoal(_g: G): Goal | null { return null; }
export function nationsAims(g: G): Aim[] {
  if (g.age < 3 || g.nations.some((n) => n.standing >= NATION.friend)) return [];
  const n = g.nations.find((q) => townOf(g, q.id).known && !(q.id === 'mohawk' && holdsToKing(g)));
  return n ? [{ id: `friend-${n.id}`, text: `Win the friendship of the ${n.name}`, place: n.id, done: false }] : [];
}
