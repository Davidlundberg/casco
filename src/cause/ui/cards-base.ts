/** The pieces every card and sheet is built from. */
import { btn, h } from '../../ui/dom';
import type { Card, Game, PersonId, SiteId } from '../types';

export type FaceId = NonNullable<Card['by']>;
const FACES: Record<FaceId, string> = {
  franklin: 'Benjamin Franklin', adams: 'Samuel Adams', jadams: 'John Adams', revere: 'Paul Revere', hancock: 'John Hancock',
  warren: 'Joseph Warren', knox: 'Henry Knox', washington: 'George Washington', gage: 'General Gage', hutchinson: 'Governor Hutchinson',
};

export function portrait(id: FaceId | PersonId): HTMLImageElement {
  return h('img', { class: 'k-face', src: `war/${id}.webp`, alt: FACES[id], draggable: 'false' });
}

/** Three steps: above 0 blue (with us), below 0 red (with the Crown). */
export function pips(n: number): HTMLSpanElement {
  const word = n === 0 ? 'undecided' : `${Math.abs(n)} of 3 with ${n > 0 ? 'you' : 'the Crown'}`;
  return h('span', { class: 'k-pips', role: 'img', 'aria-label': word },
    ...[0, 1, 2].map((i) => h('i', { class: i < n ? 'us' : i < -n ? 'crown' : null })));
}

/** London's four lights; `half` lights half of the next one. */
export function lights(n: number, half = false): HTMLSpanElement {
  return h('span', { class: 'k-lights', role: 'img', 'aria-label': `${n}${half ? ' and a half' : ''} of 4 lights` },
    ...[0, 1, 2, 3].map((i) => h('i', { class: i < n ? 'on' : i === n && half ? 'half' : null })));
}

const SHAPES = {
  shield: ['0 0 24 28', 'M12 1.5 22.5 5v8c0 7-4.6 11.4-10.5 13.5C6.100 24.400 1.500 20 1.500 13V5Z'],
  arrow: ['0 0 40 20', 'M2 7h23V1.500L38.500 10 25 18.500V13H2Z'],
  star: ['0 0 24 24', 'm12 2 2.900 6.300 6.900.800-5.100 4.700 1.400 6.800L12 17.200l-6.100 3.400 1.400-6.800L2.200 9.100l6.900-.800Z'],
} as const;

export function shape(kind: keyof typeof SHAPES, cls: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', SHAPES[kind][0]);
  svg.setAttribute('class', `k-shape ${cls}`);
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', SHAPES[kind][1]);
  svg.append(path);
  return svg;
}

/** The thirteen towns as shields; the ninth carries the mark to reach. */
export function shields(held: number, need: number, of: number): HTMLElement {
  return h('div', { class: 'k-shields', role: 'img', 'aria-label': `${held} of ${of} towns held, ${need} to win` },
    ...Array.from({ length: of }, (_, i) => shape('shield', `${i < held ? 'held' : ''} ${i === need - 1 ? 'need' : ''}`)));
}

export function siteName(g: Game, id: SiteId): string {
  if (id === 'london') return 'London';
  if (id === 'philadelphia') return 'Philadelphia';
  return id === 'stockbridge' || id === 'oneida' ? g.nations[id].name : g.places[id].name;
}

/** A double tap must never answer the next card. */
const DEAF_MS = 400;
export function guard(el: HTMLElement): HTMLElement {
  const born = performance.now();
  el.addEventListener('click', (e) => {
    if (performance.now() - born >= DEAF_MS) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  return el;
}

export interface SheetParts {
  cls?: string;
  head?: (Node | null)[];
  body: (Node | null)[];
  keys?: (Node | null)[];
  /** a sheet that can be put away: a tap beside it closes it too */
  close?: () => void;
}
/** A linen card over a dimmed screen: a head, a middle that scrolls if it must, and keys that stay put. */
export function sheet(p: SheetParts): HTMLElement {
  const some = (a: (Node | null)[] = []) => a.filter((n): n is Node => n !== null);
  const head = some(p.head), keys = some(p.keys);
  const el = h('div', { class: `k-veil ${p.cls ?? ''}` },
    h('section', { class: 'k-card linen', role: 'dialog', 'aria-modal': 'true' },
      head.length ? h('header', { class: 'k-head' }, ...head) : null,
      h('div', { class: 'k-body' }, ...some(p.body)),
      keys.length ? h('footer', { class: 'k-keys' }, ...keys) : null));
  const { close } = p;
  if (close) el.addEventListener('click', (e) => { if (e.target === el) close(); });
  return guard(el);
}

export const brassKey = (label: string, onclick: () => void, attrs: Record<string, string> = {}) =>
  btn(label, onclick, { class: 'k-key brass', ...attrs });
export const ironKey = (label: string, onclick: () => void, attrs: Record<string, string> = {}) =>
  btn(label, onclick, { class: 'k-key iron', ...attrs });
export const closeKey = (close: () => void) => brassKey('Close', close, { 'data-close': '' });

export const heading = (title: string, sub?: string, pic?: Node): Node[] => [
  h('div', { class: pic ? 'k-who' : 'k-title' }, pic ?? null, h('div', {}, h('h1', {}, title), sub ? h('small', {}, sub) : null)),
];
