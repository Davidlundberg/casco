/** What each piece can be told to do, and why not. Only enlisting men costs coin. */
import type { Act, Force, Game, NationId, Option, Order, Person, PersonId, Place, PlaceId, SiteId } from '../types';
import { COMPANY, CONGRESS, LAST_TURN, NATION_IDS, NATIONS, PATIENCE, PLACE_IDS, PORT_IDS, ROADS_A_SEASON, ROUTE_COIN, SHUT_AT, SPOKEN, swayed, TOWN_IDS, TURN } from './data';
import { enlistPrice, enlisted, settleOrders } from './economy';
import { atWork, built, companies, companiesAt, count, crownAt, fmt, force, garrison, hid, isHeld, nameOf, path, plural, steps, storesOurs, willBe } from './lib';
import { patienceAfter, shutWords } from './london';
import { unseat } from './seats';

/** the pseudo piece that raises a new company from a town's Army tab */
export const MUSTER = 'muster';
/** `undo` with this name takes back the last change of the table */
const TABLE = 'table';

const TITLES: Record<string, (p: string) => string> = {
  speak: (p) => `Speak in ${p}`, rouse: (p) => `Rouse ${p}`, steady: (p) => `Make ${p} firm`, envoy: (p) => `Send an envoy to ${p}`,
  congress: () => 'Go to the Congress', calm: () => 'Calm London', letters: () => 'Send letters home', sway: (p) => `Talk quietly in ${p}`,
  watch: () => 'Watch the garrison', spike: (p) => `Ruin the cannon in ${p}`, burn: (p) => `Burn the customs ship at ${p}`, hide: (p) => `Hide the powder at ${p}`,
  steal: (p) => `Steal the powder at ${p}`, warn: (p) => `Warn ${p}`, route: (p) => `Open trade from ${p}`, raise: (p) => `Raise men at ${p}`,
  guns: (p) => `Bring the cannon to ${p}`, fortify: (p) => `Build guns at ${p}`, command: (p) => `Command at ${p}`,
  march: (p) => `March to ${p}`, stay: (p) => `Stay at ${p}`, enlist: (p) => `Enlist men at ${p}`, dig: (p) => `Dig in at ${p}`, seize: (p) => `Seize the powder store at ${p}`,
};
const VERBS: Record<string, string> = {
  speak: 'Speak', rouse: 'Rouse', steady: 'Make firm', envoy: 'Envoy', congress: 'Congress', calm: 'Calm London', letters: 'Letters', sway: 'Talk quietly',
  watch: 'Watch', spike: 'Ruin cannon', burn: 'Burn a ship', hide: 'Hide powder', steal: 'Steal powder', warn: 'Warn', route: 'Trade route',
  raise: 'Raise men', guns: 'Cannon', fortify: 'Build guns', command: 'Command', march: 'March', stay: 'Stay', enlist: 'Enlist men', dig: 'Dig in', seize: 'Seize',
};
/** each costs a step of London’s patience, and is never done again without you */
const BOLD = ['rouse', 'burn', 'steal', 'seize'];
export const SECRET = ['sway', 'watch', 'spike', 'burn', 'hide', 'steal'];
const RISK: Record<string, number> = { sway: 0, watch: 0, spike: 1 / 2, burn: 2 / 3, hide: 0, steal: 1 / 2 };
const OWN: Partial<Record<PersonId, string[]>> = {
  franklin: ['calm', 'letters'], adams: ['rouse'], jadams: ['steady'], revere: ['warn'], hancock: ['route'],
  warren: ['raise'], knox: ['guns', 'fortify'], washington: ['command'],
};
const COMPANY_ACTS = ['march', 'stay', 'enlist', 'dig', 'seize'];

export const titleOf = (act: string, place: SiteId): string =>
  TITLES[act](place === 'stockbridge' || place === 'oneida' ? `the ${NATIONS[place].short}` : place === 'london' || place === 'philadelphia' ? place : nameOf(place));

