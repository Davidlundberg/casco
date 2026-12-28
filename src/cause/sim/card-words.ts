/** The exact short sentence for every effect of a card, made from the effect itself so that it cannot be untrue. */
import type { Game, Place, PlaceId } from '../types';
import type { Effect, Told } from './inner';
import { COMPANY, LAST_LANDING, LAST_TURN, NATIONS, PLACES, PORT_IDS, SPOKEN, TOWN_IDS } from './data';
import { giftAt } from './economy';
import { buildName, cacheAt, capital, companies, companiesAt, count, crownAt, garrison, gunsFor, hid, listed as list, plural, steps, storesOurs, working } from './lib';
import { patienceAfter, shutWords } from './london';
import { placeFor } from './moves';

/** the towns a step of a card moves */
export function townsOf(g: Game, towns: Extract<Effect, { k: 'step' }>['towns']): PlaceId[] {
  if (Array.isArray(towns)) return towns;
  switch (towns) {
    case 'ports': return PORT_IDS;
    case 'inland': return TOWN_IDS.filter((p) => !PLACES[p].port);
    case 'leaning': return TOWN_IDS.filter((p) => g.places[p].support >= 1);
    case 'doubting': return TOWN_IDS.filter((p) => g.places[p].support <= -1);
    case 'press': return TOWN_IDS.filter((p) => working(g, p, 'press') > 0);
  }
}
/** the towns the player may choose from: a town with regulars in it cannot be won, but Boston can listen */
export const choices = (g: Game): PlaceId[] => TOWN_IDS.filter((p) => g.places[p].support < 3 && !(crownAt(g, p) && p !== 'boston'));

const GROUP = {
  ports: 'Every port town', inland: 'Every inland town', leaning: 'Every town leaning your way',
  doubting: 'Every town against you', press: 'Every town with a press',
};

/** the towns that change hands with it: nobody should have to work that out */
function hands(g: Game, moving: Place[], n: number): string {
  const free = moving.filter((p) => !crownAt(g, p.id) && !companiesAt(g, p.id).length);
  const names = (n > 0 ? free.filter((p) => p.support < SPOKEN && p.support + n >= SPOKEN) : free.filter((p) => p.support >= SPOKEN && p.support + n < SPOKEN)).map((p) => p.name);
  const which = names.length > 4 ? plural(names.length, 'town') : list(names);
  return names.length ? (n > 0 ? ` That wins you ${which}.` : ` You lose ${which}.`) : '';
}

function stepWords(g: Game, e: Extract<Effect, { k: 'step' }>): Told {
  const good = e.n > 0, n = Math.abs(e.n), all = townsOf(g, e.towns).map((id) => g.places[id]);
  const moving = all.filter((p) => (good ? p.support < 3 : p.support > -3));
  // what each could take at most: a town one step from the end takes only that one
  const most = Math.max(0, ...moving.map((p) => Math.min(n, good ? 3 - p.support : p.support + 3)));
  const tail = (one: boolean): string => (good ? `${one ? 'comes' : 'come'} ${steps(most)} to you.` : `${one ? 'falls' : 'fall'} ${steps(most)}.`);
  if (!moving.length) {
    const names = Array.isArray(e.towns) ? list(all.map((p) => p.name)) : GROUP[e.towns], is = Array.isArray(e.towns) && all.length > 1 ? 'are' : 'is';
    return { good, idle: true, text: !all.length ? `${names}: there is none now.` : good ? `${names} ${is} already fully yours.` : `${names} can fall no further.` };
  }
  const ends = hands(g, moving, e.n);
  if (!Array.isArray(e.towns)) return { good, text: `${GROUP[e.towns]} ${tail(true)}${ends}` };
  const names = list(moving.map((p) => p.name));
  return { good, text: `${names} ${moving.length === 1 ? tail(true) : `each ${tail(false)}`}${ends}` };
}

function patienceWords(g: Game, n: number): Told {
  if (g.war) return { good: n >= 0, idle: true, text: 'It is war: London’s patience no longer counts.' };
  const to = patienceAfter(g, n);
  if (n > 0) {
    if (to === g.patience) return { good: true, idle: true, text: 'London is as patient as it can be already.' };
    const opens = to <= 2 ? '' : g.shut ? ' Boston’s port opens, and the regulars leave the town.' : hid(g).shutAt !== null ? ' Boston’s port stays open.' : '';
    return { good: true, text: `London’s patience rises ${steps(to - g.patience)}.${opens}` };
  }
  if (to === g.patience) return { good: true, idle: true, text: 'No cost now: London cannot lose more patience yet.' };
  const lost = `London’s patience falls ${steps(g.patience - to)}.`;
  return { good: false, text: `${lost}${to === 0 ? ' None is left: it is war.' : shutWords(g, to)}` };
}

function joinWords(g: Game, e: Extract<Effect, { k: 'company' }>): Told {
  const to = placeFor(g, e.at);
  if (to === 'new') return { good: true, text: `A new company of ${e.men} men forms at ${g.places[e.at].name}.` };
  return to ? { good: true, text: `${Math.min(e.men, COMPANY.cap - to.men)} men join ${to.name}.` } : { good: true, idle: true, text: 'All your companies are full: no men can join.' };
}

const seasons = (n: number): string => (n === 1 ? 'this season' : `for ${count(n)} seasons`);
const left = (g: Game, n: number): number => Math.min(n, LAST_TURN + 1 - g.turn);

