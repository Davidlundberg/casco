import { btn, h } from './dom';
import { painting } from './art';
import { icon } from './icons';
import type { Ctx } from './ctx';
import type { Modals } from './modal';

export function showMuster(ctx: Ctx, modals: Modals, onPlace: () => void) {
  const r = ctx.sim.readiness(ctx.s);
  const close = modals.show('Call the muster', [
    h('h2', {}, 'Call the muster'),
    h('ul', { class: 'needs' }, ...r.needs.map((n) => h('li', { class: n.done ? 'done' : '' }, icon(n.done ? 'tick' : 'todo'),
      h('span', {}, n.text, h('span', { class: 'sr' }, n.done ? ' (done)' : ' (not yet)'))))),
    h('p', {}, 'Expected raid: ', h('strong', {}, r.raid)),
    h('p', { class: 'dateline' }, 'Every season you wait the town grows richer and the raid larger.'),
    h('div', { class: 'row' },
      btn('Not yet', () => close(), { class: 'key iron' }),
      btn('Place the companies', () => { if (!r.ok) { ctx.toast('The list above is not finished.'); return; } close(); onPlace(); },
        { class: `key ${r.ok ? 'brass' : 'iron'}`, 'aria-disabled': r.ok ? 'false' : 'true' })),
  ]);
}

export function showEvent(ctx: Ctx, modals: Modals, onDone: () => void) {
  const id = ctx.s.pendingEvent!;
  const e = ctx.sim.EVENTS[id];
  if (!e) { ctx.s.pendingEvent = null; return; }
  const body = h('div', {});
  const close = modals.show(e.title, [body], 'event', painting(id));
  body.append(
    h('p', { class: 'dateline' }, e.date), h('h2', {}, e.title), h('p', {}, e.body),
    h('div', { class: 'col choices' }, ...e.choices.map((c, i) => btn(
      [h('strong', {}, c.label), h('span', {}, c.effectText)],
      () => {
        ctx.sim.choose(ctx.s, i as 0 | 1);
        ctx.save();
        body.replaceChildren(h('h2', {}, e.title), h('p', {}, c.result),
          btn('Carry on', () => { close(); onDone(); }, { class: 'key brass' }));
      }, { class: 'key wood choice' }))));
}
