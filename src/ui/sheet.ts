import type { BuildingType, Cost, Level } from '../types';
import { companyMen } from '../sim/town';
import { btn, h } from './dom';
import { icon, type IconName } from './icons';
import { duration, shortfall, costText, RES } from './words';
import { shortName } from './placement';
import { buildTiles, improveTiles, type BuildTile, type ImproveTile, type Target } from './choose';
import type { Ctx } from './ctx';
import type { Modals } from './modal';

export type View = 'build' | 'improve' | 'troops' | 'plot';
export interface Sheet {
  el: HTMLElement;
  /** `pick` is a tile key; `plot` is the ground that was tapped in the world */
  open(view: View, pick?: string, plot?: string): void;
  close(): void;
  update(dt: number): void;
}
interface Act { verb: string; label: string; ok: boolean; why: string; style: 'brass' | 'iron'; run(): void }
/** a tappable line that leads to another tile */
interface Jump { title: string; note: string; label: string; to: Target | null }
interface Choice {
  key: string; name: string; /** shorter name under the picture */ short?: string; art: { type: BuildingType | 'stockade'; level: Level } | IconName;
  effect: string; history: string; cost: Cost | null; time: number; poor: boolean; acts: Act[];
  /** the ground to frame while this is picked */
  at: string | null;
  flag?: { text: string; red: boolean };
  jumps?: Jump[];
}

const TITLES: Record<View, string> = { build: 'Build', improve: 'Improve', troops: 'Troops', plot: 'This ground' };
const WALL = ['Stockade', 'Gate and flankers'] as const;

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