const isPerson = (g: Game, piece: string): piece is PersonId => Object.prototype.hasOwnProperty.call(g.people, piece);

export function actsOf(g: Game, piece: string): string[] {
  if (piece === MUSTER) return ['raise'];
  if (isPerson(g, piece)) {
    const congress = ['franklin', 'adams', 'jadams', 'hancock'].includes(piece) ? ['congress'] : [];
    // calming a London that is wholly patient is not the first thing to offer
    const own = piece === 'franklin' && g.patience === PATIENCE && !g.war ? ['letters', 'calm'] : OWN[piece] ?? [];
    // John Adams makes a town firm, which is all that a speech does and more
    return [...own, ...(piece === 'jadams' ? [] : ['speak']), ...congress, 'envoy', ...SECRET];
  }
  return force(g, piece)?.side === 'us' ? COMPANY_ACTS : [];
}

export function candidates(g: Game, piece: string, act: string): SiteId[] {
  if (act === 'envoy') return NATION_IDS;
  if (act === 'congress') return ['philadelphia'];
  if (act === 'calm' || act === 'letters') return ['london'];
  if (act === 'watch' || act === 'spike') return [garrison(g)?.at ?? 'boston'];
  if (act === 'burn' || act === 'route') return PORT_IDS;
  if (act === 'steal') return ['portsmouth', 'ticonderoga'];
  if (act === 'sway') return TOWN_IDS;
  if (piece === MUSTER) return PLACE_IDS;
  const f = force(g, piece);
  if (f) return act === 'march' ? PLACE_IDS.filter((p) => p !== f.at) : [f.at];
  return PLACE_IDS;
}

/** how likely a person is to be caught */
export function risk(g: Game, who: PersonId, act: string, place: PlaceId): number {
  return (RISK[act] ?? 0) * (who === 'revere' ? 0.5 : 1) * (built(g, place, 'cellars') >= 2 ? 0.5 : 1);
}
const riskWords = (r: number): string => (r ? `${Math.round(r * 100)}% caught` : 'safe');

/** can this company get there this season? the road may not pass through the Crown's men */
export const route = (g: Game, f: Force, to: PlaceId): PlaceId[] | null => {
  const way = path(f.at, to, (p) => !!crownAt(g, p));
  return way && way.length <= ROADS_A_SEASON ? way : null;
};

/** is there room for a new company here, with those the other orders will make? Warren's men join one raised in the same town */
function room(g: Game, piece: string, place: PlaceId): boolean {
  const others = g.orders.filter((o) => o.piece !== piece && o.act === 'raise' && (o.piece === MUSTER || !willBe(g, o.place as PlaceId).length));
  return companies(g).length + new Set([...others.map((o) => o.place), place]).size <= COMPANY.most;
}
/** still ours once the companies ordered away have left */
const staysOurs = (g: Game, p: PlaceId): boolean => g.places[p].held && (g.places[p].support >= SPOKEN || willBe(g, p).length > 0);
const notOurs = (g: Game, p: PlaceId): string =>
  g.places[p].held ? `${nameOf(p)} is yours only while a company stands there.` : `Hold ${nameOf(p)} first.`;

function companyNo(g: Game, f: Force, act: string, place: PlaceId): string | null {
  const p = g.places[place], others = (what: string): number => g.orders.filter((o) => o.piece !== f.id && o.act === what && o.place === place).length;
  if (act === 'march') {
    if (route(g, f, place)) return null;
    const far = path(f.at, place);
    return far && far.length <= ROADS_A_SEASON ? 'Regulars block that road.' : 'Too far: a company marches two roads a season.';
  }
  if (act === 'dig') {
    if (p.works >= COMPANY.works) return `The earthworks at ${p.name} are as strong as they get.`;
    return p.works + others('dig') >= COMPANY.works ? 'Another company is digging the last of the earthworks there.' : null;
  }
  if (act === 'seize') return p.store !== 'crown' ? `The Crown keeps no powder store at ${p.name}.` : others('seize') + others('steal') ? 'That powder is already being taken.' : null;
  if (act === 'enlist') {
    const price = enlistPrice(g, f), coin = g.coin + (hid(g).paid[f.id] ?? 0);
    if (!p.held) return notOurs(g, place);
    if (f.men >= COMPANY.cap) return `The company is full: ${fmt(COMPANY.cap)} men.`;
    return coin < price ? `Not enough coin: it costs ${price} and you have ${coin}.` : null;
  }
  return null;
}

