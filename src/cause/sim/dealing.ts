/** The season's card: dealing it, what an answer does, and the towns it lets you choose. */
import type { Game, PlaceId } from '../types';
import type { AnswerSpec, CardSpec, Effect, Told } from './inner';
import { choices, townsOf, words } from './card-words';
import { cardsOf, nationCard } from './cards';
import { COMPANY, LAST_LANDING, NATIONS } from './data';
import { giftAt } from './economy';
import { buildName, cacheAt, coinBeat, companies, fall, fmt, gain, gunsFor, hid, isHeld, nameOf, plural, word } from './lib';
import { patience, syncLondon } from './london';
import { reinforce } from './moves';
import { carry } from './options';

const specs = (g: Game): CardSpec[] => (hid(g).asked ? [nationCard(g, hid(g).asked!)] : cardsOf(g.turn));

/** who speaks, and from where he really is. One who is dead or a prisoner says nothing: then it is a letter from friends */
function speaker(g: Game, c: CardSpec): Pick<NonNullable<Game['card']>, 'by' | 'from'> {
  if (!c.by || c.by === 'gage' || c.by === 'hutchinson') return { by: c.by, from: c.from ?? '' };
  const p = g.people[c.by];
  if (p.fallen || isHeld(g, p)) return { by: null, from: 'A letter from your friends' };
  const at = p.at === 'london' ? 'in London' : p.at === 'philadelphia' ? 'in Philadelphia' : p.at === 'oneida' || p.at === 'stockbridge' ? `with the ${NATIONS[p.at].short}` : p.at === 'ticonderoga' ? 'at Ticonderoga' : `in ${nameOf(p.at)}`;
  return { by: c.by, from: `${p.name}, ${at}` };
}

const NOTE = 'No cost now';
/** what an answer would do, and why it cannot be given: too dear, or good for nothing as things stand */
function weigh(g: Game, a: AnswerSpec): { told: Told[]; blocked: string | null; empty: string | null } {
  const all = a.fx.map((e) => words(g, e)).filter((w) => w !== null);
  const good = all.filter((w) => w.good && !w.idle), idle = all.filter((w) => w.good && w.idle && !w.text.startsWith(NOTE));
  return {
    told: all.filter((w) => !w.idle || w.text.startsWith(NOTE)),
    blocked: a.needs && !a.needs.ok(g) ? a.needs.say(g) : null,
    empty: good.length || !idle.length ? null : idle[0].text,
  };
}
/** answers that would do nothing are closed, with the reason, as long as another one is open */
function answersOf(g: Game, c: CardSpec): { id: string; title: string; gains: string[]; costs: string[]; blocked: string | null }[] {
  const all = c.answers.map((a) => ({ a, ...weigh(g, a) })), open = all.some((x) => !x.blocked && !x.empty);
  return all.map(({ a, told, blocked, empty }) => ({
    id: a.id, title: a.title, gains: told.filter((w) => w.good).map((w) => w.text), costs: told.filter((w) => !w.good).map((w) => w.text), blocked: blocked ?? (open ? empty : null),
  }));
}

function show(g: Game, c: CardSpec): void {
  g.card = { id: c.id, title: c.title, ...speaker(g, c), text: c.text, after: null, answers: answersOf(g, c) };
  g.phase = 'card';
}

function toOrders(g: Game): void {
  g.card = null;
  g.phase = 'orders';
  carry(g);
}

/** the peoples' questions first, one after the other, then the season's own card */
export function deal(g: Game): void {
  const h = hid(g);
  h.asked = h.ask.shift() ?? null;
  if (h.asked) return show(g, nationCard(g, h.asked));
  const c = cardsOf(g.turn).find((x) => !x.when || x.when(g));
  if (c) show(g, c);
  else toOrders(g);
}

export function afterCard(g: Game): void {
  if (hid(g).asked) deal(g);
  else toOrders(g);
}

