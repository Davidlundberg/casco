/** One place: what it is, who holds it, what can be done about it. Also the list of trade routes. */
import type { PlaceAct, PlaceId } from '../types';
import { btn, h } from '../../ui/dom';
import { art } from './icons';
import { costRow, shortWords } from './words';
import { HOLDER } from './engrave';
import type { Ctx } from './ctx';

/** these send someone off: the sheet gets out of the way */
const LEAVES: PlaceAct['id'][] = ['go', 'attack', 'garrison', 'mount', 'trade-bold'];

export function placeSheet(ctx: Ctx, id: PlaceId, away: () => void, changed: () => void) {
  const found = () => ctx.g.places.find((p) => p.id === id);
  const first = found();
  if (!first) { ctx.toast('Nothing is known of that place yet.'); return; }
  const who = ctx.sel?.kind === 'company' ? ctx.sel.id : undefined;
  const picture = h('canvas', { width: 640, height: 300, 'aria-hidden': 'true' });
  ctx.view.portrait(picture, id, ctx.g.age);
  const body = h('div', { class: 'r-body' });

  function act(a: PlaceAct) {
    if (!a.can.ok) { ctx.toast((/^Not enough/.test(a.can.why) && shortWords(ctx.sim, ctx.g, a.cost)) || a.can.why || 'Not just now.', 'bad'); return; }
    const said = ctx.sim.placeDo(ctx.g, id, a.id, who);
    if (said === null) { ctx.toast('That cannot be done just now.', 'bad'); return; }
    if (LEAVES.includes(a.id)) { close(); away(); ctx.view.look(found()!, undefined, false); }
    else { draw(); changed(); }
    ctx.toast(said, 'good');
    ctx.refresh();
  }

  function draw() {
    const p = found()!;
    const g = ctx.g;
    const nation = g.nations.find((n) => n.id === id);
    const parts: (HTMLElement | null)[] = [
      h('div', { class: 'r-placetop' }, h('h2', {}, p.name), btn(art('close'), () => close(), { class: 'r-x', 'aria-label': 'Close' })),
      h('p', {}, p.about),
      h('p', { class: 'r-held' }, h('i', { class: 'r-holder', 'data-holder': p.holder }),
        `Held by: ${HOLDER[p.holder]}.${p.maxMen ? ` Men on the walls: ${p.men}.` : ''}${p.maxHp ? ` Walls: ${Math.round((p.hp / p.maxHp) * 100)} in 100.` : ''}`),
      p.prize && !p.taken ? h('p', {}, `To be had: ${p.prize}`) : null,
      nation ? h('p', {}, h('strong', {}, `${nation.name}: ${nation.mood}${nation.allied ? ', allied' : ''}. `), nation.wants) : null,
      g.spy.at === id && g.spy.report ? h('p', { class: 'r-report' }, h('strong', {}, 'Your spy: '), g.spy.report) : null,
      ...ctx.sim.placeActs(g, id).map((a) => btn(
        [h('span', { class: 'r-actname' }, h('strong', {}, a.label), Object.keys(a.cost).length ? costRow(g, a.cost) : null), h('span', {}, a.says), a.can.ok ? null : h('em', {}, a.can.why)],
        () => act(a), { class: 'key wood r-choice r-act', 'data-act': a.id, 'aria-disabled': String(!a.can.ok) })),
      btn('Look there', () => { close(); away(); ctx.view.look(p, undefined, true); }, { class: 'key brass r-lookthere' }),
    ];
    body.replaceChildren(...parts.filter((e) => e !== null));
  }

  const close = ctx.modals.show(first.name, [body], 'r-sheet r-placecard', h('div', { class: 'r-art r-agehead r-placeart' }, picture));
  const scrim = ctx.modals.el.lastElementChild!;
  scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
  draw();
}

export function routesSheet(ctx: Ctx) {
  const body = h('div', { class: 'r-body' });
  const draw = () => {
    const g = ctx.g;
    body.replaceChildren(
      h('h2', {}, 'Trade routes'),
      ...(g.routes.length ? g.routes.map((r) => {
        const name = g.places.find((p) => p.id === r.to)?.name ?? r.to;
        return h('div', { class: 'r-route' },
          h('p', {}, h('strong', {}, name), ` by ${r.by}. Goods brought home so far: ${Math.floor(r.earned)}. ${r.safe ? 'The way is safe.' : 'The way is not safe.'}`),
          btn('Stop', () => { ctx.toast(ctx.sim.placeDo(g, r.to, 'stoptrade') ?? 'It cannot be stopped just now.'); draw(); }, { class: 'key iron', 'aria-label': `Stop the route to ${name}` }));
      }) : [h('p', { class: 'r-center' }, 'None yet. Open the map and pick a partner.')]),
      btn('Open the map', () => { close(); ctx.openChart(); }, { class: 'key wood' }),
      btn('Done', () => close(), { class: 'key brass' }),
    );
  };
  draw();
  const close = ctx.modals.show('Trade routes', [body], 'r-sheet r-plain');
}