/** null for what the player is not told; `idle` when it would change nothing now */
export function words(g: Game, e: Effect): Told | null {
  const ours = companies(g), base = garrison(g), h = hid(g);
  switch (e.k) {
    case 'step': return stepWords(g, e);
    case 'patience': return patienceWords(g, e.n);
    case 'choose': {
      const n = Math.min(e.count, choices(g).length);
      return { good: true, idle: !n, text: n ? `${n === 1 ? 'One town of your choice comes' : `${capital(count(n))} towns of your choice come`} a step to you.` : 'Every town is already fully yours.' };
    }
    case 'coin': return { good: e.n > 0, text: e.n > 0 ? `${e.n} coin for you.` : `You pay ${-e.n} coin.` };
    case 'income': return { good: true, text: `${e.coin} coin each season ${seasons(left(g, e.seasons))}.`.replace('each season this season', 'this season') };
    case 'gift': {
      const at = giftAt(g, e.build), name = buildName(e.build).toLowerCase();
      return at.length ? { good: true, text: `A ${name} goes up a level, free, in a town of your choice.` } : { good: true, idle: true, text: `No town of yours has room for a ${name}.` };
    }
    case 'men': {
      const room = Math.min(e.n, Math.max(0, ...ours.map((c) => COMPANY.cap - c.men)));
      if (!room) return { good: true, idle: true, text: ours.length ? 'All your companies are full: no men can join.' : 'You have no company for new men to join.' };
      return { good: true, text: `Every company gains ${e.n} men.${ours.some((c) => c.men + e.n > COMPANY.cap) ? ' No company grows past 1,500.' : ''}` };
    }
    case 'drill': return ours.some((c) => c.drill < COMPANY.drill) ? { good: true, text: 'Every company gains a drill level and fights better.' } : { good: true, idle: true, text: 'Your companies are as well drilled as they can be.' };
    case 'company': return joinWords(g, e);
    case 'store': {
      const at = g.places[e.at].name;
      if (e.whose === 'us') return { good: true, text: `You gain a powder store at ${at}.` };
      return { good: false, text: e.whose === 'crown' ? `The Crown takes the powder store at ${at}.` : `The powder store at ${at} is gone.` };
    }
    case 'cache': {
      const at = cacheAt(g, e.near);
      return at ? { good: true, text: `You gain a powder store at ${g.places[at].name}.` } : { good: true, idle: true, text: 'Every town you hold has a powder store already.' };
    }
    case 'hide': return { good: true, idle: !storesOurs(g), text: storesOurs(g) ? `Your powder is hidden: a march finds none ${seasons(e.seasons)}.` : 'You have no powder to hide.' };
    case 'guns': {
      const c = gunsFor(g, e.near);
      return c ? { good: true, text: `${c.name} get the cannon and fight 50% better.` } : { good: true, idle: true, text: ours.length ? 'Every company of yours has cannon already.' : 'You have no company to take the cannon.' };
    }
    case 'calm': {
      const idle = g.war || g.people.franklin.at !== 'london';
      const how = { quarter: 'only half as well', half: 'as before', whole: 'twice as well' }[e.weight];
      return { good: e.weight !== 'quarter', idle, text: `Franklin calms London ${how} ${e.seasons === null ? 'from now on' : e.seasons === 4 ? 'for a year' : seasons(e.seasons)}.` };
    }
    case 'person': {
      const p = g.people[e.id];
      if (e.does === 'offers') return { good: true, idle: p.known || p.fallen, text: `${p.name} offers to join your table.` };
      return { good: false, idle: p.at !== 'london', text: `${p.name} leaves London for Philadelphia. Nobody calms London after that.` };
    }
    case 'half': return { good: true, text: 'Building costs half this season.' };
    case 'weaker': {
      const foe = !!base || !!h.fleet || (g.war && !h.evacuated);
      return { good: true, idle: !foe, text: foe ? `The regulars fight ${Math.round(e.share * 100)}% worse ${seasons(left(g, e.seasons))}.` : 'There are no regulars to weaken.' };
    }
    case 'quiet': return { good: true, text: e.seasons === 1 ? 'The governor’s friends work on no town this season.' : `The governor’s friends work on no town ${seasons(left(g, e.seasons))}.` };
    case 'bitter': return { good: false, idle: !h.press.length, text: 'The governor’s friends take two steps this season from every town they work on.' };
    case 'spies': return base ? { good: true, text: `The next ${count(e.seasons)} seasons you know the true numbers of every march, and a third fewer come.` } : { good: true, idle: true, text: 'There are no regulars to watch.' };
    case 'truce': return h.marches.length ? { good: true, text: 'No regulars march this season.' } : { good: true, idle: true, text: 'No regulars were going to march.' };
    case 'delay': return h.fleet ? { good: true, text: h.fleet.lands >= LAST_LANDING ? 'A third of the fleet at sea turns back.' : 'The fleet at sea lands a season later.' } : { good: true, idle: true, text: 'No fleet is at sea.' };
    case 'promise':
      if (e.nation === 'stockbridge') {
        return e.keep
          ? { good: true, text: 'You give the Mohicans your word on their land. If war comes, some of their men may choose to join you.' }
          : { good: false, text: 'You make the Mohicans no promise on their land.' };
      }
      return e.keep
        ? { good: true, text: 'You promise to respect the Oneida choice to stay out of it.' }
        : { good: false, text: `You lose your trade with the ${NATIONS[e.nation].short}.` };
    case 'flag': return null;
  }
}
