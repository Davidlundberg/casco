/** The first half of a season's end: people and companies move, then secret work. Preview runs this on a copy. */
import type { Force, Game, Order, PersonId, PlaceId } from '../types';
import { COMPANY, CONGRESS, HELD_SEASONS, NATIONS } from './data';
import { enlisted } from './economy';
import {
  built, coinBeat, companies, refreshHeld, companiesAt, crownAt, fmt, force, heldIds, hid, nameOf, nearest, newCompany, path, plural, rand, storesOurs, word,
} from './lib';
import { MUSTER, SECRET, refusal, risk, route } from './options';

const hasRoom = (c: Force): boolean => c.men < COMPANY.cap;
function join(g: Game, c: Force, men: number): void {
  const add = Math.min(men, COMPANY.cap - c.men);
  c.men += add;
  word(g, c.at, true, `${fmt(add)} men join ${c.name}.`);
}
function form(g: Game, at: PlaceId, men: number): void {
  const c = newCompany(g, at, men);
  word(g, at, true, `${fmt(men)} men form ${c.name}.`);
}

/** men join a town's company, or make a new one, or join the nearest that has room: which of these it would be */
export function placeFor(g: Game, at: PlaceId): Force | 'new' | null {
  const here = companiesAt(g, at);
  if (!here.length && companies(g).length < COMPANY.most) return 'new';
  const where = nearest(at, (p) => companiesAt(g, p).some(hasRoom));
  return here.find(hasRoom) ?? (where ? companiesAt(g, where).find(hasRoom)! : null);
}
export function reinforce(g: Game, at: PlaceId, men: number): void {
  const to = placeFor(g, at);
  if (to === 'new') form(g, at, men);
  else if (to) join(g, to, men);
}

/** men from afar join the company closest to the regulars, or to Boston. With all of them full they form a new one */
function sendForward(g: Game, men: number): void {
  const far = (c: Force): number => Math.min(...g.forces.filter((f) => f.side === 'crown' && f.role !== 'column').map((f) => path(c.at, f.at)?.length ?? 9), path(c.at, 'boston')?.length ?? 9);
  const near = companies(g).sort((a, b) => far(a) - far(b));
  const c = near.find((x) => x.men + men <= COMPANY.cap) ?? near.find(hasRoom), at = near[0]?.at ?? heldIds(g)[0];
  if (c) join(g, c, men);
  else if (at && near.length < COMPANY.most) form(g, at, men);
  else word(g, 'philadelphia', null, 'The Congress has no company to send men to.');
}

function personOrder(g: Game, o: Order): void {
  const h = hid(g), who = g.people[o.piece as PersonId], place = o.place as PlaceId;
  if (who.at !== o.place) {
    g.beats.push({ kind: 'move', piece: who.id, from: who.at, to: o.place, men: 0, text: `${who.name} goes to ${o.place === 'philadelphia' ? 'Philadelphia' : o.place === 'stockbridge' || o.place === 'oneida' ? `the ${NATIONS[o.place].short}` : nameOf(place)}.` });
    who.at = o.place;
  }
  switch (o.act) {
    case 'speak': case 'rouse': case 'steady':
      h.speeches.push({ act: o.act, place });
      if (o.act === 'steady') h.steady[place] = g.turn + 1;
      if (o.act === 'rouse') h.bold.push(`Samuel Adams rouses ${nameOf(place)}`);
      break;
    case 'envoy': {
      const n = g.nations[o.place as 'oneida'];
      h.envoys[n.id] += 1;
      if (h.envoys[n.id] === 1) {
        n.trade = true;
        word(g, n.id, true, `The ${NATIONS[n.id].short} receive ${who.name}. Trade opens and brings coin each season.`);
      } else {
        h.ask.push(n.id);
        word(g, n.id, null, `The ${NATIONS[n.id].short} have a question for you.`);
      }
      break;
    }
    case 'congress':
      if (g.war) sendForward(g, CONGRESS.men * (who.id === 'franklin' ? 2 : 1));
      else {
        const n = CONGRESS.coin * (who.id === 'franklin' ? 2 : 1);
        g.coin += n;
        coinBeat(g, `${who.name} at the Congress raises ${n} coin.`);
      }
      break;
    case 'calm':
      h.calmed += h.calm.weight;
      break;
    case 'letters':
      h.letters = g.turn + 1;
      word(g, 'london', true, `${who.name} sends word of what London plans.`);
      break;
    case 'route':
      g.places[place].route = true;
      coinBeat(g, `${who.name} opens a trade route from ${nameOf(place)}: coin each season.`);
      break;
    case 'raise': reinforce(g, place, COMPANY.raised); break;
    case 'guns':
      for (const c of companiesAt(g, place)) c.guns = true;
      if (!h.flags.includes('cannon')) h.flags.push('cannon');
      word(g, place, true, `${who.name} brings the cannon to ${nameOf(place)}.`);
      break;
    case 'fortify': {
      const p = g.places[place], b = p.built.find((x) => x.kind === 'battery');
      if (b) b.level = Math.min(3, b.level + 1) as 1 | 2 | 3;
      else p.built.push({ kind: 'battery', level: 1, fresh: false });
      word(g, place, true, `${who.name} builds the gun battery at ${p.name} up to level ${built(g, place, 'battery')}.`);
      break;
    }
    case 'command': word(g, place, true, `${who.name} takes command at ${nameOf(place)}.`); break;
    case 'warn':
      h.warned.push(place);
      word(g, place, true, `${who.name} rides to warn ${nameOf(place)}: twice as many townsmen will turn out.`);
      break;
    default: break;
  }
}

