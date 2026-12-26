/** The standing furniture: stores plaque, pause, goal ribbon, age medallion, small map and round keys. */
import type { Store } from '../types';
import { btn, h, setAttr, setText } from '../../ui/dom';
import { art, type Art } from './icons';
import { NAME, STORES, storesAt, yearOf, type Hinted } from './words';
import type { Ctx } from './ctx';

export function roundKey(word: string, icon: Art, onclick: () => void, cls = '') {
  const badge = h('span', { class: 'r-badge brass', hidden: true, 'aria-hidden': 'true' });
  const el = btn([h('span', { class: 'medal' }, art(icon), badge), h('span', { class: 'r-tag' }, word)], onclick, { class: `r-key ${cls}`, 'aria-label': word });
  return { el, badge };
}

export interface Hud {
  top: HTMLElement; bottom: HTMLElement;
  plaque: Record<Store, HTMLElement>; ribbon: HTMLElement; map: HTMLCanvasElement; pauseKey: HTMLElement;
  update(o: { paused: boolean; speed: number; idle: number; bell: boolean; danger: boolean; panel: boolean }): void;
}

export function createHud(ctx: Ctx, on: { pause(): void; goal(): void; also(): void; map(fx: number, fy: number): void; bigMap(): void; spy(): void; idle(): void; bell(): void }): Hud {
  const cells = STORES.map((s) => {
    const amount = h('span', { class: 'r-amount' });
    const hands = h('span', { class: 'r-hands-n' });
    const el = btn([art(s), h('span', { class: 'r-two' }, amount, h('span', { class: 'r-hands' }, art('person'), hands))], () => ctx.openStore(s), { class: 'r-cell', 'data-store': s });
    return { s, amount, hands, el };
  });
  const popNow = h('span', { class: 'r-amount' });
  const popMax = h('span', { class: 'r-hands-n' });
  const pop = btn([art('person'), h('span', { class: 'r-two' }, popNow, popMax)], () => {
    const p = ctx.sim.pop(ctx.g);
    ctx.toast(p.now >= p.max ? 'No room for more people. Build a house.' : `${p.now} people, room for ${p.max}. A house adds 5.`);
  }, { class: 'r-cell r-pop' });
  const plaque = h('div', { class: 'r-plaque wood nails' }, ...cells.map((c) => c.el), pop);
  const pauseKey = btn([], on.pause, { class: 'r-pausekey medal' });
  const goalText = h('span', { class: 'r-goaltext' });
  const ribbon = btn([art('resolve'), goalText, art('go')], on.goal, { class: 'r-ribbon linen' });
  const year = h('span', { class: 'r-roman' });
  const age = btn([art('resolve'), year], () => ctx.openAge(), { class: 'r-age medal' });
  const spy = btn('', () => on.spy(), { class: 'r-spy wood', hidden: true });
  const also = btn('', () => on.also(), { class: 'r-also linen', hidden: true });
  const top = h('div', { class: 'r-top' }, h('div', { class: 'r-toprow' }, plaque), h('div', { class: 'r-toprow' }, ribbon, age, pauseKey), h('div', { class: 'r-toprow' }, spy, also));

  const map = h('canvas', { width: 192, height: 192, class: 'r-mapcanvas' });
  const mapBox = btn([map, h('span', { class: 'r-tag r-maptag' }, 'Map')], () => { /* handled by pointer events */ }, { class: 'r-map wood', 'aria-label': 'Small map. Tap for the whole map, drag to look about' });
  let from: { x: number; y: number } | null = null;
  let dragged = false;
  const go = (e: PointerEvent) => {
    const r = map.getBoundingClientRect();
    on.map(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
  };
  mapBox.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; dragged = false; try { mapBox.setPointerCapture(e.pointerId); } catch { /* synthetic */ } });
  mapBox.addEventListener('pointermove', (e) => {
    if (!from) return;
    dragged ||= Math.hypot(e.clientX - from.x, e.clientY - from.y) > 10;
    if (dragged) go(e);
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) mapBox.addEventListener(t, () => { from = null; });
  // on click, not on release: the chart must not be there yet when the tap's click lands
  mapBox.addEventListener('click', () => { if (!dragged) on.bigMap(); dragged = false; });

  const build = roundKey('Build', 'build', () => ctx.openTray(), 'r-build');
  const idle = roundKey('Idle', 'person', on.idle);
  const bell = roundKey('Bell', 'bell', on.bell, 'r-bell');
  const keys = h('div', { class: 'r-keys' }, bell.el, idle.el, build.el);
  const bottom = h('div', { class: 'r-bottom' }, mapBox, keys);

  let shownPause = '';
  return {
    top, bottom, map, ribbon, pauseKey,
    plaque: Object.fromEntries(cells.map((c) => [c.s, c.el])) as unknown as Record<Store, HTMLElement>,
    update(o) {
      const { g, sim } = ctx;
      const w = sim.workers(g);
      const shown = storesAt(g.age);
      plaque.classList.toggle('five', shown.length > 3);
      for (const c of cells) {
        c.el.hidden = !shown.includes(c.s);
        setText(c.amount, String(Math.floor(g.stores[c.s])));
        setText(c.hands, String(w[c.s]));
        setAttr(c.el, 'aria-label', `${NAME[c.s]} ${Math.floor(g.stores[c.s])}, ${w[c.s]} working. Change workers`);
      }
      const p = sim.pop(g);
      setText(popNow, String(p.now));
      setText(popMax, `of ${p.max}`);
      pop.classList.toggle('full', p.now >= p.max);
      setAttr(pop, 'aria-label', `People ${p.now} of ${p.max}`);
      const key = `${o.paused}-${o.speed}`;
      if (key !== shownPause) {
        shownPause = key;
        pauseKey.replaceChildren(art(o.paused ? 'play' : 'pause'), ...(o.speed === 2 ? [h('span', { class: 'r-badge brass' }, '2x')] : []));
        setAttr(pauseKey, 'aria-label', o.paused ? 'Paused. Go on' : `Pause. Speed ${o.speed}x`);
      }
      const goal = sim.goal(g);
      const text = goal?.text ?? 'Hold the town.';
      if (goalText.textContent !== text) { setText(goalText, text); setAttr(ribbon, 'aria-label', `Goal: ${text}`); }
      const hint = (goal as Hinted | null)?.also;
      also.hidden = !hint;
      if (hint && also.textContent !== `Also: ${hint.text}`) setText(also, `Also: ${hint.text}`);
      // the year of the chapter in hand, else of the last one finished
      const chapters = sim.chapters(g);
      const now = chapters.find((c) => c.open && !c.done) ?? chapters.filter((c) => c.done).pop();
      const anno = /\d{4}/.exec(now?.date ?? '')?.[0] ?? String(yearOf(g.age));
      setText(year, anno);
      setAttr(age, 'aria-label', `The year ${anno}. ${g.advancing ? 'Advancing' : 'What comes next'}`);
      age.classList.toggle('busy', !!g.advancing);
      const info = g.age < 4 ? sim.advanceInfo(g) : null;
      const s = g.spy;
      spy.hidden = s.state !== 'away' && s.state !== 'caught';
      if (!spy.hidden) {
        const words = `Spy ${s.state === 'caught' ? 'caught' : 'away'}: ${Math.ceil(s.left)} s`;
        setText(spy, words); setAttr(spy, 'aria-label', words);
      }
      age.classList.toggle('ready', !!info?.can.ok && !g.advancing);
      idle.el.hidden = !o.idle || o.panel;
      idle.badge.hidden = false;
      setText(idle.badge, String(o.idle));
      setAttr(idle.el, 'aria-label', `${o.idle} idle. Find one`);
      bell.el.hidden = !(o.danger || g.bell);
      bell.el.classList.toggle('on', g.bell);
      setAttr(bell.el, 'aria-label', g.bell ? 'Ring again: back to work' : 'Ring the bell: villagers take shelter');
      build.el.hidden = o.panel;
      build.el.classList.toggle('lead', goal?.lead?.open === 'build' || hint?.lead?.open === 'build');
      mapBox.hidden = o.panel;
      mapBox.classList.toggle('danger', o.danger);
    },
  };
}
