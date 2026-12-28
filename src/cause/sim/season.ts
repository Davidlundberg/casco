/** The turn of the season: its end, the fights along the way, the next one, and the last word. */
import type { Force, Game, PlaceId, Preview } from '../types';
import { endingOf } from './cards';
import { COMPANY, CROWN, FIGHT, LAST_TURN, MOHICANS, PATIENCE, PLACE_IDS, PLACES, SIEGE, swayed, SPOKEN, TOWN_IDS, TURN } from './data';
import { arm, income, ledger } from './economy';
import { plan, setOut } from './crown';
import { afterCard, deal, home } from './dealing';
import { arrive, columnFight, fights, forecastFor, freed, goHome, openFight, settle, skill } from './fight';
import {
  coinBeat, companies, companiesAt, crownAt, fmt, force, gain, garrison, heldIds, hid, listed, lose, nameOf, path, refreshHeld, word, working, type Fight,
} from './lib';
import { patience, syncLondon } from './london';
import { moves } from './moves';
import { refusal, titleOf, MUSTER } from './options';

// ---------- the end of a season ----------
/** the next fight of the season; an earlier one can have moved our men, so a column looks again before it fights */
export function nextFight(g: Game): Fight | null {
  const h = hid(g);
  for (;;) {
    const f = h.queue.shift();
    if (!f || f.attacker === 'us') return f ?? null;
    const now = force(g, f.theirs) ? columnFight(g, f.theirs, f.march) : null;
    if (now) return now;
  }
}

function advance(g: Game): void {
  const f = nextFight(g);
  if (!f) return finish(g);
  hid(g).fight = f;
  openFight(g, f);
}

/** everyone moves, the columns set out, and those who meet are lined up */
export function setMoving(g: Game, noLuck = false): void {
  hid(g).before = heldIds(g);
  moves(g, noLuck);
  setOut(g);
  hid(g).queue = fights(g);
}

export function end(g: Game): void {
  if (g.phase !== 'orders') return;
  setMoving(g);
  g.intents = [];
  advance(g);
}

export function leaveField(g: Game): void {
  if (g.phase !== 'battle' || g.battle?.stage !== 'over') return;
  settle(g);
  advance(g);
}

function buildings(g: Game): void {
  hid(g).bought = [];
  for (const p of Object.values(g.places)) for (const b of p.built) b.fresh = false;
  arm(g);
  for (const c of companies(g)) {
    const level = working(g, c.at, 'drill');
    if (!level || crownAt(g, c.at)) continue;
    c.drill = Math.min(COMPANY.drill, c.drill + 1);
    c.men = Math.min(COMPANY.cap, c.men + COMPANY.drillMen[level - 1]);
  }
}

/** men come in wherever a company stands in a town of ours: one line for all of them */
function gather(g: Game, before: Map<string, { men: number; drill: number }>): void {
  const grew: Force[] = [], drilled: string[] = [];
  let more = 0;
  for (const c of companies(g)) {
    if (g.places[c.at].held) c.men = Math.min(COMPANY.cap, c.men + COMPANY.gain);
    const was = before.get(c.id);
    if (!was) continue;
    if (c.men > was.men) { grew.push(c); more += c.men - was.men; }
    if (c.drill > was.drill) drilled.push(c.name);
  }
  if (grew.length) word(g, null, true, `${fmt(more)} more men join ${grew.length > 1 ? `your ${grew.length} companies` : grew[0].name}.`);
  if (drilled.length) word(g, null, true, `${listed(drilled)} drill and fight better.`);
}

