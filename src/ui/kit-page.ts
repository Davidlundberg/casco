import '@fontsource/libre-caslon-text/latin-400.css';
import '@fontsource/libre-caslon-text/latin-700.css';
import './kit.css';
import './styles.css';
import './kit-page.css';
import { btn, h } from './dom';
import { icon, ICON_NAMES } from './icons';

const medal = (n: (typeof ICON_NAMES)[number], label: string, state = '') =>
  h('button', { type: 'button', class: `order ${state}` }, h('span', { class: 'medal' }, icon(n)), h('span', { class: 'tag' }, label));

document.getElementById('kit')!.append(
  h('div', { class: 'swatches' }, ...['wood nailed', 'iron', 'brass', 'linen'].map((m) => h('div', { class: `swatch ${m}` }, m.split(' ')[0]!))),
  h('div', { class: 'row' }, btn('Build', () => {}, { class: 'key brass' }), btn('Not yet', () => {}, { class: 'key iron' }), btn('Start over', () => {}, { class: 'key wood' })),
  h('div', { class: 'row' }, medal('hold', 'Hold', 'on'), medal('volley', 'Volley'), medal('charge', 'Charge', 'off'), medal('fallback', 'Fall back')),
  h('div', { class: 'grid wood nails' }, ...ICON_NAMES.map((n) => h('figure', {}, icon(n), h('figcaption', {}, n)))),
  h('div', { class: 'grid linen' }, ...ICON_NAMES.slice(0, 18).map((n) => h('figure', {}, icon(n), h('figcaption', {}, n)))),
);