function apply(g: Game, e: Effect): void {
  const h = hid(g), why = g.card!.title;
  switch (e.k) {
    case 'step': {
      for (const p of townsOf(g, e.towns)) {
        if (e.n > 0) gain(g, p, e.n, why);
        else fall(g, p, -e.n, why);
      }
      break;
    }
    case 'choose': {
      const places = choices(g);
      const left = Math.min(e.count, places.length);
      if (left) g.pick = { left, text: `Tap ${plural(left, 'town')}: each comes a step to you.`, places, chosen: [] };
      break;
    }
    case 'gift': {
      const places = giftAt(g, e.build);
      if (!places.length) break;
      h.picking = e.build;
      g.pick = { left: 1, text: `Tap one town: the ${buildName(e.build).toLowerCase()} goes up a level there, free.`, places, chosen: [] };
      break;
    }
    case 'patience': patience(g, e.n, why); syncLondon(g, false); break;
    case 'coin': {
      const n = Math.max(-g.coin, e.n);
      g.coin += n;
      if (n) coinBeat(g, `${why}: ${n > 0 ? `${n} coin comes in` : `${-n} coin is spent`}.`);
      break;
    }
    case 'income': h.gifts.push({ text: e.from, coin: e.coin, until: g.turn + e.seasons - 1 }); break;
    case 'drill': for (const c of companies(g)) c.drill = Math.min(COMPANY.drill, c.drill + 1); break;
    case 'quiet': h.quiet = Math.max(h.quiet, g.turn + e.seasons - 1); break;
    case 'bitter': h.pressSteps = 2; break;
    case 'spies': h.letters = Math.max(h.letters ?? 0, g.turn + e.seasons); break;
    case 'truce': h.truce = g.turn; h.marches = []; break;
    case 'delay':
      if (h.fleet) h.fleet = h.fleet.lands >= LAST_LANDING ? { ...h.fleet, men: Math.round((h.fleet.men * 2) / 150) * 50 } : { ...h.fleet, lands: h.fleet.lands + 1 };
      break;
    case 'men':
      for (const c of companies(g)) c.men = Math.min(COMPANY.cap, c.men + e.n);
      word(g, null, true, `${why}: every company gains ${fmt(e.n)} men.`);
      break;
    case 'company': reinforce(g, e.at, e.men); break;
    case 'store':
      g.places[e.at].store = e.whose;
      word(g, e.at, e.whose === 'us', `${why}: the powder store at ${nameOf(e.at)} ${e.whose === 'us' ? 'is yours' : e.whose === 'crown' ? 'is the Crown’s' : 'is gone'}.`);
      break;
    case 'cache': {
      const at = cacheAt(g, e.near);
      if (!at) break;
      g.places[at].store = 'us';
      word(g, at, true, `${why}: you have a powder store at ${nameOf(at)}.`);
      break;
    }
    case 'hide':
      h.stash = g.turn + e.seasons - 1;
      word(g, null, true, `${why}: your powder is hidden for ${plural(e.seasons, 'season')}.`);
      break;
    case 'guns': {
      const c = gunsFor(g, e.near);
      if (!c) break;
      c.guns = true;
      word(g, c.at, true, `${why}: ${c.name} get the cannon.`);
      break;
    }
    case 'calm':
      h.calm = { weight: e.weight === 'whole' ? 4 : e.weight === 'half' ? 2 : 1, until: e.seasons === null ? null : g.turn + e.seasons - 1 };
      word(g, 'london', e.weight !== 'quarter', `${why}: Franklin can now win back ${e.weight === 'whole' ? 'a whole' : e.weight === 'half' ? 'half a' : 'a quarter of a'} step a season.`);
      break;
    case 'person': {
      const p = g.people[e.id];
      if (p.fallen) break;
      if (e.does === 'offers') {
        p.known = true;
        g.beats.push({ kind: 'person', id: p.id, good: true, text: `${p.name} offers to join your table.` });
      } else home(g);
      break;
    }
    case 'half':
      h.half = g.turn;
      coinBeat(g, `${why}: building costs half this season.`);
      break;
    case 'weaker':
      h.weaker.push({ share: e.share, from: g.turn, until: g.turn + e.seasons - 1 });
      word(g, 'boston', true, `${why}: the regulars are weaker for ${plural(e.seasons, 'season')}.`);
      break;
    case 'promise': {
      const n = g.nations[e.nation];
      n.promise = e.keep ? 'given' : 'broken';
      n.stance = NATIONS[e.nation][e.keep ? 'trusts' : 'doubts'];
      if (!e.keep && e.nation === 'oneida') n.trade = false;
      word(g, e.nation, e.keep, e.keep ? `You give the ${NATIONS[e.nation].short} your word.` : `You will not give the ${NATIONS[e.nation].short} what they ask.`);
      break;
    }
    case 'flag': if (!h.flags.includes(e.id)) h.flags.push(e.id); break;
  }
}

export function home(g: Game): void {
  const p = g.people.franklin;
  if (p.at !== 'london') return;
  p.at = 'philadelphia';
  g.beats.push({ kind: 'person', id: 'franklin', good: true, text: 'Benjamin Franklin is home from London, in Philadelphia.' });
}

export function answer(g: Game, id: string): string | null {
  if (g.phase !== 'card' || !g.card) return 'There is nothing to answer.';
  if (g.card.after) return 'You have answered.';
  // a card can have a war form with the same id, so the one that holds now is the one shown
  const c = specs(g).find((x) => x.id === g.card!.id && (!x.when || x.when(g)));
  const a = c?.answers.find((x) => x.id === id);
  if (!c || !a) return 'That is not one of the answers.';
  const no = g.card.answers.find((x) => x.id === id)?.blocked;
  if (no) return no;
  // the card has told all of it, so the news of the season tells none of it again
  const told = g.beats.length;
  for (const e of a.fx) apply(g, e);
  g.beats = g.beats.filter((b, i) => i < told || b.kind === 'move');
  g.story.push(`${g.when}, ${c.title}: ${a.title}.`);
  g.card.after = { did: a.did, happened: c.happened };
  return null;
}

export function choose(g: Game, place: PlaceId): string | null {
  const pick = g.phase === 'pick' ? g.pick : null;
  if (!pick) return 'There is nothing to choose.';
  if (pick.chosen.includes(place)) return `${nameOf(place)} is chosen already.`;
  if (!pick.places.includes(place)) return `${nameOf(place)} cannot be chosen.`;
  pick.chosen.push(place);
  pick.left -= 1;
  const p = g.places[place], kind = hid(g).picking;
  if (kind) {
    const b = p.built.find((x) => x.kind === kind);
    if (b) b.level = Math.min(3, b.level + 1) as 1 | 2 | 3;
    else p.built.push({ kind, level: 1, fresh: false });
    hid(g).picking = null;
  } else p.support = Math.min(3, p.support + 1);
  if (pick.left <= 0) { g.pick = null; afterCard(g); }
  return null;
}