function secretOrder(g: Game, o: Order, noLuck: boolean): void {
  const h = hid(g), who = g.people[o.piece as PersonId], place = o.place as PlaceId, p = g.places[place];
  if (who.at !== place) {
    g.beats.push({ kind: 'move', piece: who.id, from: who.at, to: place, men: 0, text: `${who.name} goes to ${p.name}.` });
    who.at = place;
  }
  const tell = (ok: boolean, text: string): void => { g.beats.push({ kind: 'secret', place, ok, text }); };
  const caught = risk(g, who.id, o.act, place);
  // a look ahead counts on what is more likely than not
  if (noLuck ? caught > 0.5 : rand(g) < caught) {
    who.heldUntil = g.turn + HELD_SEASONS + 1;
    tell(false, `${who.name} is caught at ${p.name}.`);
    g.beats.push({ kind: 'person', id: who.id, good: false, text: `The Crown holds ${who.name} for ${plural(HELD_SEASONS, 'season')}.` });
    return;
  }
  switch (o.act) {
    case 'sway':
      h.speeches.push({ act: 'sway', place });
      tell(true, `${who.name} works quietly in ${p.name}.`);
      break;
    case 'watch':
      h.warned.push(...h.marches.map((m) => m.path[m.path.length - 1]), ...(h.fleet && h.fleet.lands <= g.turn ? [h.fleet.to] : []));
      h.watched = true;
      tell(true, `${who.name} watches the garrison: the towns know where the regulars are going.`);
      break;
    case 'spike':
      h.weaker.push({ share: 0.2, from: g.turn + 1, until: g.turn + 1 });
      tell(true, `The cannon in ${p.name} are ruined: the regulars will be weaker next season.`);
      break;
    case 'burn':
      h.seaSafe = g.turn + 4;
      h.bold.push(`A customs ship burns at ${p.name}`);
      tell(true, `The customs ship burns at ${p.name}. Your sea trade is safe for four seasons.`);
      break;
    case 'hide':
      h.hid.push(place);
      tell(true, `The powder at ${p.name} is hidden.`);
      break;
    case 'steal': {
      const to = nearest(place, (q) => g.places[q].held && !g.places[q].store) ?? nearest(place, (q) => g.places[q].held);
      if (p.store !== 'crown' || !to) return tell(false, `There is nothing to carry off from ${p.name}.`);
      p.store = null;
      g.places[to].store = 'us';
      h.bold.push(`The powder at ${p.name} is carried off`);
      tell(true, `The powder at ${p.name} is carried off to ${nameOf(to)}.`);
      break;
    }
    default: break;
  }
}

function companyOrder(g: Game, o: Order): void {
  const h = hid(g), c = force(g, o.piece)!, place = o.place as PlaceId, p = g.places[place];
  if (o.act === 'march') {
    const way = route(g, c, place)!, from = c.at, enemy = crownAt(g, place);
    h.marched[c.id] = from;
    for (const step of way) {
      g.beats.push({ kind: 'move', piece: c.id, from: c.at, to: step, men: c.men, text: `${c.name} march to ${nameOf(step)}.` });
      c.at = step;
    }
    if (enemy && enemy.id !== 'fort') h.attacked = true;
  } else if (o.act === 'dig') {
    p.works = Math.min(COMPANY.works, p.works + 1);
    word(g, place, true, `${c.name} dig earthworks at ${p.name}.`);
  } else if (o.act === 'enlist') {
    const men = enlisted(c);
    c.men += men;
    word(g, place, true, `${fmt(men)} men enlist with ${c.name} for ${plural(h.paid[c.id] ?? 0, 'coin', 'coin')}.`);
  } else if (o.act === 'seize') {
    p.store = 'us';
    h.bold.push(`${c.name} seize the powder at ${p.name}`);
    word(g, place, true, `${c.name} seize the powder and arms at ${p.name}.`);
  }
}

/** `noLuck`: a look ahead, where nobody is caught unless it is more likely than not */
export function moves(g: Game, noLuck = false): void {
  const h = hid(g);
  Object.assign(h, { marched: {}, warned: [], watched: false, raided: [], hid: [], bold: [], attacked: false, speeches: [], calmed: 0, queue: [], fight: null });
  const orders = g.orders;
  h.last = {};
  for (const o of orders) if (o.piece !== MUSTER) h.last[o.piece] = { act: o.act, place: o.place };
  // companies first, so a person can join one where it has gone
  const turnOf = (o: Order): number => (SECRET.includes(o.act) && o.piece in g.people ? 3 : o.piece === MUSTER ? 1 : o.piece in g.people ? 2 : 0);
  const sorted = [...orders].sort((a, b) => turnOf(a) - turnOf(b));
  let counted = false;
  for (let i = 0; i < sorted.length; i++) {
    const o = sorted[i], rank = turnOf(o);
    if (rank === 3 && !counted) { h.stores = storesOurs(g); counted = true; }
    g.orders = sorted.slice(i);
    refreshHeld(g);
    const no = refusal(g, o.piece, o.act, o.place);
    if (no) {
      word(g, null, false, `Not done: ${o.title}. ${no}`);
      g.coin += h.paid[o.piece] ?? 0;
    }
    else if (rank === 3) secretOrder(g, o, noLuck);
    else if (rank === 2) personOrder(g, o);
    else if (rank === 1) form(g, o.place as PlaceId, COMPANY.raised);
    else companyOrder(g, o);
  }
  if (!counted) h.stores = storesOurs(g);
  g.orders = [];
  h.paid = {};
}
