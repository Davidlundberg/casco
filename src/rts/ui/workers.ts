/** Work by numbers: minus, count, plus for one store, and where new villagers go. */
import type { Goal, Store } from '../types';
import { btn, h, setAttr, setText } from '../../ui/dom';
import { art } from './icons';
import { NAME, SOURCE } from './words';
import type { Ctx } from './ctx';

export function createWorkers(ctx: Ctx) {
  let store: Store = 'timber';
  const title = h('h2', {});
  const count = h('span', { class: 'r-bignum', role: 'status' });
  const source = h('p', { class: 'r-source' });
  const shift = (by: 1 | -1) => {
    const { sim, g } = ctx;
    if (!sim.shift(g, store, by)) {
      const coinless = store === 'coin' && by > 0 && !g.buildings.some((b) => (b.type === 'wharf' || b.type === 'post' || b.type === 'market') && b.built >= 1);
      ctx.toast(coinless ? 'Nowhere to trade yet. Build a wharf or a trading post.'
        : by < 0 ? `Nobody is on ${store}.` : store === 'coin' ? 'The trading places are full, or nobody can be spared.' : store === 'powder' && by > 0 ? 'Powder needs a powder mill, and someone to spare.' : 'Nobody can be spared.', 'bad');
    }
    ctx.refresh();
  };
  const minus = btn(art('minus'), () => shift(-1), { class: 'r-step medal', 'aria-label': 'One fewer' });
  const plus = btn(art('plus'), () => shift(1), { class: 'r-step medal', 'aria-label': 'One more' });
  const rallies = (['auto', 'food', 'timber', 'coin'] as const).map((to) => {
    const el = btn(to === 'auto' ? 'Auto' : NAME[to], () => {
      ctx.sim.setRally(ctx.g, to);
      ctx.toast(to === 'auto' ? 'New villagers go where stores are thinnest.' : `New villagers will go to ${to}.`);
      ctx.refresh();
    }, { class: 'key iron r-rally', 'data-to': to });
    return { to, el };
  });
  const close = btn(art('close'), () => hide(), { class: 'r-x', 'aria-label': 'Close' });
  const el = h('section', { class: 'r-strip wood nails', hidden: true, 'aria-label': 'Workers' },
    h('div', { class: 'r-striphead' }, title, close),
    h('div', { class: 'r-stepper' }, minus, count, plus),
    source,
    h('p', { class: 'r-label' }, 'New villagers go to'),
    h('div', { class: 'r-rallies' }, ...rallies.map((r) => r.el)));
  function hide() { el.hidden = true; }
  function update() {
    if (el.hidden) return;
    const n = ctx.sim.workers(ctx.g)[store];
    const goal = ctx.sim.goal(ctx.g) as (Goal & { also?: Goal | null }) | null;
    plus.classList.toggle('lead', [goal, goal?.also].some((q) => q?.lead?.open === 'workers' && q.lead.store === store));
    setText(title, store === 'coin' ? 'Fishers and traders' : `${NAME[store]} workers`);
    setText(count, String(n));
    setText(source, store === 'coin' ? 'At the wharf, traders bring in coin and fishers bring food. Press plus to send one more to trade.' : SOURCE[store]);
    for (const r of rallies) setAttr(r.el, 'aria-pressed', String(ctx.g.rally === r.to));
  }
  return {
    el, update, hide,
    get open() { return !el.hidden; },
    get store() { return store; },
    show(s: Store) { store = s; el.hidden = false; update(); },
  };
}
