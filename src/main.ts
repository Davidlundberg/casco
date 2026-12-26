import '@fontsource/libre-caslon-text/latin-400.css';
import '@fontsource/libre-caslon-text/latin-400-italic.css';
import '@fontsource/libre-caslon-text/latin-700.css';
import './ui/kit.css';
import './ui/styles.css';
import { registerSW } from 'virtual:pwa-register';
import type { CreateWorld, SimApi } from './types';
import { createApp } from './ui/app';

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
const query = new URLSearchParams(location.search);

function fail(text: string) {
  let box = document.querySelector('.fail');
  if (!box) {
    box = document.createElement('div');
    box.className = 'fail wood nails';
    box.setAttribute('role', 'alert');
    document.body.append(box);
  }
  box.textContent = text;
  const again = document.createElement('button');
  again.className = 'key brass';
  again.textContent = 'Reload';
  again.onclick = () => location.reload();
  box.append(again);
}

async function modules(): Promise<{ sim: SimApi; createWorld: CreateWorld; repairCost?: Parameters<typeof createApp>[5] }> {
  // dev server only: ?mock=1 stands in for both, ?mock=world for the 3D view alone
  if (import.meta.env.DEV && query.get('mock') === '1') {
    const [s, w] = await Promise.all([import('./ui/dev/mockSim'), import('./ui/dev/mockWorld')]);
    return { sim: s.sim, createWorld: w.createWorld };
  }
  if (import.meta.env.DEV && query.get('mock') === 'world') {
    const [s, w] = await Promise.all([import('./sim'), import('./ui/dev/mockWorld')]);
    return { sim: s.sim, createWorld: w.createWorld, repairCost: s.repairCost };
  }
  const [s, w] = await Promise.all([import('./sim'), import('./world2')]);
  return { sim: s.sim, createWorld: w.createWorld, repairCost: s.repairCost };
}

async function start() {
  const { sim, createWorld, repairCost } = await modules();
  await document.fonts.ready;
  let world;
  try {
    world = createWorld(canvas);
  } catch (err) {
    console.warn(err);
    fail('This phone could not start the 3D view (WebGL). Close other apps or tabs and reload. Your village is safe.');
    return;
  }
  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; fail('The picture was lost. Your village is saved.'); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; document.querySelector('.fail')?.remove(); });

  const app = createApp(sim, world, canvas, ui, query.get('test') === '1', repairCost);

  // A phone keeps the page alive for days, so a new version is looked for whenever the game comes to the front,
  // and taken as soon as no battle is on: the village is saved first and carries on.
  let stale = false;
  registerSW({
    immediate: true,
    onNeedReload: () => { stale = true; },
    onRegisteredSW: (_url, reg) => {
      const look = () => { if (document.visibilityState === 'visible') reg?.update().catch(() => { /* offline */ }); };
      document.addEventListener('visibilitychange', look);
      setInterval(look, 10 * 60_000);
    },
  });
  setInterval(() => { if (stale && app.canReload()) { stale = false; app.saveNow(); location.reload(); } }, 1000);

  // the title lettering stays up, with its progress line, until the world has been made
  const boot = document.querySelector('#boot');
  const loading = (world as { debug?: { ready: boolean } }).debug;
  let drawn = 0;

  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (!lost) app.frame(dt);
    if (boot && (!loading || loading.ready) && ++drawn === 3) boot.remove();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// no pinch or double-tap zoom of the page (iOS ignores user-scalable=no)
for (const t of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });

// the world is built in slices on timers: if one fails, say so instead of loading for ever
window.addEventListener('error', () => { if (document.querySelector('#boot')) fail('Casco could not start. Reload to try again.'); });

start().catch((err) => { console.error(err); fail('Casco could not start. Reload to try again.'); });