/** Tray of picture tiles along the bottom: build, improve, troops, or one tapped plot. */
export function createSheet(ctx: Ctx, modals: Modals): Sheet {
  const el = h('section', { class: 'tray wood nails', hidden: true });
  let view: View | null = null;
  let ground = '';
  let picked = '';
  let history = false;
  let signature = '';
  let clock = 0;
  /** tiles keep the order they opened with, so none moves away as the stores fill */
  let order: string[] = [];
  /** after something is started the camera stays on it until another tile is chosen */
  let held: string | null = null;
  let framed: { at: string | null; cover: number } = { at: null, cover: 0 };
  let shownPick: string | null = null;
  let pressed: { x: number; y: number } | null = null;
  const closeBtn = btn(icon('close'), () => api.close(), { class: 'close medal', 'aria-label': 'Close' });
  const title = h('h2', { class: 'traytag tag' });
  const tiles = () => el.querySelector<HTMLElement>('.tiles');
  const page = (dir: number) => { const t = tiles(); t?.scrollBy({ left: dir * (t.clientWidth - 90), behavior: 'smooth' }); };
  const more = [-1, 1].map((dir) => btn(icon('go'), () => page(dir),
    { class: `more medal ${dir < 0 ? 'back' : 'on'}`, 'aria-label': dir < 0 ? 'Earlier choices' : 'More choices', hidden: true }));

  el.addEventListener('pointerdown', (e) => { pressed = { x: e.clientX, y: e.clientY }; });
  el.addEventListener('pointerup', (e) => {
    if (pressed && e.clientY - pressed.y > 60 && Math.abs(e.clientX - pressed.x) < 60) api.close();
    pressed = null;
  });
  el.addEventListener('pointercancel', () => { pressed = null; });

  // Pictures of the real models are rendered one a frame, so a full tray opens at once.
  const pictures = new Map<string, string>();
  const wanted = new Map<string, { type: BuildingType | 'stockade'; level: Level; px: number }>();
  function picture(art: Choice['art']): HTMLElement {
    if (typeof art === 'string') return h('span', { class: 'placeholder' }, icon(art));
    const px = Math.round((window.innerHeight <= 700 ? 94 : 116) * Math.min(2, window.devicePixelRatio || 1));
    const key = `${art.type}${art.level}:${px}`;
    const url = pictures.get(key);
    if (url) return h('img', { src: url, alt: '' });
    if (url === undefined) wanted.set(key, { ...art, px });
    return h('span', { class: 'placeholder' }, url === '' ? icon('storage') : null);
  }
  function drawOne() {
    const next = wanted.entries().next().value;
    if (!next) return;
    const [key, { type, level, px }] = next;
    wanted.delete(key);
    pictures.set(key, ctx.world.thumb(type, level, px));
    render();
  }

  /** a second tap must not press what the closing tray uncovers */
  let quietUntil = 0;
  addEventListener('click', (e) => { if (performance.now() < quietUntil) { e.stopPropagation(); e.preventDefault(); } }, true);
  /** run an action; on success say so */
  function act(fn: () => boolean, done: string, fail: string, at: string | null) {
    if (fn()) {
      ctx.save(); ctx.toast(done);
      held = at;
      order = [];
    } else ctx.toast(fail);
    render(true);
  }
  /** Never refuses for want of stores: what cannot be paid for yet is ordered, and starts by itself. */
  function workAct(verb: string, name: string, at: string, type: BuildingType | null, info: { ok: boolean; cost: Cost; why?: string }): Act {
    const { sim, s } = ctx;
    if (s.orders?.some((o) => o.at === at && o.type === type)) {
      return { verb: 'Cancel', label: `Cancel ${name}`, ok: true, why: '', style: 'iron', run: () => { sim.cancelWork(s, at); ctx.save(); ctx.toast(`${name} called off.`); render(true); } };
    }
    const poor = !!short(info.cost);
    return {
      verb, label: `${verb === 'Upgrade' ? 'Upgrade to' : 'Build'} ${name}`, ok: info.ok || poor, why: info.why ?? '', style: 'brass',
      run: () => {
        const got = sim.orderWork(s, { at, type });
        if (!got) { ctx.toast(info.why || 'That cannot be built here yet.'); render(true); return; }
        started();
        if (ctx.speed === 0) ctx.setSpeed(1); // work was asked for, so time must run
        ctx.save();
        ctx.toast(got === 'started' ? `${name} started.` : `${name} ordered. Work starts as soon as the stores allow.`);
        quietUntil = performance.now() + 500;
        api.close();
      },
    };
  }
  const started = () => { if (!ctx.prefs.villageGuideDone) { ctx.prefs.villageGuideDone = true; ctx.savePrefs(); } };
  const short = (c: Cost) => shortfall(ctx.sim, ctx.s, c);

  function buildAct(type: BuildingType, plot: string, ok: boolean, cost: Cost, why?: string): Act {
    return workAct('Build', ctx.sim.BUILDINGS[type].levels[1].name, plot, type, { ok, cost, why });
  }
  function fromBuild(t: BuildTile): Choice {
    const flag = ctx.s.orders?.some((o) => o.at === t.plot && (o.type ?? 'stockade') === t.key) ? { text: 'Ordered', red: false } : t.needed ? { text: 'Needed', red: true } : undefined;
    if (t.key === 'stockade') {
      const info = ctx.sim.stockadeInfo(ctx.s)!;
      return {
        key: 'stockade', name: 'Stockade', art: { type: 'stockade', level: 1 }, at: 'stockade', flag, history: '',
        effect: 'Slows raiders and covers the rear line.', cost: info.cost, time: 25, poor: !info.ok,
        acts: [workAct('Build', 'Stockade', 'stockade', null, info)],
      };
    }
    const def = ctx.sim.BUILDINGS[t.key]; const lv = def.levels[1];
    const base = { key: t.key, name: lv.name, art: { type: t.key, level: 1 as Level }, history: def.blurb, cost: t.cost, time: lv.buildSeconds, flag, at: t.plot };
    if (!t.plot) {
      return {
        ...base, effect: 'No open ground. Pull something down.', cost: null, poor: true,
        acts: [{ verb: 'Make room', label: 'Make room: see what stands', ok: true, why: '', style: 'iron', run: () => api.open('improve') }],
      };
    }
    const o = ctx.sim.options(ctx.s, t.plot).find((x) => x.type === t.key)!;
    return { ...base, effect: lv.effect, poor: !o.ok, acts: [buildAct(t.key, t.plot, o.ok, o.cost, o.why)] };
  }

  function fromImprove(t: ImproveTile): Choice {
    const { sim, s } = ctx;
    const done = `${Math.floor(t.progress * 100)}%`;
    if (t.type === 'stockade') {
      const name = WALL[t.level - 1]!;
      const info = sim.stockadeInfo(s);
      const base = { key: t.key, name, art: { type: 'stockade' as const, level: t.level }, at: 'stockade', history: '', time: 30 };
      if (t.state === 'building') return { ...base, effect: `Being raised, ${done} done.`, cost: null, poor: false, acts: [], flag: { text: done, red: false } };
      if (t.state === 'done') return { ...base, effect: 'As strong as this age can make it.', cost: null, poor: false, acts: [] };
      return {
        ...base, effect: 'Add a gate and flankers: better cover.', cost: t.cost, poor: !t.affordable,
        acts: [workAct('Upgrade', WALL[1], 'stockade', null, info!)],
      };
    }
    const type = t.type;
    const def = sim.BUILDINGS[type];
    const now = def.levels[t.level];
    const spent = RES.map((r) => [r, Math.floor(((def.levels[1].cost[r] ?? 0) + (t.level === 2 ? def.levels[2].cost[r] ?? 0 : 0)) / (t.state === 'burned' ? 4 : 2))] as const);
    const refund = costText(Object.fromEntries(spent.filter(([, n]) => n)));
    const pull: Act = {
      verb: 'Pull down', label: `Pull down ${now.name}`, ok: true, why: '', style: 'iron',
      run: () => modals.confirm(`Pull down the ${now.name.toLowerCase()}?`, `You get back ${refund}. The ground is freed.`, 'Pull down',
        () => act(() => sim.pullDown(s, t.key), `${now.name} pulled down.`, type === 'homestead' ? 'The village keeps at least one house.' : 'It cannot be pulled down.', t.key)),
    };
    const base = { key: t.key, name: now.name, art: { type, level: t.level }, history: def.blurb, at: t.key, time: 0, cost: null as Cost | null, poor: false };
    if (t.state === 'burned') {
      const why = t.cost ? short(t.cost) : '';
      return {
        ...base, effect: 'Burned. It earns nothing until repaired.', cost: t.cost, poor: !!why, flag: { text: 'Burned', red: true },
        acts: [{ verb: 'Repair', label: `Repair ${now.name}`, ok: !why, why, style: 'brass', run: () => act(() => sim.repair(s, t.key), `${now.name} repaired.`, why || 'Not enough in store to repair it yet.', t.key) }, pull],
      };
    }
    if (t.state === 'building') return { ...base, effect: `Being built, ${done} done.`, acts: [pull], flag: { text: done, red: false } };
    if (t.state === 'done') return { ...base, effect: now.effect, acts: [pull] };
    const next = def.levels[2];
    const up = sim.upgradeInfo(s, t.key)!;
    return {
      ...base, effect: `Upgrade: ${next.effect.charAt(0).toLowerCase()}${next.effect.slice(1)}`, cost: up.cost, time: next.buildSeconds, poor: !up.ok,
      acts: [workAct('Upgrade', next.name, t.key, null, up), pull],
    };
  }

  /** what would make a company better, each leading to the tile that does it */
  function betterment(type: 'smithy' | 'muster', gain: string): Jump {
    // the muster ground is "Drill" on a key this narrow
    const titled = (name: string) => (type === 'muster' ? 'Drill' : name);
    const { sim, s } = ctx;
    const plot = s.plots.find((p) => p.building?.type === type);
    const def = sim.BUILDINGS[type];
    const b = plot?.building;
    if (!plot || !b) return { title: titled(def.name), note: gain, label: `Build ${def.name}: ${gain}`, to: { open: 'build', key: type } };
    const to: Target = { open: 'improve', key: plot.id };
    if (b.damaged) return { title: titled(def.levels[b.level].name), note: 'repair it', label: `Repair ${def.levels[b.level].name}`, to };
    if (b.progress < 1) return { title: titled(def.levels[b.level].name), note: `${Math.floor(b.progress * 100)}% done`, label: `${def.levels[b.level].name}, being built`, to };
    if (b.level === 2) return { title: titled(def.levels[2].name), note: 'done', label: `${def.levels[2].name}, done`, to: null };
    return { title: titled(def.levels[2].name), note: gain, label: `Improve to ${def.levels[2].name}: ${gain}`, to };
  }
  function companies(): Choice[] {
    const { sim, s } = ctx;
    const list: Choice[] = s.companies.map((c) => {
      const plot = s.plots[s.flags[`home_${c.id}`] ?? -1];
      const b = plot?.building;
      const men = companyMen(s, c.id);
      const bigger = men + (b?.level === 1 ? 5 : 0);
      const home: Jump = !plot || !b ? { title: 'House', note: 'none', label: 'No house', to: null }
        : b.damaged ? { title: 'House', note: 'repair it', label: 'Repair its house', to: { open: 'improve', key: plot.id } }
        : b.progress < 1 ? { title: 'House', note: `${Math.floor(b.progress * 100)}% done`, label: 'Its house, being enlarged', to: { open: 'improve', key: plot.id } }
        : b.level === 2 ? { title: 'Framed house', note: 'done', label: 'Framed house, done', to: null }
        : { title: 'Bigger house', note: `${bigger} men`, label: `Bigger house: ${bigger} men`, to: { open: 'improve', key: plot.id } };
      return {
        key: c.id, name: shortName(c.name), short: `${c.captain.split(' ').pop()}'s men`, art: { type: 'homestead', level: b?.level ?? 1 }, at: plot?.id ?? null, history: '',
        effect: `Captain ${c.captain}. ${men} men.`, cost: null, time: 0, poor: false, acts: [],
        flag: { text: `${men} men`, red: false },
        jumps: [home, betterment('smithy', 'truer aim'), betterment('muster', 'steadier')],
      };
    });
    const homes = s.plots.filter((p) => p.building?.type === 'homestead');
    if (list.length < 3) {
      const rising = homes.find((p) => !s.companies.some((c) => s.plots[s.flags[`home_${c.id}`] ?? -1] === p));
      const spot = buildTiles(sim, s).find((t) => t.key === 'homestead');
      list.push({
        key: 'next', name: 'New company', art: 'men', at: rising?.id ?? spot?.plot ?? null, history: '', cost: null, time: 0, poor: false,
        effect: rising ? 'A homestead is going up. Its company forms when the roof is on.' : 'Build another homestead. Each one musters a company.',
        flag: ctx.s.phase !== 'won' && homes.length < 2 ? { text: 'Needed', red: true } : undefined,
        acts: [rising
          ? { verb: 'See it', label: 'See the new homestead', ok: true, why: '', style: 'iron', run: () => api.open('improve', rising.id) }
          : { verb: 'Build', label: 'Build another homestead', ok: true, why: '', style: 'brass', run: () => api.open('build', 'homestead') }],
      });
    }
    return list;
  }

  function choices(): Choice[] {
    const { sim, s } = ctx;
    if (view === 'build') return buildTiles(sim, s).map(fromBuild);
    if (view === 'improve') return improveTiles(sim, s, ctx.repairCost).map(fromImprove);
    if (view === 'troops') return companies();
    if (s.plots.find((p) => p.id === ground)!.building) return improveTiles(sim, s, ctx.repairCost).filter((t) => t.key === ground).map(fromImprove);
    return sim.options(s, ground)
      .filter((o) => s.plots.filter((p) => p.building?.type === o.type).length < sim.BUILDINGS[o.type].max)
      .map((o) => ({ ...fromBuild({ key: o.type, plot: ground, cost: o.cost, affordable: o.ok, needed: false }), at: ground }));
  }

  function costs(c: Choice): HTMLElement | null {
    if (!c.cost) return null;
    const { sim, s } = ctx;
    const inc = sim.income(s);
    const lack = RES.filter((r) => (c.cost![r] ?? 0) > s.res[r] + 1e-6);
    let wait = '';
    if (lack.some((r) => c.cost![r]! > sim.capacity(s))) wait = 'stores too small';
    else if (lack.some((r) => inc[r] <= 0)) wait = 'none coming in';
    else if (lack.length) wait = `starts in about ${duration(Math.max(...lack.map((r) => ((c.cost![r]! - s.res[r]) / inc[r]) * 60)))}`;
    return h('p', { class: 'costs' },
      ...RES.filter((r) => c.cost![r]).map((r) => h('span', { class: lack.includes(r) ? 'short' : '', 'aria-label': `${c.cost![r]} ${r}` }, icon(r), String(c.cost![r]))),
      lack.length ? h('span', { class: 'wait' }, wait) : c.time ? h('span', { class: 'wait' }, `takes ${duration(c.time)}`) : null);
  }

  function detailOf(c: Choice | undefined): HTMLElement {
    if (!c) return h('div', { class: 'detail linen' }, h('p', { class: 'effect' }, view === 'build' ? 'Everything is built.' : 'Nothing more to do here.'));
    const info = c.history ? btn(icon('info'), () => { history = !history; render(true); }, { 'aria-label': 'History', 'aria-pressed': String(history) }) : null;
    // history takes the whole card: it is read, not acted on
    if (history) return h('div', { class: 'detail linen plain' }, h('div', { class: 'head' }, h('h3', {}, c.name), info), h('p', { class: 'effect history' }, c.history));
    return h('div', { class: `detail linen${c.jumps ? ' troop' : ''}${c.acts.length ? '' : ' plain'}` },
      h('div', { class: 'head' }, h('h3', {}, c.name), info),
      h('p', { class: 'effect' }, c.effect),
      costs(c),
      c.jumps ? h('div', { class: 'jumps' }, ...c.jumps.map((j) => {
        const inside = [h('strong', {}, j.title), h('span', {}, j.note)];
        const to = j.to;
        return to && to.open !== 'muster'
          ? btn(inside, () => api.open(to.open, to.key), { class: 'jump wood', 'aria-label': j.label })
          : h('p', { class: 'jump had', 'aria-label': j.label }, ...inside);
      })) : null,
      c.acts.length ? h('div', { class: 'acts' }, ...c.acts.map((a) => btn(a.verb, () => (a.ok ? a.run() : ctx.toast(a.why || 'Not possible yet.')),
        { class: `key ${a.style}`, 'aria-disabled': a.ok ? 'false' : 'true', 'aria-label': a.label }))) : null);
  }

  function render(force = false) {
    if (!view) return;
    const list = choices();
    if (!order.length) order = list.map((c) => c.key);
    const at = (k: string) => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
    list.sort((a, b) => at(a.key) - at(b.key));
    if (!list.some((c) => c.key === picked)) picked = list[0]?.key ?? '';
    const c = list.find((x) => x.key === picked);
    const sig = JSON.stringify([view, ground, picked, history, list.map((x) => [x.key, x.effect, x.poor, x.flag, x.at, typeof x.art === 'string' || x.art.level, x.acts.map((a) => [a.ok, a.why]), x.jumps?.map((j) => [j.title, j.note])]), c && costs(c)?.textContent, wanted.size]);
    if (!force && sig === signature) return;
    signature = sig;
    const scroll = tiles()?.scrollLeft ?? 0;
    const row = h('div', { class: 'tiles', role: 'group', 'aria-label': 'Choose' }, ...list.map((x) =>
      btn([picture(x.art), h('span', { class: 'name' }, x.short ?? x.name), x.flag ? h('span', { class: `flag${x.flag.red ? ' red' : ''}` }, x.flag.text) : null],
        () => { picked = x.key; held = null; history = false; render(true); },
        { class: `tile${x.poor ? ' poor' : ''}`, 'aria-pressed': String(x.key === picked), 'aria-label': x.flag ? `${x.name}, ${x.flag.text}` : x.name, 'data-choice': x.key })));
    const detail = detailOf(c);
    const oldRow = tiles();
    const oldDetail = el.querySelector('.detail');
    const keys = (r: Element) => [...r.children].map((x) => x.getAttribute('data-choice')).join();
    // an action or a choice rebuilds; the clock only patches
    if (force || !oldRow || !oldDetail || keys(oldRow) !== keys(row)) {
      el.replaceChildren(title, h('div', { class: 'rowwrap' }, row, ...more), closeBtn, detail);
      row.scrollLeft = scroll;
    } else {
      patch(oldRow, row);
      patch(oldDetail, detail);
    }
    // a tile that something else led to is brought into sight
    if (picked !== shownPick) {
      shownPick = picked;
      const t = tiles()!;
      const tile = t.querySelector<HTMLElement>(`[data-choice="${picked}"]`);
      if (tile) {
        const box = t.getBoundingClientRect(), r = tile.getBoundingClientRect();
        if (r.left < box.left || r.right > box.right) t.scrollLeft += r.left - box.left - (box.width - r.width) / 2;
      }
    }
    frame(held ?? c?.at ?? null);
  }

  /** the world frames the chosen ground above the tray */
  function frame(at: string | null) {
    const cover = el.offsetHeight;
    el.dataset.target = at ?? '';
    if (at === framed.at && Math.abs(cover - framed.cover) <= 12) return;
    framed = { at, cover };
    ctx.world.focus(at, cover);
    if (at === 'stockade') ctx.world.select(at);
  }

  function arrows() {
    const t = tiles();
    if (!t) return;
    more[0]!.hidden = t.scrollLeft < 8;
    more[1]!.hidden = t.scrollLeft + t.clientWidth > t.scrollWidth - 8;
  }

  const api: Sheet = {
    el,
    open(v, pick = '', plot = '') {
      view = v; ground = plot; picked = pick; history = false; held = null; order = []; shownPick = null;
      framed = { at: null, cover: 0 }; signature = '';
      el.hidden = false; el.dataset.view = v;
      title.textContent = v === 'plot' ? (ctx.s.plots.find((p) => p.id === plot)?.building ? TITLES.plot : 'Empty ground') : TITLES[v];
      el.setAttribute('aria-label', title.textContent);
      el.parentElement?.classList.add('tray-open');
      el.replaceChildren();
      render(true);
      arrows();
    },
    close() {
      if (!view) return;
      view = null; el.hidden = true; pressed = null; wanted.clear();
      el.parentElement?.classList.remove('tray-open');
      ctx.world.focus(null); ctx.world.select(null);
    },
    update(dt) {
      if (!view) return;
      clock += dt;
      drawOne();
      arrows();
      if (clock > 0.25 && !pressed) { clock = 0; render(); }
    },
  };
  return api;
}
