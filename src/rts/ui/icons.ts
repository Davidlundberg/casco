/** The few icons the old sheet lacks, drawn with the same gradients (ui/icons puts them on the page). */
import { icon, type IconName } from '../../ui/icons';

const g = (id: string) => `url(#k-${id})`;
const O = 'stroke="#2a1a0a" stroke-width="1" stroke-linejoin="round" stroke-linecap="round"';
const EXTRA = {
  trade: `<g ${O}><path d="M3 11h17V6l9 8-9 8v-5H3z" fill="${g('gold')}"/><circle cx="10" cy="24" r="6" fill="${g('silver')}"/></g>`,
  powder: `<g ${O}><path d="M9 6h14c4 6 4 15 0 22H9C5 21 5 12 9 6z" fill="${g('wood')}"/><path d="M7 12h18M7 23h18" fill="none" stroke="#c9d0d4" stroke-width="2"/><ellipse cx="16" cy="6" rx="7" ry="2.500" fill="#2b2622"/><path d="M13 14h6l-3 7z" fill="${g('flame')}"/></g>`,
  bell: `<g ${O}><path d="M16 4c-6 0-8 5-8 11 0 5-2 7-4 9h24c-2-2-4-4-4-9 0-6-2-11-8-11z" fill="${g('gold')}"/><circle cx="16" cy="27" r="3" fill="${g('wood')}"/><path d="M13 2h6v3h-6z" fill="${g('wood')}"/></g>`,
  person: `<g ${O}><circle cx="16" cy="11" r="6" fill="#d9a77e"/><path d="M6 30c0-14 20-14 20 0z" fill="${g('leather')}"/><path d="M7 9q5-1 5-6q4-2 8 0q0 5 5 6q-9 4-18 0z" fill="#2c2018"/></g>`,
  minus: `<path d="M6 13h20v6H6z" fill="${g('gold')}" ${O}/>`,
  plus: `<path d="M13 6h6v7h7v6h-7v7h-6v-7H6v-6h7z" fill="${g('gold')}" ${O}/>`,
  menu: `<g fill="${g('gold')}" ${O}><path d="M6 7h20v4H6zM6 14h20v4H6zM6 21h20v4H6z"/></g>`,
  eye: `<path d="M3 16q13-15 26 0q-13 15-26 0z" fill="${g('linen')}" ${O}/><circle cx="16" cy="16" r="5" fill="${g('leather')}" ${O}/>`,
};
type Extra = keyof typeof EXTRA;
export type Art = IconName | Extra;

export function art(name: Art): SVGElement {
  if (!(name in EXTRA)) return icon(name as IconName);
  if (!document.getElementById('k-defs')) icon('go');
  const t = document.createElement('template');
  t.innerHTML = `<svg class="ico ico-${name}" viewBox="0 0 32 32" aria-hidden="true" focusable="false">${EXTRA[name as Extra]}</svg>`;
  return t.content.firstChild as SVGElement;
}