function personNo(g: Game, who: Person, act: string, place: SiteId): string | null {
  if (isHeld(g, who)) return 'The Crown holds them prisoner for now.';
  const london = who.at === 'london';
  if (act === 'calm' || act === 'letters') {
    if (!london) return 'He has left London.';
    return act === 'calm' && g.war ? 'It is war. London will not be calmed.' : null;
  }
  if (london) return 'He is in London. He cannot until he is home.';
  if (act === 'congress') {
    if (g.turn < TURN.congress) return 'The Congress first meets in autumn 1774.';
    return g.war && companies(g).length >= COMPANY.most && companies(g).every((c) => c.men >= COMPANY.cap) ? 'All your companies are full: the Congress has nowhere to send men.' : null;
  }
  const h = hid(g);
  if (act === 'envoy') {
    const been = h.envoys[place as NationId], going = g.orders.filter((o) => o.piece !== who.id && o.act === 'envoy' && o.place === place).length;
    if (been >= 2) return 'They have heard you and given their answer.';
    if (been + going >= 2) return 'One of your people is already going there.';
    return been + going === 1 && g.turn >= LAST_TURN ? 'It is too late for them to answer you.' : null;
  }
  const id = place as PlaceId, p = g.places[id];
  if (p.fort && ['speak', 'rouse', 'steady', 'sway'].includes(act)) return 'A fort can only be taken, never won over.';
  const there = willBe(g, id);
  // whoever commands goes in with the men who attack, and quiet work goes on under the regulars
  if (crownAt(g, id) && (id !== 'boston' || act === 'raise') && !['steal', 'sway', 'watch', 'spike'].includes(act) && !(act === 'command' && there.length)) return `Regulars hold ${p.name}.`;
  switch (act) {
    case 'speak':
      if (p.support < SPOKEN) return null;
      if (crownAt(g, id)) return `${p.name}’s people are with you, but regulars hold the town.`;
      return p.support >= 3 ? `${p.name} is already fully yours.` : `${p.name} is yours. The last step takes an Adams or a meeting house.`;
    case 'rouse': return p.support < 3 ? null : crownAt(g, id) ? `${p.name}’s people are with you, but regulars hold the town.` : `${p.name} is already fully yours.`;
    case 'sway':
      if (crownAt(g, id)) return p.support < SPOKEN ? null : `${p.name}’s people are with you, but regulars hold the town.`;
      return p.support > 0 ? `${p.name} already leans to you. Speak there instead.` : null;
    case 'watch': case 'spike': return crownAt(g, id) ? null : `No regulars hold ${p.name}.`;
    case 'burn': return g.patience > 3 && !g.war ? 'No customs ship is hunting yet. London is still patient.' : null;
    case 'hide': return p.store === 'us' ? null : `You keep no powder store at ${p.name}.`;
    case 'steal':
      if (p.store !== 'crown') return `The Crown keeps no powder store at ${p.name}.`;
      if (g.orders.some((o) => o.piece !== who.id && ['steal', 'seize'].includes(o.act) && o.place === place)) return 'That powder is already being taken.';
      return Object.values(g.places).some((q) => q.held) ? null : 'Hold a town first, to have somewhere to take it.';
    case 'warn': return h.marches.some((m) => m.path[m.path.length - 1] === id) || (h.fleet?.to === id && h.fleet.lands <= g.turn) ? null : `No regulars are marching on ${p.name}.`;
    case 'route':
      if (p.route) return `A trade route already runs from ${p.name}.`;
      if (id === 'boston' && g.shut) return 'The port of Boston is shut.';
      return staysOurs(g, id) ? null : notOurs(g, id);
    case 'raise':
      if (there.length) return there.every((c) => c.men >= COMPANY.cap) ? 'The company there is full.' : null;
      return room(g, who.id, id) ? null : 'You have four companies. Send him to one of them.';
    case 'guns': {
      if (!g.places.ticonderoga.held && !h.flags.includes('cannon')) return 'Take Ticonderoga first: the cannon are there.';
      if (!there.length) return `He needs a company of yours in ${p.name}.`;
      return there.every((c) => c.guns) ? 'The company there already has cannon.' : null;
    }
    case 'fortify':
      if (!staysOurs(g, id)) return notOurs(g, id);
      if (built(g, id, 'battery') >= 3) return 'The gun battery is as big as it gets.';
      return !built(g, id, 'battery') && p.built.length >= p.plots ? `There is no plot left in ${p.name}.` : null;
    case 'command': return there.length ? null : 'No company of yours is there.';
    default: return null;
  }
}

