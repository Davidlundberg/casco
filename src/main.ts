import { registerSW } from 'virtual:pwa-register';
import { start } from './rts/main';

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

// if a part of the start fails, say so instead of loading for ever
window.addEventListener('error', () => { if (document.querySelector('#boot')) fail('Boston could not start. Reload to try again.'); });

async function run() {
  const app = await start(document.querySelector<HTMLCanvasElement>('#world')!, document.querySelector<HTMLElement>('#ui')!, new URLSearchParams(location.search));

  // A phone keeps the page alive for days, so a new version is looked for whenever the game comes to the front,
  // and taken as soon as no fight is on: the town is saved first and carries on.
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
}

run().catch((err) => { console.error(err); fail('Boston could not start. Reload to try again.'); });
