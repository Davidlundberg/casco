import type { BuildingType, Cost, Level } from '../types';
import { btn, h } from './dom';
import { icon, type IconName } from './icons';
import { duration, shortfall, costText, RES } from './words';
import type { Ctx } from './ctx';
import type { Modals } from './modal';

export interface Sheet {
  el: HTMLElement;
  open(target: string): void;
  close(): void;
  update(dt: number): void;
}
interface Act { verb: string; label: string; ok: boolean; why: string; style: 'brass' | 'iron'; run(): void }
interface Choice {
  key: string; name: string; art: { type: BuildingType; level: Level } | IconName;
  effect: string; history: string; cost: Cost | null; time: number; poor: boolean; acts: Act[];
}

/** Picture of the real model, or a drawn stand-in until the world can render one. */
function picture(ctx: Ctx, art: Choice['art'], px: number): HTMLElement {
  if (typeof art !== 'string') {
    const url = ctx.world.thumb(art.type, art.level, px);
    if (url) return h('img', { src: url, alt: '' });
  }
  return h('span', { class: 'placeholder' }, icon(typeof art === 'string' ? art : 'storage'));
}

const same = (a: Element, b: Element) => a.tagName === b.tagName && a.childNodes.length === b.childNodes.length
  && a.attributes.length === b.attributes.length && [...b.attributes].every((x) => a.getAttribute(x.name) === x.value);
/** Update in place so a button never moves from under a finger while numbers tick. */
function patch(a: Element, b: Element) {
  if (!same(a, b)) { a.replaceWith(b); return; }
  [...b.childNodes].forEach((child, i) => {
    const old = a.childNodes[i]!;
    if (child instanceof Element && old instanceof Element) patch(old, child);
    else if (child.nodeType === Node.TEXT_NODE && old.nodeType === Node.TEXT_NODE) { if (old.textContent !== child.textContent) old.textContent = child.textContent; }
    else old.replaceWith(child);
  });
}

