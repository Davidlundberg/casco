/** Casco 0.3: the interface's way in. The page shell calls start(); nothing runs on import. */
import '@fontsource/libre-caslon-text/latin-400.css';
import '@fontsource/libre-caslon-text/latin-400-italic.css';
import '@fontsource/libre-caslon-text/latin-700.css';
import '../ui/kit.css';
import './ui/rts.css';
import type { CreateView, SimApi } from './types';
import { createApp } from './ui/app';

async function modules(query: URLSearchParams): Promise<{ sim: SimApi; createView: CreateView }> {
  // dev server only: ?mock=1 stands in for rules and picture, ?mock=view for the picture alone
  const mock = import.meta.env.DEV ? query.get('mock') : null;
  const sim = mock === '1' ? (await import('./ui/dev/mockSim')).sim : (await import('./sim')).sim;
  const createView = mock ? (await import('./ui/dev/mockView')).createView : (await import('./view')).createView;
  return { sim, createView };
}

export async function start(canvas: HTMLCanvasElement, ui: HTMLElement, query: URLSearchParams): Promise<{ canReload(): boolean; saveNow(): void }> {
  // no pinch or double-tap zoom of the page (iOS ignores user-scalable=no)
  for (const t of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  const boot = document.querySelector('#boot');
  const bar = boot?.querySelector<HTMLElement>('.loadline i');
  const progress = (f: number) => {
    if (!bar) return;
    bar.style.animation = 'none';
    bar.style.transform = `scaleX(${Math.max(0.02, Math.min(1, f))})`;
  };
  progress(0);
  const { sim, createView } = await modules(query);
  await document.fonts.ready;
  const view = createView(canvas);
  await view.load(progress);
  const size = () => view.resize(canvas.parentElement!.clientWidth, canvas.parentElement!.clientHeight);
  size();
  const app = createApp(sim, view, canvas, ui);
  window.addEventListener('resize', () => { size(); app.insetsChanged(); });

  let last = performance.now();
  let drawn = 0;
  const loop = (now: number) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    // asked for first: a fault in one frame must not stop the game for good
    requestAnimationFrame(loop);
    app.frame(dt);
    if (++drawn === 3) boot?.remove();
  };
  requestAnimationFrame(loop);

  if (query.get('test') === '1') {
    const tap = (x: number, y: number) => {
      const r = canvas.getBoundingClientRect();
      for (const t of ['pointerdown', 'pointerup']) canvas.dispatchEvent(new PointerEvent(t, { pointerId: 1, isPrimary: true, bubbles: true, clientX: r.left + x, clientY: r.top + y }));
    };
    Object.assign(window, {
      __casco: {
        get g() { return app.g; }, sim, view,
        speed: (n: number) => app.speed(n),
        tap,
        tapTile: (x: number, y: number) => { const p = view.toScreen({ x, y }); tap(p.x, p.y); },
        select: app.select,
      },
    });
  }
  return { canReload: app.canReload, saveNow: app.saveNow };
}
