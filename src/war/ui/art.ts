import { h } from '../../ui/dom';
import type { Person, PersonId } from '../types';

/** Who has a painted portrait in public/war/<id>.webp. Add an id here when its picture arrives. */
export const PORTRAITS: readonly PersonId[] = ['adams', 'gage', 'hancock', 'hutchinson', 'knox', 'revere', 'warren', 'washington'];

const NS = 'http://www.w3.org/2000/svg';
export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, ...kids: SVGElement[]) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...kids);
  return el;
}

export type Lean = 'us' | 'mid' | 'crown';
export const leanOf = (lean: number): Lean => (lean >= 34 ? 'us' : lean <= -34 ? 'crown' : 'mid');
export const LEAN_WORDS: Record<Lean, string> = { us: 'with you', mid: 'undecided', crown: 'with the Crown' };

/** shape as well as colour: a star in a disc for ours, a half disc for undecided, a red square with a crown */
export function mark(lean: Lean) {
  const s = svg('svg', { viewBox: '0 0 16 16', class: `w-dot ${lean}`, 'aria-hidden': 'true' });
  const rim = { stroke: '#f6ecd4', 'stroke-width': 1.2 };
  if (lean === 'us') {
    s.append(svg('circle', { cx: 8, cy: 8, r: 7.2, fill: '#3d77bd', ...rim }),
      svg('path', { d: 'M8 3.2l1.3 3 3.2.3-2.4 2.1.7 3.2L8 10.1l-2.8 1.7.7-3.2-2.4-2.1 3.2-.3z', fill: '#fff' }));
  } else if (lean === 'mid') {
    s.append(svg('circle', { cx: 8, cy: 8, r: 7.2, fill: '#e6d29a', ...rim }), svg('path', { d: 'M8 1a7 7 0 0 1 0 14z', fill: '#6b5427' }));
  } else {
    s.append(svg('rect', { x: 1, y: 1, width: 14, height: 14, rx: 2, fill: '#b23020', ...rim }),
      svg('path', { d: 'M3.5 11.5l-.3-6 2.6 2.4L8 4l2.2 3.9 2.6-2.4-.3 6z', fill: '#fff' }));
  }
  return s;
}

const initials = (name: string) => name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2);

/** a painted portrait when there is one, otherwise an engraved medallion with initials */
export function face(p: Person | null | undefined, cls = ''): HTMLElement {
  if (!p) return h('div', { class: `w-face plain ${cls}`, 'aria-hidden': 'true' });
  const engraved = () => {
    const s = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' });
    for (const [r, o] of [[46, .9], [42, .35], [34, .2]] as const) s.append(svg('circle', { cx: 50, cy: 50, r, fill: 'none', stroke: '#f0cd7a', 'stroke-width': r === 46 ? 2 : 1, opacity: o }));
    for (let a = 0; a < 48; a++) {
      const t = (a / 48) * Math.PI * 2;
      s.append(svg('line', { x1: 50 + Math.cos(t) * 36, y1: 50 + Math.sin(t) * 36, x2: 50 + Math.cos(t) * 41, y2: 50 + Math.sin(t) * 41, stroke: '#f0cd7a', 'stroke-width': .8, opacity: .5 }));
    }
    const txt = svg('text', { x: 50, y: 62, 'text-anchor': 'middle', 'font-size': 34, 'font-weight': 700, fill: '#f6e2ab' });
    txt.textContent = initials(p.name);
    s.append(txt);
    return s;
  };
  const box = h('div', { class: `w-face ${cls}`, role: 'img', 'aria-label': p.name });
  if (PORTRAITS.includes(p.id)) {
    const img = h('img', { src: `./war/${p.id}.webp`, alt: '', draggable: 'false' });
    img.addEventListener('error', () => { box.classList.add('engraved'); box.replaceChildren(engraved()); });
    box.append(img);
  } else {
    box.classList.add('engraved');
    box.append(engraved());
  }
  return box;
}
