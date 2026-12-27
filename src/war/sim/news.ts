/** The calendar turned into news cards, and what each answer does. */
import type { Beat, News, War } from '../types';
import { CALENDAR } from './calendar';
import type { FixedEvent } from './calendar-types';
import { applyFx, describe, scaled } from './fx';
import { colonyWith, congressMet, garrison, hasFlag, hid, note, speaker, warns } from './lib';
import { pushMirror } from './mirrors';
import { quietNews, ruleAnswer, ruleNews } from './rulenews';
import { monthIndex } from './time';
import { policyOn } from './upkeep';

/** the Congress meets when enough colonies are with us, and not before September 1774 */
export const CONGRESS_FROM = monthIndex(1774, 9);
export const CONGRESS_NEEDS = 6;

let calendar: FixedEvent[] | null = null;
/** tests give their own calendar; null goes back to the real one */
export const useCalendar = (list: FixedEvent[] | null): void => { calendar = list; };
const events = (): FixedEvent[] => calendar ?? CALENDAR;

function holds(w: War, cond: string): boolean {
  if (cond.startsWith('!')) return !holds(w, cond.slice(1));
  if (cond === 'troops') return !!garrison(w);
  if (cond === 'war') return w.war;
  if (cond === 'boycott') return policyOn(w, 'boycott');
  if (cond === 'congress') return congressMet(w);
  return hasFlag(w, cond);
}

const words = (w: War, e: FixedEvent, c: FixedEvent['choices'][number]): string =>
  `${describe(scaled(w, c.fx))}${warns(w, (e.arrive ? scaled(w, e.arrive).temper ?? 0 : 0) + (scaled(w, c.fx).temper ?? 0))}`;

const card = (w: War, e: FixedEvent): News => ({
  id: e.id, title: e.title, text: e.text, by: e.by, real: true,
  choices: e.choices.map((c) => ({ key: `${e.id}:${c.key}`, title: c.title, does: words(w, e, c), ...(c.real ? { real: true } : {}) })),
});

/** after an answer the temper has moved, so the other cards' warnings are written again */
export function recard(w: War): void {
  w.news = w.news.map((n) => {
    const e = n.real ? events().find((x) => x.id === n.id) : undefined;
    return e ? { ...card(w, e), by: speaker(w, e.by) } : { ...n, by: speaker(w, n.by) };
  });
}

function meetCongress(w: War, end: number): void {
  if (congressMet(w) || end <= CONGRESS_FROM || colonyWith(w) < CONGRESS_NEEDS) return;
  hid(w).flags.push('congress');
  note(w, 'Enough colonies stood with you, and a Congress met.');
}

/** everything due before this turn ends; each event is looked at once */
export function newsFor(w: War): News[] {
  const h = hid(w);
  const end = w.when.month + (w.when.pace === 'month' ? 1 : 3);
  meetCongress(w, end);
  const due = events()
    .filter((e) => !h.seen.includes(`e:${e.id}`) && monthIndex(e.year, e.month) < end)
    .sort((a, b) => monthIndex(a.year, a.month) - monthIndex(b.year, b.month));
  const out: News[] = [];
  // a first turn has one card, later turns two at most; the rest wait a turn, the great moments first
  const room = w.when.n === 0 ? 1 : 2;
  const first = due.filter((e) => e.mirror), rest = due.filter((e) => !e.mirror);
  for (const e of [...first, ...rest]) {
    // a card about the Congress waits half a year for it to meet
    if (e.when?.includes('congress') && !congressMet(w) && monthIndex(e.year, e.month) + 6 >= end) continue;
    const fits = (e.when ?? []).every((c) => holds(w, c));
    if (fits && out.length >= room) continue;
    h.seen.push(`e:${e.id}`);
    if (fits) out.push(card(w, e));
  }
  const order = (id: string): number => due.findIndex((e) => e.id === id);
  out.sort((a, b) => order(a.id) - order(b.id));
  const all = [...out, ...ruleNews(w)];
  if (!all.length) all.push(...quietNews(w));
  return all.map((c) => ({ ...c, by: speaker(w, c.by) }));
}

export function applyAnswer(w: War, news: News, key: string, beats: Beat[]): void {
  if (news.id.startsWith('r-')) return ruleAnswer(w, key, beats);
  const e = events().find((x) => x.id === news.id);
  const c = e?.choices.find((x) => `${e.id}:${x.key}` === key);
  if (!e || !c) return;
  if (e.arrive) applyFx(w, scaled(w, e.arrive), beats, e.title);
  const fx = scaled(w, c.fx);
  applyFx(w, fx, beats, e.title);
  if (e.mirror) pushMirror(w, {
    id: e.id, title: e.mirror.title, yours: `You chose: ${c.title}.`, follows: describe(fx), happened: e.mirror.happened, same: !!c.real,
  });
}