/** Tray of picture tiles along the bottom for one plot or the stockade. */
export function createSheet(ctx: Ctx, modals: Modals): Sheet {
  const el = h('section', { class: 'tray wood nails', 'aria-label': 'Building', hidden: true });
  let target: string | null = null;
  let picked = '';
  let history = false;
  let signature = '';
  let clock = 0;
  let framed = 0;
  let pressed: { x: number; y: number } | null = null;
  const closeBtn = btn(icon('close'), () => api.close(), { class: 'close medal', 'aria-label': 'Close' });

  el.addEventListener('pointerdown', (e) => { pressed = { x: e.clientX, y: e.clientY }; });
  el.addEventListener('pointerup', (e) => {
    if (pressed && e.clientY - pressed.y > 60 && Math.abs(e.clientX - pressed.x) < 60) api.close();
    pressed = null;
  });
  el.addEventListener('pointercancel', () => { pressed = null; });

  const act = (fn: () => boolean, fail: string) => {
    if (fn()) { ctx.save(); picked = ''; } else ctx.toast(fail);
    render(true);
  };

  function choices(): Choice[] {
    const { sim, s } = ctx;
    const short = (c: Cost) => shortfall(sim, s, c);
    if (target === 'stockade') {
      const info = sim.stockadeInfo(s);
      const { level, progress } = s.stockade;
      const raising = level > 0 && progress < 1;
      const names = ['Stockade', 'Gate and flankers'];
      const next: 1 | 2 = info?.level ?? 2;
      return [{
        key: `wall${next}`, name: names[next - 1]!, art: 'cover',
        effect: raising ? `Being raised, ${Math.floor(progress * 100)}% done.` : !info ? 'As strong as this age can make it.'
          : next === 1 ? 'Slows raiders who get through, and covers the rear line. The muster needs it.' : 'Better cover, and less harm from a breach.',
        history: '', cost: raising || !info ? null : info.cost, time: next === 1 ? 25 : 30, poor: !!info && !info.ok,
        acts: raising || !info ? [] : [{ verb: 'Build', label: `Build ${names[next - 1]}`, ok: info.ok, why: short(info.cost) || info.why || '', style: 'brass', run: () => act(() => sim.raiseStockade(s), 'The stockade cannot be raised yet.') }],
      }];
    }
    const plot = s.plots.find((p) => p.id === target)!;
    const bd = plot.building;
    if (!bd) {
      return sim.options(s, plot.id)
        .filter((o) => s.plots.filter((p) => p.building?.type === o.type).length < sim.BUILDINGS[o.type].max)
        .map((o) => {
          const def = sim.BUILDINGS[o.type]; const lv = def.levels[1];
          return {
            key: o.type, name: lv.name, art: { type: o.type, level: 1 }, effect: lv.effect, history: def.blurb, cost: o.cost, time: lv.buildSeconds, poor: !o.ok,
            acts: [{ verb: 'Build', label: `Build ${lv.name}`, ok: o.ok, why: short(o.cost) || o.why || '', style: 'brass', run: () => act(() => sim.build(s, plot.id, o.type), 'That cannot be built here yet.') }],
          } satisfies Choice;
        });
    }
    const def = sim.BUILDINGS[bd.type];
    const now = def.levels[bd.level];
    const spent = RES.map((r) => [r, Math.floor(((def.levels[1].cost[r] ?? 0) + (bd.level === 2 ? def.levels[2].cost[r] ?? 0 : 0)) / (bd.damaged ? 4 : 2))] as const);
    const refund = costText(Object.fromEntries(spent.filter(([, n]) => n)));
    const pull: Act = {
      verb: 'Pull down', label: `Pull down ${now.name}`, ok: true, why: '', style: 'iron',
      run: () => modals.confirm(`Pull down the ${now.name.toLowerCase()}?`, `You get back ${refund}. The plot is freed.`, 'Pull down',
        () => act(() => sim.pullDown(s, plot.id), bd.type === 'homestead' ? 'The village keeps at least one house.' : 'It cannot be pulled down.')),
    };
    const current: Choice = {
      key: 'now', name: now.name, art: { type: bd.type, level: bd.level },
      effect: bd.damaged ? 'Burned. It earns nothing until repaired.' : bd.progress < 1 ? `Being built, ${Math.floor(bd.progress * 100)}% done.` : now.effect,
      history: def.blurb, cost: null, time: 0, poor: false, acts: [pull],
    };
    if (bd.damaged) {
      const price = ctx.repairCost?.(bd.type, bd.level) ?? null;
      const why = price ? short(price) : '';
      current.cost = price;
      current.acts = [{ verb: 'Repair', label: `Repair ${now.name}`, ok: !why, why, style: 'brass', run: () => act(() => sim.repair(s, plot.id), why || 'Not enough in store to repair it yet.') }, pull];
      return [current];
    }
    const up = bd.progress < 1 ? null : sim.upgradeInfo(s, plot.id);
    if (!up) return [current];
    const next = def.levels[(bd.level + 1) as Level];
    return [current, {
      key: 'next', name: next.name, art: { type: bd.type, level: (bd.level + 1) as Level }, effect: next.effect, history: def.blurb, cost: up.cost, time: next.buildSeconds, poor: !up.ok,
      acts: [{ verb: 'Upgrade', label: `Upgrade to ${next.name}`, ok: up.ok, why: short(up.cost) || up.why || '', style: 'brass', run: () => act(() => sim.upgrade(s, plot.id), 'It cannot be upgraded yet.') }],
    }];
  }

  function costs(c: Choice): HTMLElement | null {
    if (!c.cost) return null;
    const { sim, s } = ctx;
    const inc = sim.income(s);
    const lack = RES.filter((r) => (c.cost![r] ?? 0) > s.res[r] + 1e-6);
    let wait = '';
    if (lack.some((r) => c.cost![r]! > sim.capacity(s))) wait = 'stores too small';
    else if (lack.some((r) => inc[r] <= 0)) wait = 'none coming in';
    else if (lack.length) wait = `in about ${duration(Math.max(...lack.map((r) => ((c.cost![r]! - s.res[r]) / inc[r]) * 60)))}`;
    return h('p', { class: 'costs' },
      ...RES.filter((r) => c.cost![r]).map((r) => h('span', { class: lack.includes(r) ? 'short' : '', 'aria-label': `${c.cost![r]} ${r}` }, icon(r), String(c.cost![r]))),
      lack.length ? h('span', { class: 'wait' }, wait) : c.time ? h('span', { class: 'wait' }, `takes ${duration(c.time)}`) : null);
  }

  function render(force = false) {
    if (!target) return;
    const list = choices();
    if (!list.some((c) => c.key === picked)) picked = (list.find((c) => c.key === 'next') ?? list[0])?.key ?? '';
    const c = list.find((x) => x.key === picked);
    const sig = JSON.stringify([target, picked, history, list.map((x) => [x.key, x.effect, x.poor, x.acts.map((a) => [a.ok, a.why])]), c && costs(c)?.textContent]);
    if (!force && sig === signature) return;
    signature = sig;
    const scroll = el.querySelector('.tiles')?.scrollLeft ?? 0;
    const tiles = h('div', { class: 'tiles', role: 'group', 'aria-label': 'Choose' }, ...list.map((x) =>
      btn([picture(ctx, x.art, Math.round((window.innerHeight <= 700 ? 94 : 120) * Math.min(2, window.devicePixelRatio || 1))), h('span', { class: 'name' }, x.name)], () => { picked = x.key; history = false; render(true); },
        { class: `tile${x.poor ? ' poor' : ''}`, 'aria-pressed': String(x.key === picked), 'aria-label': x.name, 'data-choice': x.key })));
    const detail = c
      ? h('div', { class: 'detail linen' },
        h('div', { class: 'head' }, h('h3', {}, c.name),
          c.history ? btn(icon('info'), () => { history = !history; render(true); }, { 'aria-label': 'History', 'aria-pressed': String(history) }) : null),
        h('p', { class: `effect${history ? ' history' : ''}` }, history ? c.history : c.effect),
        costs(c),
        h('div', { class: 'acts' }, ...c.acts.map((a) => btn(a.verb, () => (a.ok ? a.run() : ctx.toast(a.why || 'Not possible yet.')),
          { class: `key ${a.style}`, 'aria-disabled': a.ok ? 'false' : 'true', 'aria-label': a.label }))))
      : h('div', { class: 'detail linen' }, h('p', { class: 'effect' }, 'Everything for this ground is already built.'));
    const [oldTiles, , oldDetail] = el.children;
    // an action or a choice rebuilds; the clock only patches
    if (force || !oldTiles || !oldDetail) {
      el.replaceChildren(tiles, closeBtn, detail);
      tiles.scrollLeft = scroll;
    } else {
      patch(oldTiles, tiles);
      patch(oldDetail, detail);
    }
  }

  /** the world frames the plot above the tray; only plots can be framed */
  function frame() {
    if (!target || target === 'stockade') return;
    const cover = el.offsetHeight;
    if (Math.abs(cover - framed) > 12) { framed = cover; ctx.world.focus(target, cover); }
  }

  const api: Sheet = {
    el,
    open(t) {
      target = t; picked = ''; history = false; el.hidden = false; el.dataset.target = t;
      el.parentElement?.classList.add('tray-open');
      framed = 0;
      render(true);
      if (t === 'stockade') { ctx.world.focus(null); ctx.world.select(t); } else frame();
    },
    close() {
      if (!target) return;
      target = null; el.hidden = true; pressed = null;
      el.parentElement?.classList.remove('tray-open');
      ctx.world.focus(null); ctx.world.select(null);
    },
    update(dt) {
      if (!target) return;
      clock += dt;
      if (clock > 0.25 && !pressed) { clock = 0; render(); }
      frame();
    },
  };
  return api;
}