function support(g: Game): void {
  const h = hid(g);
  for (const s of h.speeches) {
    if (crownAt(g, s.place) && s.place !== 'boston' && s.act !== 'sway') continue;
    if (s.act === 'steady') gain(g, s.place, 1, 'John Adams argues your case');
    else if (s.act === 'rouse') gain(g, s.place, 2, 'Samuel Adams rouses the town');
    else if (s.act === 'sway') gain(g, s.place, swayed(g.places[s.place].support), 'Quiet work', SPOKEN);
    else gain(g, s.place, 1, 'A good speech', SPOKEN);
  }
  for (const id of TOWN_IDS) {
    if (crownAt(g, id) || !companiesAt(g, id).some((c) => !h.marched[c.id])) continue;
    gain(g, id, 1, 'Your company stands there', SPOKEN);
  }
  // a town hears one press a season, however many print around it
  const heard = new Set<PlaceId>();
  for (const id of PLACE_IDS) {
    const level = working(g, id, 'press');
    // the regulars never find the press in Boston
    if (!level || (crownAt(g, id) && id !== 'boston')) continue;
    PLACES[id].roads
      .filter((q) => q !== 'ticonderoga' && !heard.has(q) && g.places[q].support < SPOKEN && !crownAt(g, q))
      .sort((a, b) => g.places[b].support - g.places[a].support || a.localeCompare(b))
      .slice(0, level)
      .forEach((q) => { heard.add(q); gain(g, q, 1, crownAt(g, id) ? `The hidden press in ${nameOf(id)}` : `The press at ${nameOf(id)}`, SPOKEN); });
  }
  for (const id of TOWN_IDS) if (working(g, id, 'meeting') >= 3) gain(g, id, 1, 'The meeting house');
  const quiet: string[] = [], free = h.quiet >= g.turn;
  h.pressedBy = {};
  if (free && h.press.length) word(g, null, true, 'The governor’s friends stay at home this season.');
  for (const id of h.press) {
    if (crownAt(g, id)) continue;
    if (free) h.pressedBy[id] = { took: 0, by: 'quiet' };
    else if (h.raided.includes(id)) h.pressedBy[id] = { took: 0, by: 'column' };
    else if (companiesAt(g, id).length) { quiet.push(nameOf(id)); h.pressedBy[id] = { took: 0, by: 'men' }; }
    else if (working(g, id, 'fishery') >= 3) {
      word(g, id, true, `The fishing fleet keeps ${nameOf(id)} from falling to the governor’s friends.`);
      h.pressedBy[id] = { took: 0, by: 'fishery' };
    } else h.pressedBy[id] = lose(g, id, h.pressSteps, 'The governor’s friends');
  }
  if (quiet.length) word(g, null, true, `Your men keep the governor’s friends quiet in ${listed(quiet)}.`);
  h.pressed = h.press;
}

function london(g: Game): void {
  const h = hid(g), atWar = g.war;
  if (!g.war) {
    const cost = h.bold.length, whole = g.patience === PATIENCE;
    h.quarters += h.calmed;
    const won = Math.floor(h.quarters / 4);
    h.quarters %= 4;
    const why = [...(h.attacked ? ['You attack the regulars'] : []), ...h.bold, ...(h.calmed ? ['Franklin pleads for you'] : [])].join('. ');
    patience(g, won - cost, why, h.attacked);
    if (h.calmed && g.patience > 0 && won === cost) {
      word(g, 'london', cost || !whole ? true : null, cost ? `${why}: London’s patience stays at ${g.patience}.`
        : whole ? 'Franklin pleads for you, but London was as patient as it can be.' : 'Franklin pleads for you, and London softens: part of a step is won.');
    }
    if (g.patience === PATIENCE) h.quarters = 0;
    g.half = !g.war && h.quarters >= 2;
  }
  const had = garrison(g);
  syncLondon(g, true);
  const there = garrison(g);
  if (!there || there !== had || h.raided.includes(there.at)) return;
  const { grows, most, shut } = CROWN[g.level].garrison, more = Math.min(grows, (atWar ? most : shut) - there.men);
  if (more <= 0) return;
  there.men += more;
  word(g, there.at, false, `Ships bring ${fmt(more)} more regulars: ${fmt(there.men)} now hold ${nameOf(there.at)}.`);
}

/** posts whose time is up go home, and none stays without a base to go home to */
function posts(g: Game): void {
  const h = hid(g);
  for (const [id, until] of Object.entries(h.posts)) {
    const post = force(g, id);
    if (post && g.turn < until && garrison(g)) continue;
    delete h.posts[id];
    if (!post) continue;
    word(g, post.at, true, `The regulars leave ${nameOf(post.at)}.`, id);
    goHome(g, id);
  }
}

/** can the regulars be made to sail? Cannon or a strong army in the towns around their base will do it */
function evacuation(g: Game): void {
  const h = hid(g), there = garrison(g);
  if (!g.war || !there || h.raided.includes(there.at)) return;
  const name = nameOf(there.at), about = PLACES[there.at].roads;
  const guns = about.some((p) => companiesAt(g, p).some((c) => c.guns));
  const dug = about.some((p) => g.places[p].works > 0 && companiesAt(g, p).some((c) => c.guns));
  const worth = about.flatMap((p) => companiesAt(g, p)).reduce((n, c) => n + c.men * skill(c), 0);
  h.around = guns || worth >= SIEGE * there.men * FIGHT.regular ? h.around + 1 : 0;
  if (!dug && h.around < 2) {
    if (h.around === 1) word(g, there.at, true, `${guns ? `Your cannon are in sight of ${name}` : `Your army around ${name} is strong`}. One more season like this and the regulars will sail.`);
    return;
  }
  freed(g, there, `${guns ? 'Your cannon look down on the harbor' : `Your army around ${name} is too strong`}, and the regulars sail.`);
}

/** a town that changes hands because a company came or went, which no step tells */
function hands(g: Game): void {
  const h = hid(g), now = heldIds(g);
  for (const id of TOWN_IDS) {
    if (now.includes(id) === h.before.includes(id) || g.beats.some((b) => b.kind === 'support' && b.place === id && (b.to >= SPOKEN) !== (b.from >= SPOKEN))) continue;
    if (now.includes(id) && companiesAt(g, id).length) word(g, id, true, `Your company stands there: ${nameOf(id)} is yours.`);
    else if (!now.includes(id) && !crownAt(g, id)) word(g, id, false, `Your company has left: ${nameOf(id)} is no longer yours.`);
  }
}