export function refusal(g: Game, piece: string, act: string, place: SiteId): string | null {
  if (piece === MUSTER) {
    const p = g.places[place as PlaceId];
    if (p.fort) return 'No men can be raised at a fort.';
    if (!staysOurs(g, p.id)) return notOurs(g, p.id);
    // one that marches in this season does not stand in the way of a new one
    if (companiesAt(g, p.id).some((c) => willBe(g, p.id).includes(c) && !hid(g).marched[c.id])) return `A company of yours is already at ${p.name}.`;
    return room(g, piece, p.id) ? null : 'You have four companies, the most there can be.';
  }
  if (isPerson(g, piece)) {
    const who = g.people[piece];
    if (!who.seated || who.fallen) return who.fallen ? `${who.name} is dead.` : `${who.name} is not at your table.`;
    return personNo(g, who, act, place);
  }
  const f = force(g, piece);
  return f ? companyNo(g, f, act, place as PlaceId) : 'That company is gone.';
}

const costsPatience = (g: Game, o: Order): boolean => BOLD.includes(o.act) || (o.act === 'march' && !!crownAt(g, o.place as PlaceId) && g.places[o.place as PlaceId].fort);
/** what one bold act more does to London, after those already ordered */
export function boldWords(g: Game, piece: string): string {
  if (g.war) return '';
  const others = g.orders.filter((o) => o.piece !== piece && costsPatience(g, o)).length;
  const now = patienceAfter(g, -others), then = patienceAfter(g, -others - 1);
  if (then === now) return ' No cost now: London cannot lose more patience yet.';
  return ` London’s patience falls ${steps(now - then)}.${then ? (now > SHUT_AT ? shutWords(g, then) : '') : ' None is left: it is war.'}`;
}

/** steps a town can still take from one more act, after the words others are to speak there */
function comes(g: Game, piece: string, p: Place, n: number, top: number): number {
  const said = g.orders.filter((o) => o.piece !== piece && o.place === p.id).reduce((s, o) => (o.act === 'rouse' ? Math.min(3, s + 2) : o.act === 'steady' ? Math.min(3, s + 1)
    : o.act === 'speak' ? Math.max(s, Math.min(SPOKEN, s + 1)) : o.act === 'sway' ? Math.max(s, Math.min(SPOKEN, s + swayed(s))) : s), p.support);
  return Math.max(0, Math.min(n, top - said));
}
const come = (p: Place, n: number): string => (n ? `${p.name} comes ${steps(n)} to you.` : `${p.name} is won over by the others already. This adds nothing.`);

