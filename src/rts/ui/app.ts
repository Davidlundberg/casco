/** The whole interface: which screen is up, what is chosen, and the loop that runs the town. */
import { MAP, type BuildingType, type Game, type Goal, type P, type SimApi, type Target, type View, type ViewState } from '../types';
import { btn, h, setText } from '../../ui/dom';
import { createModals } from '../../ui/modal';
import type { Ctx } from './ctx';
import { createHud } from './hud';
import { createWorkers } from './workers';
import { createPanel } from './panel';
import { createBuild } from './build';
import { createNotes } from './notes';
import { createLost } from './lost';
import { createFight } from './fight';
import { createWaiting } from './waiting';
import { createCoach } from './coach';
import { titleScreen } from './title';
import { ageSheet, celebrate, endScreen, eventCard, settingsSheet } from './sheets';
import { findWork, placeOf, tapMap } from './orders';
import { createChart, miniToTile } from './chart';
import { placeSheet, routesSheet } from './place';
import { chronicleSheet, createChapters, currentChapter } from './chapters';
import { hostile, played, yearOf, type Hinted } from './words';
import { createChapterLine } from './steps';
import { captainSheet } from './captain';
import { gestures } from './gestures';
import { createSound } from './sound';
import { loadGame, loadPrefs, saveGame, savePrefs } from './store';

/** how close the town is first seen; nothing but a tap of the player's brings it nearer */
const WIDE = 0.6;

