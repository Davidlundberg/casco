/** The smithy's studies, shown as what they are: pairs, where taking one closes the other. */
import type { Tech } from '../types';
import { btn, h } from '../../ui/dom';
import { costRow, shortWords } from './words';
import type { Ctx } from './ctx';

/** `closes` is on its way into the contract */
type Paired = Tech & { closes?: string };
const closed = (ctx: Ctx, t: Tech) => ctx.sim.techCan(ctx.g, t.id).why.startsWith('Closed');

/** what may still be chosen in this age, partners side by side */
export function choices(ctx: Ctx): Paired[][] {
  const g = ctx.g;
  const all = ctx.sim.TECH as Paired[];
  const open = all.filter((t) => t.age <= g.age && !g.tech.includes(t.id) && g.study?.id !== t.id && !closed(ctx, t));
  const seen = new Set<string>();
  const out: Paired[][] = [];
  for (const t of open) {
    if (seen.has(t.id)) continue;
    const other = open.find((q) => q.id === t.closes);
    const pair = other ? [t, other] : [t];
    for (const q of pair) seen.add(q.id);
    out.push(pair);
  }
  return out;
}

export function studySheet(ctx: Ctx) {
  const body = h('div', { class: 'r-body' });
  const key = (t: Paired) => {
    const can = ctx.sim.techCan(ctx.g, t.id);
    return btn([h('strong', {}, t.name), h('span', {}, t.does), costRow(ctx.g, t.cost), can.ok ? null : h('em', {}, can.why)], () => {
      const r = ctx.sim.study(ctx.g, t.id);
      ctx.toast(r.ok ? `${t.name}: ${t.does}` : (/^Not enough/.test(r.why) && shortWords(ctx.sim, ctx.g, t.cost)) || r.why, r.ok ? 'good' : 'bad');
      if (r.ok) { close(); ctx.refresh(); }
    }, { class: 'key wood r-choice r-act', 'data-tech': t.id, 'aria-disabled': String(!can.ok) });
  };
  const g = ctx.g;
  // deeds are not bought: each is earned, and lasts the game
  const deedList = () => {
    const list = ctx.sim.deeds?.(g) ?? [];
    return list.length ? [h('p', { class: 'r-label2' }, 'Deeds'), h('ul', { class: 'r-next-list' }, ...list.map((d) => h('li', {}, h('strong', {}, d.got ? `${d.name} (yours)` : d.name), h('span', {}, d.got ? d.does : `${d.does} ${d.how}`))))] : [];
  };
  const done = ctx.sim.TECH.filter((t) => g.tech.includes(t.id)).map((t) => t.name);
  const pairs = choices(ctx);
  body.replaceChildren(
    h('h2', {}, 'Studies'),
    ...(pairs.length ? pairs.map((pair) => h('section', { class: 'r-pair' },
      pair.length > 1 ? h('p', { class: 'r-label2' }, 'One or the other') : null, ...pair.map(key)))
      : [h('p', { class: 'r-center' }, 'Nothing more to study just now.')]),
    ...(done.length ? [h('p', { class: 'r-center' }, `Done: ${done.join(', ')}.`)] : []),
    ...deedList(),
    btn('Close', () => close(), { class: 'key brass' }),
  );
  const close = ctx.modals.show('Studies', [body], 'r-sheet r-plain');
}
