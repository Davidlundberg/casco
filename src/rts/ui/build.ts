/** The tray of buildings, and the bar while a ghost stands on the map. Building never fails: the nearest good ground is used. */
import { MAP, type BuildingType, type Game, type P } from '../types';
import { btn, h, setText } from '../../ui/dom';
import { art } from './icons';
import { asked, costRow, short, yearOf } from './words';
import type { Ctx } from './ctx';

export interface Ghost { type: BuildingType; x: number; y: number; ok: boolean }

const GROUPS: [string, string[]][] = [
  ['Homes and food', ['house', 'well', 'field', 'wharf']],
  ['Trade', ['mill', 'post', 'market', 'shipyard', 'longwharf', 'lighthouse', 'ropewalk', 'warehouse']],
  ['Defence', ['stockade', 'garrison', 'tower', 'battery', 'powdermill']],
  ['Town', []],
];
/** anything not yet listed is a town building */
const groupOf = (t: BuildingType) => GROUPS.find(([, types]) => types.includes(t))?.[0] ?? 'Town';

export function createBuild(ctx: Ctx, onClose: () => void) {
  let ghost: Ghost | null = null;
  let builtAt = -1e9;

  const list = h('div', { class: 'r-grid' });
  const tray = h('section', { class: 'r-tray wood', hidden: true, 'aria-label': 'Build' },
    h('div', { class: 'r-trayhead' }, h('h2', {}, 'Build'), btn(art('close'), () => closeTray(), { class: 'r-x', 'aria-label': 'Close' })), list);

  const what = h('h2', {});
  const costs = h('span', {});
  const hint = h('p', { class: 'r-hint' });
  const siting = h('p', { class: 'r-siting', hidden: true });
  const here = btn('Build here', () => confirm(), { class: 'key brass r-here' });
  const bar = h('section', { class: 'r-placing wood nails', hidden: true, 'aria-label': 'Place the building' },
    h('div', { class: 'r-placehead' }, what, costs), hint, siting,
    h('div', { class: 'r-placekeys' }, btn('Cancel', () => cancel(), { class: 'key iron' }), here));

  const fitsAt = (g: Game, type: BuildingType, x: number, y: number) => type === 'stockade' || ctx.sim.fits(g, type, x, y).ok;

  function home(): P {
    const c = ctx.g.buildings.find((b) => b.type === 'centre');
    return c ? { x: c.x + c.size / 2, y: c.y + c.size / 2 } : { x: MAP / 2, y: MAP / 2 };
  }
  /** the nearest good corner to (x, y), else the one the sim suggests */
  function near(type: BuildingType, x: number, y: number): P | null {
    for (let r = 0; r <= 6; r++) {
      let best: P | null = null, d = 1e9;
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !fitsAt(ctx.g, type, x + dx, y + dy)) continue;
        const k = dx * dx + dy * dy;
        if (k < d) { d = k; best = { x: x + dx, y: y + dy }; }
      }
      if (best) return best;
    }
    return ctx.sim.suggest(ctx.g, type);
  }
  const middle = (gh: Ghost): P => (gh.type === 'stockade' ? home() : { x: gh.x + ctx.sim.BUILDINGS[gh.type].size / 2, y: gh.y + ctx.sim.BUILDINGS[gh.type].size / 2 });

  function closeTray() { tray.hidden = true; onClose(); }
  function cancel() { ghost = null; bar.hidden = true; onClose(); }

  function confirm() {
    if (!ghost) return;
    const { sim, g } = ctx;
    const type = ghost.type;
    const def = sim.BUILDINGS[type];
    const can = sim.canBuild(g, type);
    if (!can.ok) { ctx.toast(can.why, 'bad'); cancel(); return; }
    let at: P | null = { x: ghost.x, y: ghost.y };
    if (!fitsAt(g, type, at.x, at.y)) at = near(type, at.x, at.y);
    let done = at ? sim.build(g, type, at.x, at.y) : false;
    if (!done) { at = sim.suggest(g, type); done = at ? sim.build(g, type, at.x, at.y) : sim.build(g, type); }
    if (!done) { ctx.toast('There is no open ground left for it.', 'bad'); return; }
    ghost = null; bar.hidden = true;
    builtAt = performance.now();
    // stand back far enough to see the whole ring go up
    if (type === 'stockade') ctx.view.look(home(), 0.6);
    if (done === 'started') ctx.toast(`${def.name} started.`, 'good');
    else {
      const miss = short(g, def.cost).map(([s, n]) => `${s} enough (${n} more)`).join(' and ');
      ctx.toast(miss ? `Staked out. You need ${short(g, def.cost).map(([s, n]) => `${n} more ${s}`).join(' and ')}: add hands here.` : 'Staked out. Work starts soon.');
    }
    onClose();
    // and lead to what is missing
    const want = short(g, def.cost)[0];
    if (done !== 'started' && want) ctx.openStore(want[0]);
  }

  /** one painted tile: picture, name, cost; what it does is said while it is being placed */
  function tile(type: BuildingType, wanted: boolean) {
    const { sim, g } = ctx;
    const def = sim.BUILDINGS[type];
    const can = sim.canBuild(g, type);
    const locked = def.age > g.age;
    const face = h('canvas', { width: 128, height: 128, 'aria-hidden': 'true' });
    ctx.view.portrait(face, type, locked ? def.age : g.age);
    const under = locked ? h('span', { class: 'r-lock' }, `From ${yearOf(def.age)}`) : can.ok ? costRow(g, def.cost) : h('span', { class: 'r-lock' }, 'Built');
    return btn([wanted ? h('span', { class: 'r-next brass' }, 'Next') : null, face, h('span', { class: 'r-tilename' }, def.name), under], () => {
      const now = sim.canBuild(ctx.g, type);
      if (now.ok) place(type);
      else {
        ctx.toast(locked ? `${def.name} comes in ${yearOf(def.age)}.` : now.why, 'bad');
        // staked out and unpaid: take them to the hands that will pay for it
        const unpaid = type === 'stockade' ? ctx.g.ring?.waiting : ctx.g.buildings.some((b) => b.type === type && b.waiting);
        const want = unpaid ? short(ctx.g, def.cost)[0] : undefined;
        if (want) { closeTray(); ctx.openStore(want[0]); ctx.toast(`Staked out. You need ${want[1]} more ${want[0]}: add hands here.`); }
      }
    }, { class: `r-bt linen${can.ok ? '' : ' off'}${wanted ? ' wanted' : ''}`, 'data-type': type, 'aria-disabled': String(!can.ok), 'aria-label': `${def.name}. ${def.does}` });
  }

  function place(type: BuildingType) {
    const { sim, g } = ctx;
    const can = sim.canBuild(g, type);
    if (!can.ok) { ctx.toast(can.why, 'bad'); return; }
    const def = sim.BUILDINGS[type];
    tray.hidden = true;
    ctx.select(null);
    const at = sim.suggest(g, type) ?? home();
    ghost = { type, x: at.x, y: at.y, ok: fitsAt(g, type, at.x, at.y) };
    bar.hidden = false;
    setText(what, def.name);
    costs.replaceChildren(costRow(g, def.cost));
    setText(hint, type === 'stockade' ? def.does : `${def.does} Tap other ground to move it.`);
    onClose();
    ctx.view.look(middle(ghost), undefined, false);
  }

  return {
    tray, bar, place, confirm, cancel, closeTray,
    get ghost() { return ghost; },
    get open() { return !tray.hidden; },
    /** the second of a double tap on Build here lands on the map: it must not pick something up */
    get justBuilt() { return performance.now() - builtAt < 350; },
    openTray() {
      cancel();
      const { sim, g } = ctx;
      const lead = asked(sim, g).find((q) => q.lead?.open === 'build')?.lead;
      // with no palisade yet it is the thing to find, even while its timber is still being gathered
      const wanted = lead?.open === 'build' ? lead.type : !g.ring ? 'stockade' : null;
      // what the goal wants, then what this age brings, then the older ones, then what is still to come
      const rank = (t: BuildingType) => {
        const age = sim.BUILDINGS[t].age;
        return t === wanted ? 0 : age > g.age ? 10 + age : !sim.canBuild(g, t).ok ? 9 : age === g.age ? 1 : 2;
      };
      const all: BuildingType[] = sim.ORDER.filter((t) => t !== 'centre' && t !== 'breastwork').sort((a, b) => rank(a) - rank(b));
      // in groups, the one with the wanted building first
      const groups = GROUPS.map(([name]) => [name, all.filter((t) => groupOf(t) === name)] as const)
        .filter(([, list]) => list.length).sort((a, b) => Number(!!wanted && b[1].includes(wanted)) - Number(!!wanted && a[1].includes(wanted)));
      list.replaceChildren(...groups.flatMap(([name, types]) => [h('h3', { class: 'r-group' }, name), ...types.map((t) => tile(t, t === wanted))]));
      tray.hidden = false;
      list.scrollTop = 0;
      onClose();
    },
    /** a tap on the map while placing: the ghost goes there */
    move(tile: P) {
      if (!ghost) return;
      if (ghost.type === 'stockade') { ctx.toast('The stockade always rings the town centre. Tap Build here.'); return; }
      const size = ctx.sim.BUILDINGS[ghost.type].size;
      ghost.x = Math.round(tile.x - size / 2); ghost.y = Math.round(tile.y - size / 2);
      this.update();
      if (!ghost.ok) ctx.toast(`${ctx.sim.fits(ctx.g, ghost.type, ghost.x, ghost.y).why || 'Bad ground.'} Build here will use the nearest good place.`);
    },
    update() {
      if (!ghost) return;
      ghost.ok = fitsAt(ctx.g, ghost.type, ghost.x, ghost.y);
      const suits = ghost.type === 'stockade' ? null : ctx.sim.siting?.(ctx.g, ghost.type, ghost.x, ghost.y) ?? null;
      siting.hidden = !suits;
      if (suits) { setText(siting, suits.why); siting.classList.toggle('good', suits.good); }
      const c = ctx.sim.BUILDINGS[ghost.type].cost;
      const row = costRow(ctx.g, c);
      if (costs.innerHTML !== row.outerHTML) costs.replaceChildren(row);
    },
  };
}