function does(g: Game, piece: string, act: string, place: SiteId): string {
  const p = g.places[place as PlaceId];
  const bold = (): string => boldWords(g, piece);
  switch (act) {
    case 'speak': return come(p, comes(g, piece, p, 1, SPOKEN));
    case 'sway': return come(p, comes(g, piece, p, swayed(p.support), SPOKEN));
    case 'rouse': return `${come(p, comes(g, piece, p, 2, 3))}${bold()}`;
    case 'steady': return comes(g, piece, p, 1, 3) ? `${p.name} comes a step to you, and the Crown can take none from it this season or next.` : `The Crown can take no step from ${p.name} this season or next.`;
    case 'envoy': return hid(g).envoys[place as NationId] ? 'They put their question to you.' : `Opens trade: ${ROUTE_COIN} coin a season, ${Math.floor(ROUTE_COIN / 2)} in war.`;
    case 'congress': return g.war ? `${CONGRESS.men * (piece === 'franklin' ? 2 : 1)} men join your company nearest the regulars.` : `${CONGRESS.coin * (piece === 'franklin' ? 2 : 1)} coin this season.`;
    case 'calm': {
      const w = hid(g).calm.weight;
      if (g.patience === PATIENCE && !g.orders.some((o) => costsPatience(g, o))) return 'London is as patient as it can be. This helps only if you do something bold this season.';
      return `Wins back ${w >= 4 ? 'a whole step' : w === 2 ? 'half a step' : 'a quarter of a step'} of London’s patience.`;
    }
    case 'letters': return 'If regulars march next season, you know their true numbers, and a third fewer come.';
    case 'watch': return 'You see the true numbers of the marches and every plan in a fight. Twice as many townsmen turn out to meet them.';
    case 'spike': return 'You hammer nails into their cannon so they cannot fire. Next season the regulars fight 20% worse.';
    case 'burn': return `War does not cut your sea trade for four seasons.${bold()}`;
    case 'hide': return 'Regulars who come here find nothing.';
    case 'steal': return `The powder store becomes yours, in the nearest town you hold.${bold()}`;
    case 'warn': return 'Twice as many townsmen turn out to meet the march.';
    case 'route': return `${ROUTE_COIN} coin a season from this port, ${Math.floor(ROUTE_COIN / 2)} in war.`;
    case 'raise': {
      const there = willBe(g, p.id), room = Math.max(0, ...there.map((c) => COMPANY.cap - c.men));
      if (there.length && piece !== MUSTER) return `${Math.min(COMPANY.raised, room)} more men for the company there, free.`;
      return `A new company of ${COMPANY.raised} men, free. You have ${count(companies(g).length)} of four.`;
    }
    case 'enlist': { const c = force(g, piece)!; return `${fmt(enlisted(c))} men join ${c.name} at once, for ${plural(enlistPrice(g, c), 'coin', 'coin')}.`; }
    case 'guns': return 'The company there gets cannon and fights 50% better.';
    case 'fortify': return 'The gun battery here goes up a level, free.';
    case 'command': return 'Companies here fight 25% better, also in an attack.';
    case 'march': {
      if (!crownAt(g, p.id)) return `To ${p.name}. The town is yours while they stand there.`;
      const more = p.fort ? ` The powder store becomes yours.${bold()}` : g.war ? '' : ' This starts the war.';
      return `Attack the regulars at ${p.name}.${more}`;
    }
    case 'stay': return !p.fort && p.support < 2 ? `Gather men. ${p.name} comes a step to you.` : p.held ? 'Gather men and hold the town.' : 'Stay where they are.';
    case 'dig': return `Earthworks: your men lose 15% fewer when attacked here. ${p.works ? 'This is the second and last.' : 'You can dig twice.'}`;
    case 'seize': return `The powder store becomes yours.${bold()}${storesOurs(g) < 3 ? ' All your men fight 10% better.' : ''}`;
    default: return '';
  }
}

