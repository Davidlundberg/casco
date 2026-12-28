/** Who sits at the table: bringing someone in, and taking that back. */
import type { Game, PersonId } from '../types';
import { COMPANY, SEATS } from './data';
import { settleOrders } from './economy';
import { companies, hid, isHeld, plural, word } from './lib';
import { notNow, tidy } from './options';

export function seat(g: Game, who: PersonId, out: PersonId | null): string | null {
  const early = notNow(g);
  if (early) return early;
  const p = g.people[who], h = hid(g);
  if (p.fallen) return `${p.name} is dead.`;
  if (p.seated) return `${p.name} already sits at your table.`;
  if (!p.known) return `${p.name} has not offered to join yet.`;
  if (isHeld(g, p)) return `The Crown holds ${p.name} for ${plural(p.heldUntil! - g.turn, 'more season', 'more seasons')}.`;
  const taken = Object.values(g.people).filter((x) => x.seated && !x.fallen).length;
  if (out && !g.people[out].seated) return `${g.people[out].name} does not sit at your table.`;
  if (!out && taken >= SEATS) return 'All five seats are taken. Choose who gives up theirs.';
  if (out && h.swapped) return 'You have changed the table once this season. Take that back first.';
  const drilled = who === 'washington' && !h.washington ? companies(g).filter((c) => c.drill < COMPANY.drill).map((c) => c.id) : [];
  h.table.push({ who, out, order: g.orders.find((o) => o.piece === out) ?? null, last: (out && h.last[out]) ?? null, drilled, beats: g.beats.length });
  if (out) {
    h.swapped = true;
    g.people[out].seated = false;
    g.orders = g.orders.filter((o) => o.piece !== out);
    delete h.last[out];
  }
  p.seated = true;
  word(g, p.at, true, `${p.name} takes a seat at your table.`);
  if (who === 'washington' && !h.washington) {
    h.washington = true;
    for (const c of companies(g)) if (drilled.includes(c.id)) c.drill += 1;
    word(g, null, true, 'Washington drills the companies: each gains a drill level.');
  }
  tidy(g);
  settleOrders(g);
  return null;
}

/** whoever came leaves again, and whoever left is back with the order he had */
export function unseat(g: Game): void {
  const h = hid(g), t = h.table.pop();
  if (!t) return;
  g.people[t.who].seated = false;
  g.orders = g.orders.filter((o) => o.piece !== t.who);
  g.beats.splice(t.beats, t.who === 'washington' && t.drilled.length ? 2 : 1);
  for (const c of companies(g)) if (t.drilled.includes(c.id)) c.drill -= 1;
  if (t.drilled.length) h.washington = false;
  if (!t.out) return;
  h.swapped = false;
  g.people[t.out].seated = true;
  if (t.order) g.orders.push(t.order);
  if (t.last) h.last[t.out] = t.last;
}
