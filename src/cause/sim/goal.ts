/** The one clear aim, and everything worked out from the rest of the game. */
import type { Game, Goal } from '../types';
import { BUILDS, COMPANY, CONGRESS, LAST_TURN, NEED, PEOPLE, TOWN_IDS } from './data';
import { income } from './economy';
import { intents } from './crown';
import { fleetOf } from './fleet';
import { hint } from './hint';
import { companies, fmt, garrison, heldIds, hid, nameOf, plural, refreshHeld, seasonOf, whenOf, yearOf } from './lib';
import { warningOf } from './london';
import { outlook, type Outlook } from './outlook';

const untilWords = (g: Game): string => (g.turn >= LAST_TURN ? 'Counted when this season ends.' : `Counted in July 1776. ${plural(LAST_TURN + 1 - g.turn, 'season')} left.`);

function nowWords(g: Game): string {
  if (!g.war) return `London’s patience: ${fmt(g.patience)} ${g.patience === 1 ? 'step' : 'steps'} of 4. At none, war.`;
  const base = garrison(g);
  if (base && base.at !== 'boston') return `It is war. The regulars hold ${nameOf(base.at)}.`;
  return hid(g).evacuated && !base ? 'It is war, and Boston is free.' : 'It is war. London will not be calmed.';
}

function goalOf(g: Game, to: Outlook | null): Goal {
  const held = heldIds(g).length;
  return {
    held, need: NEED, of: TOWN_IDS.length + 1, title: `You hold ${held} of 13. You need ${NEED}.`, until: untilWords(g),
    losing: to?.losing ?? [], winning: to?.winning ?? [], now: nowWords(g),
    hint: to && (g.phase === 'orders' || g.phase === 'card') ? hint(g, to) : null,
  };
}

/** what only Franklin can do changes with where he is, and with the war */
function franklin(g: Game): void {
  const p = g.people.franklin, home = p.at !== 'london';
  p.role = home ? 'Home from London' : PEOPLE.franklin.role;
  p.gift = home ? (g.war ? `Finds ${CONGRESS.men * 2} men at the Congress, twice as many as others.` : `Raises ${CONGRESS.coin * 2} coin at the Congress, twice as much as others.`)
    : g.war ? 'It is war, and London will not be calmed. He can still send word of its plans.' : PEOPLE.franklin.gift;
}

/** bring everything that follows from the rest into line */
export function refresh(g: Game): Game {
  g.season = seasonOf(g.turn);
  g.year = yearOf(g.turn);
  g.when = whenOf(g.turn);
  g.turnsLeft = g.phase === 'end' ? 0 : LAST_TURN + 1 - g.turn;
  refreshHeld(g);
  franklin(g);
  g.buildsLeft = BUILDS - hid(g).bought.length;
  g.income = income(g);
  for (const c of companies(g)) c.men = Math.min(COMPANY.cap, Math.round(c.men));
  g.warning = g.phase === 'end' ? null : warningOf(g);
  g.fleet = g.phase === 'end' ? null : fleetOf(g);
  const ahead = g.phase === 'battle' || g.phase === 'end' || (g.phase === 'news' && g.turn >= LAST_TURN) ? null : outlook(g);
  g.intents = ahead ? intents(g, ahead.pressed) : [];
  g.goal = goalOf(g, ahead);
  return g;
}
