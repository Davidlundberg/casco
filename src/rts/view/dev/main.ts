// Picture bench (dev server only): /dev-rts.html?x=110&y=92&zoom=1&age=3&fog&war&city=1&chart&mini
import './dev.css';
import '@fontsource/libre-caslon-text/latin-700.css';
import { createView } from '..';
import type { Age, Fx, Game, SimApi, ViewState } from '../../types';
import { live, mock } from './mock';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => Number(q.get(k) ?? d);
const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const mini = document.querySelector<HTMLCanvasElement>('#mini')!;
const view = createView(canvas);
await view.load(() => {});
view.resize(innerWidth, innerHeight);
let game: Game = mock({ age: num('age', 3) as Age, fog: q.has('fog'), war: q.has('war'), city: num('city', 2) });
let sim: SimApi | null = null;
if (q.has('sim')) {
  const found = import.meta.glob<{ sim: SimApi }>('../../sim/index.ts');
  sim = (await Object.values(found)[0]!()).sim;
  game = sim.create(num('sim', 1));
  if (q.has('all')) game.seen = game.seen.map(() => 2);
  for (let t = 0; t < num('t', 0); t += 0.5) sim.step(game, 0.5);
}
view.look({ x: num('x', 110), y: num('y', 92) }, num('zoom', 1), true);
if (q.has('chart')) {
  const sheet = document.createElement('canvas');
  sheet.width = innerWidth * 2; sheet.height = innerWidth * 2;
  sheet.style.cssText = 'position:fixed;left:0;top:200px;width:100%;';
  document.body.append(sheet);
  view.chart(game, sheet);
}
const ui: ViewState = { selected: null, ghost: null, marks: [], beckon: null, paused: false };
const queued: Fx[] = [];
let last = performance.now();
const frame = (now: number) => {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  if (sim) sim.step(game, dt);
  else live(game, dt);
  game.fx.push(...queued.splice(0));
  view.render(game, dt, ui);
  if (q.has('mini')) { mini.style.display = 'block'; view.minimap(game, mini); }
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);

let drag: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => { drag = null; ui.selected = view.pick(game, e.clientX, e.clientY); });
canvas.addEventListener('pointermove', (e) => { if (drag) { view.pan(e.clientX - drag.x, e.clientY - drag.y); drag = { x: e.clientX, y: e.clientY }; } });
canvas.addEventListener('wheel', (e) => view.zoomAt(Math.exp(-e.deltaY * 0.002), e.clientX, e.clientY));

Object.assign(window, {
  __dev: {
    /** a selection, a ghost and marks, to judge the overlays */
    show(o: Partial<ViewState>) { Object.assign(ui, o); },
    view, ui, get game() { return game; },
    emit(...list: Fx[]) { queued.push(...list); },
    /** milliseconds to draw a busy frame, and how long real frames took to come round */
    async bench(n: number) {
      const spent: number[] = [], gaps: number[] = [];
      const render = view.render.bind(view);
      view.render = (g, dt, state) => { const t = performance.now(); render(g, dt, state); spent.push(performance.now() - t); };
      let at = await new Promise<number>(requestAnimationFrame);
      for (let i = 0; i < n; i++) {
        const now = await new Promise<number>(requestAnimationFrame);
        gaps.push(now - at);
        at = now;
      }
      view.render = render;
      const at_ = (v: number[], q: number) => Math.round(v.sort((a, b) => a - b)[Math.floor((v.length - 1) * q)]! * 10) / 10;
      return { drawMedian: at_(spent, 0.5), drawP95: at_(spent, 0.95), frameMedian: at_(gaps, 0.5), frameP95: at_(gaps, 0.95) };
    },
  },
});
