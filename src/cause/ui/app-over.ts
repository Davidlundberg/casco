/** The card or sheet that lies on top, chosen from where the game stands. */
import type { Game, NationId, PersonId, PlaceId, Preview, Sim, SiteId } from '../types';
import { cards } from './cards';
import type { Cards } from './parts';

export type Sheet =
  | { kind: 'goal' } | { kind: 'london' } | { kind: 'table' } | { kind: 'fleet' }
  | { kind: 'nation'; id: NationId } | { kind: 'intent'; id: string } | { kind: 'crown'; id: string }
  | { kind: 'strike'; key: string; place: PlaceId; preview: Preview };

export interface OverCtx {
  g: Game; sim: Sim; sheet: Sheet | null; /** the rules have been shown */ how: boolean;
  say(text: string): void; changed(): void;
  /** past a read card or the news */
  goon(): void;
  again(): void; show(s: Sheet | null): void; gotIt(): void;
  /** close the sheet and light these places on the map */
  light(places: SiteId[]): void;
  menu(): void; give(key: string): void;
  /** fold the card away to see the map */
  fold(): void;
  chairs: (PersonId | null)[];
  seat(who: PersonId, out: PersonId | null): void;
  /** null when the table has not been changed this season */
  tableBack: (() => void) | null;
}
/** made anew only when the key changes, so that a card's own state and its deaf moment last */
export type Over = { key: string; make(): HTMLElement } | null;

export function titleOver(saved: Game | null, picking: boolean, on: Parameters<Cards['title']>[1]): Over {
  return { key: `title ${picking} ${saved ? saved.when : ''}`, make: () => cards.title({ saved, version: __VERSION__, picking }, on) };
}

export function overlayFor(c: OverCtx): Over {
  const { g, sim } = c;
  const goon = () => c.goon();
  if (g.phase === 'card' && g.card) {
    const card = g.card;
    return { key: `card ${g.turn} ${card.id} ${!!card.after}`, make: () => cards.card(card, { answer: (id) => { const no = sim.answer(g, id); if (no) c.say(no); c.changed(); }, goon, map: c.fold }) };
  }
  if (g.phase === 'news') return { key: `news ${g.turn}`, make: () => cards.news(g, g.beats, { goon }) };
  if (g.phase === 'end') return { key: 'end', make: () => cards.ending(g, { again: c.again }) };
  if (g.phase !== 'orders') return null;
  const close = () => c.show(null);
  if (!c.how && g.turn === 0) return { key: 'how', make: () => cards.how(g, { close: c.gotIt }) };
  const s = c.sheet;
  if (!s) return null;
  switch (s.kind) {
    case 'goal': return { key: 'goal', make: () => cards.goal(g, sim.ledger(g), { close, light: c.light, menu: c.menu }) };
    case 'london': return { key: 'london', make: () => cards.london(g, { close }) };
    case 'nation': return { key: `nation ${s.id}`, make: () => cards.nation(g, s.id, { close }) };
    case 'intent': {
      const i = g.intents.find((x) => x.id === s.id);
      return i ? { key: `intent ${s.id}`, make: () => cards.intent(i, { close, look: (p) => c.light([p]) }) } : null;
    }
    case 'crown': {
      const f = g.forces.find((x) => x.id === s.id);
      return f ? { key: `crown ${s.id}`, make: () => cards.crown(f, { close }) } : null;
    }
    case 'fleet': return g.fleet ? { key: 'fleet', make: () => cards.fleet(g, { close, look: (p) => c.light([p]) }) } : null;
    // made anew after every change at the table
    case 'table': return {
      key: `table ${Object.values(g.people).filter((p) => p.seated).map((p) => p.id).join()}`,
      make: () => cards.table(g, c.chairs, { close, seat: c.seat, back: c.tableBack }),
    };
    case 'strike': return {
      key: `strike ${s.key}`,
      make: () => cards.strike(s.preview, `Attack ${g.places[s.place].name}?`,
        sim.options(g, s.key.split(':')[0]!).find((o) => o.key === s.key)?.warning ?? null, { yes: () => c.give(s.key), no: close }),
    };
  }
}
