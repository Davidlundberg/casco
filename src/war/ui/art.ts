import { h } from '../../ui/dom';
import type { Person, PersonId, Stores, Turn, Road } from '../types';

/** Who has a painted portrait in public/war/<id>.webp. Add an id here when its picture arrives. */
export const PORTRAITS: readonly PersonId[] = ['adams', 'church', 'franklin', 'gage', 'hancock', 'hutchinson', 'jadams', 'knox', 'revere', 'warren', 'washington'];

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

/** the painted picture that stands for each building the rules can name, and how wide it is on the map */
export const BUILDING: Record<string, { art: string; w: number }> = {
  wharf: { art: 'wharf', w: 96 }, fishery: { art: 'fisherhouse', w: 80 }, shipyard: { art: 'shipyard', w: 92 }, meeting: { art: 'meetinghouse', w: 88 },
  press: { art: 'printshop', w: 84 }, committee: { art: 'gambrel', w: 74 }, powder: { art: 'powdermill', w: 92 }, smithy: { art: 'smithy', w: 84 },
  drill: { art: 'amcamp', w: 100 }, storehouse: { art: 'warehouse', w: 74 }, battery: { art: 'battery', w: 88 }, hospital: { art: 'barn', w: 78 },
  cellars: { art: 'kegs', w: 52 }, watch: { art: 'tower', w: 52 }, fur: { art: 'post', w: 80 }, works: { art: 'earthwork', w: 96 },
};

export type Season = 'Spring' | 'Summer' | 'Autumn' | 'Winter';
/** which painting of the year to show: the turn's own season in peace, its month's in war */
export function seasonOf(t: Turn): Season {
  if (t.name === 'Spring' || t.name === 'Summer' || t.name === 'Autumn' || t.name === 'Winter') return t.name;
  if (/^(March|April|May)$/.test(t.name)) return 'Spring';
  if (/^(June|July|August)$/.test(t.name)) return 'Summer';
  if (/^(September|October|November)$/.test(t.name)) return 'Autumn';
  return 'Winter';
}

const grad = (id: string, a: string, b: string) => {
  const g = svg('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 1 });
  g.append(svg('stop', { offset: 0, 'stop-color': a }), svg('stop', { offset: 1, 'stop-color': b }));
  return svg('defs', {}, g);
};
const edge = { stroke: '#1b1006', 'stroke-width': 1.1, 'stroke-linejoin': 'round' };
let ids = 0;
/** a small painted object for each of the three stores */
export function storeIcon(kind: keyof Stores, cls = '') {
  const id = `ic${++ids}`;
  const s = svg('svg', { viewBox: '0 0 24 24', class: `w-ic ${cls}`, role: 'img', 'aria-label': kind });
  if (kind === 'coin') {
    s.append(grad(id, '#fff0ae', '#a97b25'), svg('circle', { cx: 12, cy: 12, r: 9.5, fill: `url(#${id})`, ...edge }),
      svg('circle', { cx: 12, cy: 12, r: 6.6, fill: 'none', stroke: '#8a6420', 'stroke-width': 1 }),
      svg('path', { d: 'M8.5 14.8 8 9.4l2.6 2.2L12 8.4l1.4 3.2L16 9.4l-.5 5.4z', fill: '#7a5516' }));
  } else if (kind === 'powder') {
    s.append(grad(id, '#c98a4c', '#5a3416'), svg('path', { d: 'M6 4.5h12c2.4 4.7 2.4 10.3 0 15H6c-2.4-4.7-2.4-10.3 0-15z', fill: `url(#${id})`, ...edge }),
      svg('path', { d: 'M4.7 8.2h14.6M4.7 15.8h14.6', stroke: '#2c2e31', 'stroke-width': 1.8 }),
      svg('path', { d: 'M9 10.4h6v3.2H9z', fill: '#2b1d10' }));
  } else {
    s.append(grad(id, '#fdf3d4', '#c9ad70'), svg('path', { d: 'M5 4h12a2.5 2.5 0 0 1 2.5 2.5V8H16v11.5a2 2 0 0 1-2 2H5a2.5 2.5 0 0 1-2.5-2.5V18H6V6a2 2 0 0 0-1-2z', fill: `url(#${id})`, ...edge }),
      svg('path', { d: 'M8.5 8.5h5M8.5 11.5h5M8.5 14.5h3.4', stroke: '#6a4c1e', 'stroke-width': 1.1 }),
      svg('circle', { cx: 15.5, cy: 17.5, r: 2.6, fill: '#8e2a17', ...edge }));
  }
  return s;
}

export const ROAD_NAMES: Record<Road['id'], string> = { arms: 'By arms', purse: 'By the purse', union: 'By union' };
/** which road something serves: crossed swords, a purse, two linked rings */
export function roadMark(road: Road['id'], cls = '') {
  const s = svg('svg', { viewBox: '0 0 24 24', class: `w-road ${road} ${cls}`, role: 'img', 'aria-label': ROAD_NAMES[road] });
  s.append(svg('circle', { cx: 12, cy: 12, r: 11, fill: road === 'arms' ? '#8e2a17' : road === 'purse' ? '#8a6620' : '#24507f', stroke: '#f0cd7a', 'stroke-width': 1.3 }));
  if (road === 'arms') {
    s.append(svg('path', { d: 'M6 6l9.5 9.5M18 6l-9.5 9.5', stroke: '#fff4d8', 'stroke-width': 2, 'stroke-linecap': 'round' }),
      svg('path', { d: 'M13.6 18.2l4.6-4.6M5.8 13.6l4.6 4.6', stroke: '#fff4d8', 'stroke-width': 2, 'stroke-linecap': 'round' }));
  } else if (road === 'purse') {
    s.append(svg('path', { d: 'M9.5 6h5l-1.4 3c3 1.3 4.6 3.6 4.6 6 0 2.6-2.4 3.6-5.700 3.6S6.3 17.600 6.3 15c0-2.400 1.600-4.700 4.600-6z', fill: '#fff4d8' }),
      svg('path', { d: 'M9.800 9.200h4.400', stroke: '#8a6620', 'stroke-width': 1.300 }));
  } else {
    s.append(svg('circle', { cx: 9.3, cy: 12, r: 4.2, fill: 'none', stroke: '#fff4d8', 'stroke-width': 2 }), svg('circle', { cx: 14.7, cy: 12, r: 4.2, fill: 'none', stroke: '#fff4d8', 'stroke-width': 2 }));
  }
  return s;
}
/** our ring of eyes */
export function eye(cls = '') {
  const s = svg('svg', { viewBox: '0 0 20 14', class: `w-eye ${cls}`, role: 'img', 'aria-label': 'your eyes are here' });
  s.append(svg('path', { d: 'M1 7C4 2 7 1 10 1s6 1 9 6c-3 5-6 6-9 6S4 12 1 7z', fill: '#f6ecd4', stroke: '#1b1006', 'stroke-width': 1.2 }),
    svg('circle', { cx: 10, cy: 7, r: 3.6, fill: '#24507f' }), svg('circle', { cx: 10, cy: 7, r: 1.6, fill: '#0b0704' }));
  return s;
}
