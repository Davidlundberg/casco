/** The table: five chairs, who sits in them, and who is waiting for one. */
import { btn, h, setText } from '../../ui/dom';
import type { Game, Person, PersonId } from '../types';
import { closeKey, heading, portrait, sheet, siteName } from './cards-base';
import type { Cards } from './parts';
import { surname } from './words';

const CHAIRS = 5;
const where = (g: Game, p: Person) => (p.heldUntil !== null && p.heldUntil > g.turn ? 'Held' : siteName(g, p.at));

/** `chairs`: who sits where, so that everyone keeps the same chair */
export const table: Cards['table'] = (g, chairs, on) => {
  const all = Object.values(g.people).filter((p) => !p.fallen);
  const sitting = chairs.map((id) => all.find((p) => p.id === id && p.seated));
  const count = sitting.filter(Boolean).length, full = count >= CHAIRS;
  const offers = all.filter((p) => p.known && !p.seated);
  const free = (p: Person) => where(g, p) !== 'Held';
  let picked: PersonId | null = null;

  const name = h('b', {}), gift = h('p', {}), acts = h('div', { class: 'k-ask' });
  const told = h('div', { class: 'k-told wood' }, name, gift, acts);
  const tell = (title: string, words: string, ...keys: HTMLElement[]) => {
    setText(name, title);
    setText(gift, words);
    gift.hidden = !words;
    acts.replaceChildren(...keys);
    acts.hidden = !keys.length;
  };
  const rest = () => tell('Your table',
    !offers.length ? 'Tap a chair to hear what each can do.' : full ? 'Tap an offer, then the chair they take.' : 'Tap an offer to seat them.',
    ...(on.back ? [btn('Take back', on.back, { class: 'iron', 'data-back-seat': true })] : []));

  const round = h('div', { class: 'k-round' }, h('div', { class: 'k-board wood' }, h('span', {}, `${count} of ${CHAIRS}`)));
  const offerKeys = new Map<PersonId, HTMLElement>();
  const pick = (p: Person | null) => {
    picked = p?.id ?? null;
    offerKeys.forEach((el, id) => el.setAttribute('aria-pressed', String(id === picked)));
    round.classList.toggle('picking', picked !== null);
    if (p) tell(`${p.name}: now tap a chair`, p.gift);
    else rest();
  };
  const ask = (who: Person, out: Person) => tell(`${surname(who.name)} takes ${surname(out.name)}’s seat?`, '',
    btn('Yes', () => on.seat(who.id, out.id), { class: 'brass', 'data-yes': true }),
    btn('No', () => pick(null), { class: 'iron', 'data-no': true }));
  const tapChair = (p: Person | undefined) => {
    const ready = offers.filter(free);
    const who = offers.find((o) => o.id === picked) ?? (ready.length === 1 ? ready[0] : undefined);
    if (p && full && who) ask(who, p);
    else if (p) tell(`${p.name}, ${p.role}`, `${p.gift}${full && offers.length ? ' Tap an offer below to give up this chair.' : ''}`);
    else tell('A free chair', offers.length ? 'Tap an offer to seat them.' : 'Nobody is waiting for it yet.');
  };
  for (let i = 0; i < CHAIRS; i++) {
    const p = sitting[i];
    round.append(btn(p
      ? [portrait(p.id), h('b', {}, p.name), h('span', {}, where(g, p))]
      : [h('i', { class: 'k-empty' }, '+'), h('b', {}, 'Free chair')], () => tapChair(p),
    { class: `k-chair k-chair${i}`, 'data-seat': p?.id ?? '' }));
  }
  for (const p of offers) {
    offerKeys.set(p.id, btn([
      portrait(p.id),
      h('span', {}, h('b', {}, p.name), h('span', {}, p.gift), h('small', {}, free(p) ? `In ${where(g, p)}` : 'Held by the Crown')),
    ], () => {
      if (!free(p)) tell(p.name, 'The Crown holds him. He can sit when he is free.');
      else if (!full) on.seat(p.id, null);
      else pick(picked === p.id ? null : p);
    }, { class: `k-offer wood${free(p) ? '' : ' no'}`, 'data-seat': p.id, 'aria-pressed': 'false' }));
  }
  rest();
  return sheet({
    cls: 'k-tablesheet', close: on.close, head: heading('Your table', 'You may change who sits once a season.'),
    body: [round, told,
      offers.length ? h('h2', {}, 'Offering to join') : null,
      ...offerKeys.values()],
    keys: [closeKey(on.close)],
  });
};
