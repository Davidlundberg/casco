import { registerSW } from 'virtual:pwa-register';
import '@fontsource/libre-caslon-text/latin-400.css';
import '@fontsource/libre-caslon-text/latin-400-italic.css';
import '@fontsource/libre-caslon-text/latin-700.css';
import '../../ui/kit.css';
import './cause.css';
import { createApp } from './app';
import { sim } from '../sim';

const q = new URLSearchParams(location.search);
const test = q.get('test') === '1';
const app = createApp(document.getElementById('cause')!, sim, { seed: test && q.has('seed') ? Number(q.get('seed')) : undefined });
if (test) Object.defineProperty(window, '__cause', { value: { get g() { return app.g; }, sim, speed: app.speed } });

// every step is saved, so a new version is taken the next time the game is put away
let stale = false;
registerSW({
  immediate: true,
  onNeedReload: () => { stale = true; },
  onRegisteredSW: (_url, reg) => {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg?.update().catch(() => { /* offline */ });
      else if (stale) location.reload();
    });
  },
});
