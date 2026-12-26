import { preloadArt } from './art';
import type { SimApi, World } from '../types';
import { btn, h, setText } from './dom';
import { createModals } from './modal';
import { createSheet } from './sheet';
import { clearAll, loadPrefs, loadTown, savePrefs, saveTown } from './store';
import { titleScreen } from './title';
import { villageScreen, type Command } from './village';
import { showEvent, showMuster } from './muster';
import { placementScreen } from './placement';
import { fightScreen, type Fight } from './fight';
import { lossScreen, victoryScreen } from './end';
import type { Target } from './choose';
import type { Ctx, Mode, Screen } from './ctx';

export function createApp(sim: SimApi, world: World, canvas: HTMLCanvasElement, root: HTMLElement, testHook: boolean, repairCost?: Ctx['repairCost']) {
  preloadArt();
  const layer = h('div', { class: 'layer' });
  const toastEl = h('p', { class: 'toast', role: 'status' });
  const modals = createModals();
  let toastUntil = 0; // clock time, so a slow device does not hold the words longer
  let mode: Mode = 'title';
  let screen: Screen;
  let placing: ReturnType<typeof placementScreen> | null = null;
  let fight: Fight | null = null;
  let started = false; // false until Begin or Continue: the preview town is never saved
  let overFor = 0;
  let saveClock = 0;
  let readyClock = 0;
  let forced = false;

  const saved = loadTown(sim);
  const newSeed = () => (Math.floor(Math.random() * 2 ** 31) || 1);
  const ctx: Ctx = {
    sim, repairCost, world, canvas, prefs: loadPrefs(),
    s: saved ?? sim.newTown(newSeed()), b: null, speed: 1,
    setSpeed(n) { ctx.speed = n; },
    toast(text) { setText(toastEl, text); toastEl.classList.add('on'); toastUntil = performance.now() + 3000; },
    save() { if (started) saveTown(sim, ctx.s); },
    savePrefs() { savePrefs(ctx.prefs); },
  };
  const sheet = createSheet(ctx, modals);
  root.append(layer, sheet.el, toastEl, modals.el);
  toastEl.classList.add('linen');

  function show(next: Mode, scr: Screen) {
    sheet.close(); modals.clear();
    mode = next; screen = scr;
    placing = null; fight = null;
    layer.replaceChildren(scr.el);
    root.dataset.mode = next;
    toastEl.classList.remove('on');
  }

  function toTitle() {
    ctx.save();
    ctx.b = null; world.setBattle(null); world.select(null);
    world.setView('title');
    show('title', titleScreen(started || saved !== null, modals, { begin: play, resume: play, startOver }));
  }
  function play() {
    started = true;
    if (ctx.s.phase === 'raid') return toPlacement(true);
    toVillage();
    ctx.save();
    if (ctx.prefs.inBattle) {
      setBattleFlag(false);
      ctx.toast('The fight was broken off. You can call the muster again.');
      toastUntil = performance.now() + 6000;
    }
  }
  function startOver() {
    clearAll();
    ctx.prefs = loadPrefs();
    ctx.s = sim.newTown(newSeed());
    ctx.speed = 1; forced = false; started = true;
    toVillage(); ctx.save();
  }
  /** battles are not saved, so remember that one was under way */
  function setBattleFlag(on: boolean) { ctx.prefs.inBattle = on; ctx.savePrefs(); }
  function toVillage() {
    ctx.b = null; world.setBattle(null); world.select(null);
    const v = villageScreen(ctx, toTitle, { command, go });
    show('village', v);
    world.setView('village');
  }
  function toPlacement(mustFight: boolean) {
    const p = placementScreen(ctx, mustFight, { start: startBattle, back: toVillage });
    const b = ctx.b;
    show('placement', p);
    ctx.b = b; placing = p;
    world.setView('battle');
  }
  function startBattle() {
    ctx.b = sim.newBattle(ctx.s, placing!.placement);
    overFor = 0;
    setBattleFlag(true);
    ctx.save();
    const f = fightScreen(ctx);
    show('battle', f);
    fight = f;
  }
  function finish() {
    const b = ctx.b!;
    const burned = b.burned.map((id) => {
      const bd = ctx.s.plots.find((p) => p.id === id)?.building;
      return bd ? sim.BUILDINGS[bd.type].levels[bd.level].name : 'A building';
    });
    sim.finishBattle(ctx.s, b);
    setBattleFlag(false);
    ctx.save();
    forced = false;
    const won = b.over!.won;
    show('end', won
      ? victoryScreen(ctx, modals, { keep: () => { ctx.b = null; toVillage(); ctx.save(); }, startOver })
      : lossScreen(ctx, b, burned, () => { toVillage(); ctx.save(); }));
    ctx.b = null; world.setBattle(null); world.setView('village');
  }

  function muster() {
    if (ctx.s.phase === 'won') { ctx.toast('The raid is beaten. No muster is needed.'); return; }
    sheet.close(); showMuster(ctx, modals, () => toPlacement(false), go);
  }
  function go(to: Target) {
    if (to.open === 'muster') muster();
    else sheet.open(to.open, to.key);
  }
  const command = (c: Command) => (c === 'muster' ? muster() : sheet.open(c));
  /** a tap on the ground itself, or on the wall */
  function openGround(id: string) {
    if (id === 'stockade') sheet.open(ctx.s.stockade.level ? 'improve' : 'build', 'stockade');
    else sheet.open('plot', '', id);
  }

  world.onTap((hit) => {
    if (modals.open) return;
    if (mode === 'village') {
      if (hit?.kind === 'plot' || hit?.kind === 'stockade') openGround(hit.kind === 'stockade' ? 'stockade' : hit.id);
      else sheet.close();
    } else if (mode === 'placement' && hit) {
      if (hit.kind === 'lane') placing!.pickLane(hit.id as 'road');
      if (hit.kind === 'company') placing!.pickCompany(hit.id);
    } else if (mode === 'battle') {
      if (!hit) fight!.select(null);
      else if (hit.kind === 'company') fight!.select(hit.id);
    }
  });

  // Screen readers and keyboards cannot tap a canvas, so every plot also has a plain button.
  const plotNav = h('nav', { class: 'plotnav', 'aria-label': 'Village plots' });
  for (const id of [...ctx.s.plots.map((p) => p.id), 'stockade']) {
    plotNav.append(btn(id, () => { if (mode === 'village' && !modals.open) openGround(id); }, { 'data-plot': id }));
  }
  root.append(plotNav);
  let navClock = 0;
  function paintNav() {
    plotNav.hidden = mode !== 'village';
    if (mode !== 'village') return;
    for (const b of plotNav.children as HTMLCollectionOf<HTMLButtonElement>) {
      const id = b.dataset.plot!;
      const bd = ctx.s.plots.find((p) => p.id === id)?.building;
      setText(b, id === 'stockade' ? 'Stockade' : `Plot ${id}: ${bd ? sim.BUILDINGS[bd.type].levels[bd.level].name : 'empty'}`);
    }
  }

  const landscape = matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)');
  const timeRuns = () => mode === 'village' && !modals.open && ctx.s.phase !== 'raid' && !landscape.matches && document.visibilityState === 'visible';

  function stepTown(dt: number) {
    for (const id of sim.tickTown(ctx.s, dt)) {
      if (id === 'stockade') { ctx.toast('The stockade is up.'); continue; }
      const bd = ctx.s.plots.find((p) => p.id === id)?.building;
      if (bd) ctx.toast(`${sim.BUILDINGS[bd.type].levels[bd.level].name} finished.`);
    }
  }
  /** raise whatever the town is waiting on: an event card, or the raid that will not wait */
  function checkVillage() {
    if (mode !== 'village' || modals.open) return;
    if (ctx.s.pendingEvent) {
      sheet.close();
      showEvent(ctx, modals, () => ctx.save());
    } else if (ctx.s.phase === 'raid' || (ctx.s.phase === 'growing' && !forced && sim.readiness(ctx.s).forced)) {
      sheet.close(); forced = true;
      const close = modals.show('The raid is coming', [
        h('h2', {}, 'The raid is coming'),
        h('p', {}, 'Smoke to the north, and runners on the road. There is no more time to build.'),
        btn('Place the companies', () => { close(); toPlacement(true); }, { class: 'key brass' }),
      ]);
    }
  }

  function frame(dt: number) {
    if (toastUntil && performance.now() >= toastUntil) { toastUntil = 0; toastEl.classList.remove('on'); }
    if (timeRuns() && ctx.speed > 0) stepTown(dt * ctx.speed);
    if (mode === 'village') {
      readyClock += dt;
      if (ctx.s.pendingEvent || ctx.s.phase === 'raid' || readyClock > 0.25) { readyClock = 0; checkVillage(); }
    }
    const b = ctx.b;
    if (mode === 'battle' && b && fight) {
      if (!fight.paused && !b.over && !landscape.matches && !modals.open) sim.tickBattle(b, dt);
      fight.consume(b.events);
    }
    screen.update(dt);
    sheet.update(dt);
    if ((navClock += dt) > 0.5) { navClock = 0; paintNav(); }

    world.setTown(ctx.s, sim.calendar(ctx.s));
    if (ctx.b) world.setBattle(ctx.b);
    world.update(dt);
    if (ctx.b) ctx.b.events.length = 0;

    if (mode === 'battle' && b?.over && (overFor += dt) > 2.5) finish();
    if ((saveClock += dt) >= 5) { saveClock = 0; ctx.save(); }
  }

  const flush = () => ctx.save();
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  const onResize = () => { canvas.style.transform = ''; world.resize(); };
  new ResizeObserver(onResize).observe(root);

  toTitle();

  if (testHook) {
    (window as unknown as { __casco: unknown }).__casco = {
      get state() { return ctx.s; },
      get battle() { return ctx.b; },
      setSpeed: ctx.setSpeed,
      anchor: (id: string) => world.anchor(id), skip(seconds: number) {
        for (let t = 0; t < seconds; t += 0.1) {
          if (mode === 'village') {
            if (!timeRuns() || ctx.s.pendingEvent) break;
            stepTown(0.1);
            if (sim.readiness(ctx.s).forced) break;
          } else if (mode === 'battle' && ctx.b && !ctx.b.over) sim.tickBattle(ctx.b, 0.1);
          else break;
        }
        checkVillage();
      },
    };
  }
  return { frame, canReload: () => !modals.open && sheet.el.hidden && (mode === 'title' || mode === 'village'), saveNow: () => ctx.save() };
}