function option(g: Game, piece: string, act: string, place: SiteId): Option {
  const blocked = refusal(g, piece, act, place);
  const secret = SECRET.includes(act) && isPerson(g, piece);
  const fight = act === 'march' && !!crownAt(g, place as PlaceId);
  return {
    key: `${piece}:${act}:${place}`, piece, act, place, title: titleOf(act, place), does: does(g, piece, act, place),
    risk: secret ? riskWords(risk(g, piece as PersonId, act, place as PlaceId)) : null,
    fight, price: act === 'enlist' && force(g, piece) ? enlistPrice(g, force(g, piece)!) : 0, warning: fight && !g.war ? (place === 'ticonderoga' ? boldWords(g, piece).trim() : 'This starts the war.') : null, blocked,
  };
}

export const optionsFor = (g: Game, piece: string, act: string): Option[] => candidates(g, piece, act).map((p) => option(g, piece, act, p));
export const options = (g: Game, piece: string): Option[] => actsOf(g, piece).flatMap((a) => optionsFor(g, piece, a));

export function acts(g: Game, piece: string): Act[] {
  return actsOf(g, piece).map((act) => {
    const all = optionsFor(g, piece, act);
    const open = all.filter((o) => !o.blocked);
    let blocked: string | null = null;
    if (!open.length) blocked = act === 'hide' && !storesOurs(g) ? 'You have no powder to hide.' : (all[0]?.blocked ?? 'There is nowhere to do that.');
    return { act, title: VERBS[act], does: (open[0] ?? all[0])?.does ?? '', secret: SECRET.includes(act) && isPerson(g, piece), places: open.map((o) => o.place), blocked };
  });
}

export function pieces(g: Game): string[] {
  return [...Object.values(g.people).filter((p) => atWork(g, p.id)).map((p) => p.id), ...companies(g).map((c) => c.id)];
}

export const notNow = (g: Game): string | null =>
  g.phase === 'orders' ? null : g.phase === 'card' ? 'Read the news first.' : g.phase === 'pick' ? 'Choose your towns first.'
    : g.phase === 'battle' ? 'The fight comes first.' : g.phase === 'news' ? 'The season is over. Go on.' : 'The story is over.';

export function give(g: Game, key: string): string | null {
  const early = notNow(g);
  if (early) return early;
  const [piece, act, place] = key.split(':');
  if (!actsOf(g, piece).includes(act) || !candidates(g, piece, act).includes(place as SiteId)) return 'That cannot be done.';
  const no = refusal(g, piece, act, place as SiteId);
  if (no) return no;
  const order: Order = { key, piece, act, place: place as SiteId, title: titleOf(act, place as SiteId), again: false };
  g.orders = [...g.orders.filter((o) => o.piece !== piece), order];
  tidy(g);
  settleOrders(g);
  return null;
}

/** an order that something else has made impossible goes at once, not when the season ends. The newest order stands */
export function tidy(g: Game): void {
  for (;;) {
    const off = g.orders.find((o) => refusal(g, o.piece, o.act, o.place));
    if (!off) return;
    g.orders = g.orders.filter((o) => o !== off);
  }
}

export function undo(g: Game, piece: string): void {
  if (g.phase !== 'orders') return;
  if (piece === TABLE) unseat(g);
  else g.orders = g.orders.filter((o) => o.piece !== piece);
  tidy(g);
  settleOrders(g);
}

/** last season's orders that still make sense. Nothing bold or risky is repeated without you. */
export function carry(g: Game): void {
  const h = hid(g);
  g.orders = [];
  for (const piece of pieces(g)) {
    const was = h.last[piece];
    if (!was) continue;
    const place = was.place as SiteId, act = was.act;
    if ([...BOLD, 'march', 'spike', 'envoy', 'raise', 'enlist'].includes(act)) continue;
    if (!actsOf(g, piece).includes(act) || !candidates(g, piece, act).includes(place) || refusal(g, piece, act, place)) continue;
    if (act === 'steady' && g.places[place as PlaceId].support >= 3) continue;
    g.orders.push({ key: `${piece}:${act}:${place}`, piece, act, place, title: titleOf(act, place), again: true });
  }
}