/** all that happens once the fighting is over */
export function close(g: Game): void {
  const h = hid(g);
  for (const id of h.columns) if (force(g, id)?.role === 'column') arrive(g, id);
  h.columns = [];
  const before = new Map(companies(g).map((c) => [c.id, { men: c.men, drill: c.drill }]));
  buildings(g);
  support(g);
  refreshHeld(g);
  gather(g, before);
  london(g);
  evacuation(g);
  posts(g);
  if (g.war && !h.mohicans && g.nations.stockbridge.promise === 'given' && companies(g).length) {
    const near = [...companies(g)].sort((a, b) => (path(a.at, 'boston')?.length ?? 0) - (path(b.at, 'boston')?.length ?? 0));
    const c = near.find((x) => x.men + MOHICANS <= COMPANY.cap);
    if (c) {
      h.mohicans = true;
      c.men += MOHICANS;
      word(g, 'stockbridge', true, `Men from Stockbridge choose to join ${c.name}. They have your word on their land.`);
    }
  }
  refreshHeld(g);
  hands(g);
}

function finish(g: Game): void {
  const h = hid(g);
  close(g);
  const got = income(g);
  g.coin += got;
  coinBeat(g, `You take in ${got} coin. ${ledger(g).map((l) => `${l.text}: ${l.coin}`).join(', ')}.`);
  if (g.turn < LAST_TURN) plan(g, g.turn + 1);
  else { h.marches = []; h.press = []; }
  g.phase = 'news';
}

// ---------- from season to season ----------
export function read(g: Game): void {
  if (g.phase === 'card') {
    if (g.card?.answers.length && !g.card.after) return;
    if (g.pick) { g.card = null; g.phase = 'pick'; } else afterCard(g);
    return;
  }
  if (g.phase !== 'news') return;
  const h = hid(g);
  if (g.turn >= LAST_TURN) {
    // their choice was respected to the end; the promise on Mohican land is still only a promise
    if (g.nations.oneida.promise === 'given') g.nations.oneida.promise = 'kept';
    g.phase = 'end';
    g.card = null;
    g.turnsLeft = 0;
    return;
  }
  g.turn += 1;
  g.beats = [];
  h.swapped = false;
  h.table = [];
  h.paid = {};
  h.gifts = h.gifts.filter((x) => x.until >= g.turn);
  h.marched = {};
  if (h.calm.until !== null && g.turn > h.calm.until) h.calm = { weight: 2, until: null };
  for (const p of Object.values(g.people)) {
    if (p.heldUntil === null || g.turn < p.heldUntil) continue;
    p.heldUntil = null;
    g.beats.push({ kind: 'person', id: p.id, good: true, text: `The Crown lets ${p.name} go in an exchange of prisoners.` });
  }
  if (g.turn >= TURN.franklinHome) home(g);
  const offer = (id: 'knox' | 'washington'): void => {
    const p = g.people[id];
    if (p.known) return;
    p.known = true;
    g.beats.push({ kind: 'person', id, good: true, text: `${p.name} offers to join your table.` });
  };
  if (g.turn >= TURN.knox || g.war) offer('knox');
  if (g.turn >= TURN.washington) offer('washington');
  deal(g);
}

/** a copy to try things on, without what only the screens read */
export const copyOf = (g: Game): Game => JSON.parse(JSON.stringify({ ...g, beats: [], story: [], card: null, intents: [], goal: null })) as Game;

/** the forecast if these pieces went to the place too: the season's first half, played on a copy */
export function preview(g: Game, place: PlaceId, pieces: string[]): Preview | null {
  if (g.phase !== 'orders') return null;
  const copy = copyOf(g);
  // companies first, so whoever commands finds them on their way
  for (const piece of [...pieces].sort((a, b) => Number(!force(copy, a)) - Number(!force(copy, b)))) {
    const c = force(copy, piece);
    const act = c ? (c.at === place ? 'stay' : 'march')
      : ({ washington: 'command', warren: 'raise', knox: 'guns', revere: 'warn', [MUSTER]: 'raise' } as Record<string, string>)[piece];
    if (!act || refusal(copy, piece, act, place)) continue;
    if (act === 'stay' && copy.orders.some((o) => o.piece === piece && o.place === place)) continue;
    copy.orders = [...copy.orders.filter((o) => o.piece !== piece), { key: `${piece}:${act}:${place}`, piece, act, place, title: titleOf(act, place), again: false }];
  }
  setMoving(copy, true);
  const f = hid(copy).queue.find((x) => x.place === place);
  return f ? forecastFor(copy, f) : null;
}

export function ending(g: Game): void {
  if (g.phase === 'end' && !g.ending) g.ending = endingOf(g);
}