export function createApp(sim: SimApi, view: View, canvas: HTMLCanvasElement, root: HTMLElement) {
  const newSeed = () => Math.floor(Math.random() * 2 ** 31) || 1;
  const saved = loadGame(sim);
  const prefs = loadPrefs();
  let g: Game = saved ?? sim.create(newSeed(), 3, prefs.difficulty);
  let hasSave = !!saved;
  let screen: 'title' | 'play' = 'title';
  let sel: Target | null = null;
  let paused = false;
  let lastAge = g.age;
  let ended = false;
  let marks: ViewState['marks'] = [];
  let beckon: { p: P; left: number } | null = null;
  let saveClock = 0, hudClock = 1, mapClock = 1, titleClock = 0, idleTurn = 0;
  let insets = '';
  let danger = false;

  const modals = createModals();
  const sound = createSound(() => prefs.sound);

  /** every order the player gives goes through here, so a fight he sent men into may be shown to him */
  const orders: SimApi = { ...sim, order: (game, who, to) => { const said = sim.order(game, who, to); if (said) fight.ordered(who.kind, who.id); return said; } };

  const ctx: Ctx = {
    sim: orders, view, prefs, modals,
    get g() { return g; },
    get sel() { return sel; },
    select(t) {
      if (t && build.ghost) build.cancel();
      if (JSON.stringify(t) !== JSON.stringify(sel)) panel.reset();
      sel = t;
      if (t) { workers.hide(); build.tray.hidden = true; }
      ctx.refresh();
    },
    toast: (text, tone, at, act) => notes.say(text, tone, at, act),
    openPlace(id) { build.closeTray(); workers.hide(); placeSheet(ctx, id, () => { chart.close(); }, () => chart.draw()); },
    openChart() { sel = null; build.cancel(); build.closeTray(); workers.hide(); chart.open(); ctx.did('look'); ctx.refresh(); },
    openRoutes() { routesSheet(ctx); },
    openTray() { sel = null; workers.hide(); build.openTray(); ctx.refresh(); },
    place(type: BuildingType) { workers.hide(); build.place(type); },
    openStore(s) {
      if (workers.open && workers.store === s) workers.hide();
      else { build.cancel(); build.tray.hidden = true; sel = null; workers.show(s); }
      ctx.did('store');
      ctx.refresh();
    },
    openAge() { ageSheet(ctx); },
    show(p) { view.look(p); beckon = { p, left: 4 }; },
    mark(p, tone) { marks.push({ p: { x: p.x, y: p.y }, tone, age: 0 }); },
    did(what) { coach.done(what); },
    refresh() { hudClock = 1; },
  };

  const lost = createLost();
  const waits = createWaiting();
  const notes = createNotes(ctx, lost);
  const build = createBuild(ctx, () => ctx.refresh());
  const workers = createWorkers(ctx);
  const panel = createPanel(ctx, (v) => findWork(ctx, v));
  const hud = createHud(ctx, {
    pause() { paused = !paused; ctx.refresh(); },
    goal() { followGoal(sim.goal(g)); },
    also() { followGoal((sim.goal(g) as Hinted | null)?.also ?? null); },
    map(fx, fy) { view.look(miniToTile(fx, fy), undefined, true); ctx.did('look'); },
    bigMap() { ctx.openChart(); },
    spy() {
      const at = g.spy.at;
      if (at) ctx.openPlace(at); else ctx.toast('Your spy is not to be found just now.');
    },
    idle() {
      const idle = g.villagers.filter((v) => v.job.do === 'idle' && v.pose !== 'inside');
      const v = idle[idleTurn++ % Math.max(1, idle.length)];
      if (!v) return;
      build.cancel(); ctx.select({ kind: 'villager', id: v.id }); view.look(v);
    },
    bell() { sim.bell(g); ctx.toast(g.bell ? 'The bell rings. Villagers run for shelter.' : 'All clear. Back to work.'); ctx.refresh(); },
  });
  const coach = createCoach(ctx, hud);
  const chapterLine = createChapterLine(ctx);
  // the chapter and the smaller hint share the row under the goal line
  hud.top.lastElementChild!.prepend(chapterLine.el);

  /** a tap on the goal line, or on the hint under it: something on screen always changes */
  function followGoal(goal: Goal | null) {
    fight.tapped();
    ctx.did('goal');
    // a card or the chart is in the way of what it would show
    if (modals.open) {
      const shut = [...modals.el.querySelectorAll('button')].find((b) => /^(Close|Done|Later|Not yet)$/.test(b.textContent || b.getAttribute('aria-label') || ''));
      if (!shut) { ctx.toast('First answer the card below.'); return; }
      shut.click();
    }
    if (chart.up) chart.close();
    if (build.ghost) build.cancel();
    if (!goal) { ctx.toast('Hold the town. Nothing is asked of you just now.'); return; }
    // a goal that is an order is carried out by the tap
    if (carryOut(goal)) { ctx.refresh(); return; }
    const lead = goal.lead;
    if (!lead) { ctx.toast(lost.why && goal.text === 'Form up again' ? `${lost.why} ${waits(g, sim, goal)}` : waits(g, sim, goal)); return; }
    if (lead.open === 'build') ctx.place(lead.type);
    else if (lead.open === 'workers') { panel.reset(); build.cancel(); build.tray.hidden = true; sel = null; workers.show(lead.store); ctx.did('store'); }
    else if (lead.open === 'look') { ctx.show(lead.at); ctx.toast(waits(g, sim, goal)); }
    else if (lead.open === 'place') {
      ctx.openPlace(lead.id);
      modals.el.querySelector('[data-act=go]')?.classList.add('lead');
    } else {
      const b = g.buildings.find((x) => x.id === lead.id);
      const c = g.companies.find((x) => x.id === lead.id);
      const thing = b ? { x: b.x + b.size / 2, y: b.y + b.size / 2 } : c ?? g.villagers.find((x) => x.id === lead.id);
      build.cancel(); build.tray.hidden = true;
      ctx.select({ kind: b ? 'building' : c ? 'company' : 'villager', id: lead.id });
      if (thing) ctx.show(thing);
      updateHud();
      if (!panel.el.querySelector('.lead')) ctx.toast(goal.text);
    }
    ctx.refresh();
  }

  /** do what the goal chip says, where it is something that can simply be done */
  function carryOut(goal: Goal): boolean {
    if (goal.order) {
      const { who, to } = goal.order;
      const said = ctx.sim.order(g, who, to);
      if (!said) return false;
      build.cancel(); build.tray.hidden = true; workers.hide();
      ctx.select({ kind: who.kind, id: who.id });
      const at = placeOf(g, to);
      if (at) { ctx.mark(at, to.kind === 'company' ? 'attack' : 'go'); ctx.show(at); }
      ctx.toast(said, 'good');
    } else if (goal.act) {
      const said = sim.placeDo(g, goal.act.place, goal.act.act);
      if (said === null) return false;
      ctx.toast(said, 'good');
    } else if (goal.dig !== undefined) {
      const r = sim.dig(g, goal.dig);
      if (!r.ok) return false;
      ctx.toast('Throwing up a breastwork.', 'good');
    } else if (goal.skill) {
      // the choice is the player's: show it
      ctx.select({ kind: 'company', id: goal.skill.company });
      captainSheet(ctx, goal.skill.company);
    } else return false;
    ctx.did('order');
    return true;
  }
  const chart = createChart(ctx, home);
  const fight = createFight(ctx, () => !!sel || !!build.ghost || build.open || workers.open || modals.open || chart.up, home);
  notes.el.append(fight.el);
  const chapters = createChapters(ctx);

  const speedKey = (n: 1 | 2) => btn(`${n}x`, () => { prefs.speed = n; savePrefs(prefs); paused = false; ctx.refresh(); }, { class: 'key wood', 'data-speed': String(n), 'aria-label': `Speed ${n}x` });
  const speeds = [speedKey(1), speedKey(2)];
  const pausedBox = h('div', { class: 'r-paused', hidden: true },
    btn('Paused, tap to go on', () => { paused = false; ctx.refresh(); }, { class: 'key brass r-goon' }),
    h('div', { class: 'r-pauserow' }, ...speeds, btn('Menu', () => settingsSheet(ctx, applyPrefs, [{ label: 'Chronicle', act: () => chronicleSheet(ctx) }, { label: 'Title screen', act: toTitle }]), { class: 'key iron' })));

  const playEl = h('div', { class: 'r-play', hidden: true },
    hud.top, coach.el, pausedBox, workers.el, hud.bottom, panel.el, build.bar, build.tray, chart.el);
  const titleBox = h('div', { class: 'r-titlebox' });
  root.replaceChildren(playEl, titleBox, notes.el, modals.el);

  function applyPrefs() {
    savePrefs(prefs);
    document.body.classList.toggle('r-big', prefs.big);
    document.body.classList.toggle('r-still', prefs.still);
    sound.wake();
    insets = '';
  }

  function home(): P {
    const c = g.buildings.find((b) => b.type === 'centre');
    return c ? { x: c.x + c.size / 2, y: c.y + c.size / 2 } : { x: MAP / 2, y: MAP / 2 };
  }
  function fresh() {
    g = sim.create(newSeed(), 3, prefs.difficulty);
    enter();
    save();
  }
  /** put the current game on the screen */
  function enter() {
    screen = 'play'; hasSave = true; paused = false; sel = null; ended = false; chart.close();
    chapters.reset();
    lastAge = g.age; marks = []; beckon = null;
    modals.clear(); build.cancel(); build.tray.hidden = true; workers.hide(); panel.reset();
    notes.reset(); lost.reset(); fight.reset();
    titleBox.replaceChildren();
    playEl.hidden = false;
    // the free middle must be known before looking at it
    insets = '';
    updateHud();
    view.look(home(), WIDE, true);
  }
  function toTitle() {
    save();
    screen = 'title'; sel = null; chart.close();
    modals.clear(); build.cancel(); build.tray.hidden = true; workers.hide();
    notes.reset();
    playEl.hidden = true;
    const now = currentChapter(ctx);
    const about = hasSave ? [now ? `${now.title}, ${now.date}` : `The year ${yearOf(g.age)}`, `${played(g.time)} played`].join('. ') : null;
    titleBox.replaceChildren(titleScreen(ctx, about, { resume: enter, fresh, settings: () => settingsSheet(ctx, applyPrefs), chronicle: () => chronicleSheet(ctx) }));
    view.insets(0, 0); insets = '';
    root.style.setProperty('--under-goal', '0px'); root.style.setProperty('--under-top', '8px');
    view.look(home(), WIDE, true);
  }
  const save = () => { if (hasSave) saveGame(sim, g); };

  gestures(canvas, {
    tap(x, y) {
      sound.wake(); sound.tap();
      if (screen !== 'play') return;
      const tile = view.toTile(x, y);
      if (build.open) { build.closeTray(); return; }
      if (build.ghost) { build.move(tile); ctx.refresh(); return; }
      ripple(x, y);
      fight.tapped();
      if (build.justBuilt) return;
      const wasStrip = workers.open;
      workers.hide();
      const t = view.pick(g, x, y);
      if (wasStrip && t.kind === 'ground' && !sel) return;
      tapMap(ctx, t, tile);
      ctx.refresh();
    },
    pan(dx, dy) { if (screen === 'play') { view.pan(dx, dy); ctx.did('look'); } },
    zoom(f, x, y) { if (screen === 'play') view.zoomAt(f, x, y); },
  });
  /** every touch of the ground is answered, even one that does nothing */
  function ripple(x: number, y: number) {
    const r = h('i', { class: 'r-ripple' });
    r.style.left = `${x}px`; r.style.top = `${y}px`;
    playEl.append(r);
    setTimeout(() => r.remove(), 450);
  }
  root.addEventListener('click', (e) => { if ((e.target as Element).closest('button')) { sound.wake(); sound.tap(); } }, true);

  function measure() {
    const box = root.getBoundingClientRect();
    const top = Math.round(hud.top.getBoundingClientRect().bottom - box.top);
    const low = [panel.el, build.bar, workers.el].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect().height);
    const bottom = Math.round(Math.max(110, ...low));
    const key = `${top}-${bottom}`;
    if (key !== insets) { insets = key; view.insets(top, bottom); }
  }

  function updateHud() {
    const idle = sim.workers(g).idle;
    danger = (!!g.attack && g.attack.at <= g.attack.warn) || g.companies.some((c) => hostile(c) && c.men > 0 && c.doing !== 'leave') || g.buildings.some((b) => b.fire > 0);
    const panelUp = !!sel || !!build.ghost || workers.open;
    panel.update();
    workers.update();
    build.update();
    hud.update({ paused, speed: prefs.speed, idle, bell: g.bell, danger, panel: panelUp });
    chapterLine.update();
    lost.watch(g);
    fight.update(g, 0.2);
    // what sheets and words must stay below
    const box = root.getBoundingClientRect();
    root.style.setProperty('--under-goal', `${Math.round(hud.ribbon.getBoundingClientRect().bottom - box.top) + 4}px`);
    root.style.setProperty('--under-top', `${Math.round(hud.top.getBoundingClientRect().bottom - box.top) + 4}px`);
    pausedBox.hidden = !paused || !!build.ghost || build.open || workers.open;
    for (const s of speeds) s.setAttribute('aria-pressed', String(Number(s.dataset.speed) === prefs.speed));
    setText(speeds[0], '1x');
    measure();
  }

  function frame(dt: number) {
    if (screen === 'play') {
      const running = !paused && !modals.open && !chart.up && g.phase === 'play';
      if (running) {
        sim.step(g, dt * prefs.speed);
        sound.play(g.fx);
        if ((saveClock += dt) >= 10) { saveClock = 0; save(); }
      }
      if (!modals.open) {
        const card = chapters.due(() => { save(); toTitle(); });
        if (card || g.age > lastAge || g.event || g.phase !== 'play') chart.close();
        if (card) { notes.reset(); card(); save(); }
        else if (g.age > lastAge) { lastAge = g.age; notes.reset(); celebrate(ctx); save(); }
        else if (g.event && sim.EVENTS[g.event]) {
          const id = g.event;
          eventCard(ctx, sim.EVENTS[id], () => notes.skip(), () => { if (g.event === id) g.event = null; save(); ctx.refresh(); });
        } else if (g.phase !== 'play' && !ended) {
          ended = true; sel = null; build.cancel(); workers.hide(); save(); ctx.refresh();
          notes.reset();
          const again = g.phase === 'lost' ? sim.retry(g) : null;
          endScreen(ctx, g, !!again, {
            carry: () => { sim.carryOn(g); save(); },
            retry: () => { if (again) { g = again; enter(); save(); } },
            fresh,
          });
        }
      }
      if ((hudClock += dt) >= 0.2) { hudClock = 0; updateHud(); }
      if ((mapClock += dt) >= 0.3) { mapClock = 0; view.minimap(g, hud.map); }
      // hints are for the first quiet minutes only
      coach.update(dt, notes.speaking || danger || chart.up || g.time > 300 || modals.open || paused || !!sel || !!build.ghost || build.open || workers.open);
    } else if (!prefs.still) {
      titleClock += dt;
      view.pan(Math.cos(titleClock * 0.08) * 7 * dt, Math.sin(titleClock * 0.06) * 4 * dt);
    }
    notes.update(screen === 'play', modals.open || chart.up);
    for (const m of marks) m.age += dt;
    marks = marks.filter((m) => m.age < 1.4);
    if (beckon && (beckon.left -= dt) <= 0) beckon = null;
    const ghost = build.ghost;
    view.render(g, dt, {
      selected: screen === 'play' ? sel : null,
      ghost: screen === 'play' && ghost ? { ...ghost } : null,
      marks, outline: screen === 'play' && !g.ring ? 'palisade' : undefined, beckon: screen === 'play' ? beckon?.p ?? null : null, paused: paused || screen !== 'play',
    });
  }

  applyPrefs();
  toTitle();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
  window.addEventListener('pagehide', save);

  return {
    frame,
    get g() { return g; },
    canReload: () => screen === 'title' || paused || (!g.attack?.warned && !g.companies.some((c) => hostile(c) && c.men > 0)),
    saveNow: save,
    speed(n: number) { prefs.speed = n as 1 | 2; },
    select: (t: Target | null) => ctx.select(t),
    insetsChanged() { insets = ''; },
  };
}
export type App = ReturnType<typeof createApp>;
