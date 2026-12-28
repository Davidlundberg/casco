/** The things that stand on the map: name boards, painted pieces and the Crown's marks. */
import { h } from '../../ui/dom';
import { svg } from '../../war/ui/art';
import { heading, put, shade, sheet, sprite, type Coat } from '../../war/ui/paint';
import type { MapArrow, MapData, MapPiece, MapSpot } from './parts';
import type { SiteId } from '../types';
import { clip, MH, MW, points, type Box, type Pt } from './map-lay';

const num = (n: number) => Math.round(n).toLocaleString('en-US');

/** which way the places beyond the painting lie */
const WAY: Partial<Record<SiteId, 'n' | 'w' | 'e'>> = {
  portsmouth: 'n', ticonderoga: 'w', springfield: 'w', oneida: 'w', stockbridge: 'w', philadelphia: 'w', london: 'e',
};

const EDGE = { stroke: '#1b1006', 'stroke-width': 1.1, 'stroke-linejoin': 'round' };
function icon(cls: string, view: string, ...kids: SVGElement[]) {
  return svg('svg', { viewBox: view, class: cls, 'aria-hidden': 'true' }, ...kids);
}
const keg = (whose: 'us' | 'crown') => icon('c-ic', '0 0 16 16',
  svg('path', { d: 'M3.5 1.5h9c2 4 2 9 0 13h-9c-2-4-2-9 0-13z', fill: whose === 'us' ? '#4b97ea' : '#e0462c', ...EDGE }),
  svg('path', { d: 'M2.4 5h11.2M2.4 11h11.2', stroke: '#f6e2ab', 'stroke-width': 1.5 }));
const works = () => icon('c-ic works', '0 0 16 16',
  svg('path', { d: 'M1 13.500 4.500 5h3L8 8l.5-3h3L15 13.500z', fill: '#c89a5c', ...EDGE }));
const flag = () => icon('c-flag', '0 0 16 20',
  svg('path', { d: 'M3 2v17', stroke: '#f6e2ab', 'stroke-width': 2, 'stroke-linecap': 'round' }),
  svg('path', { d: 'M3.5 2.500h11.500l-3 4 3 4H3.500z', fill: '#3d86d8', stroke: '#f0cd7a', 'stroke-width': 1.200 }));
const cannon = () => icon('c-gun', '0 0 22 16',
  svg('path', { d: 'M2 6.500 18 2l2 4.500L6 11z', fill: '#3a3d42', ...EDGE }),
  svg('circle', { cx: 8, cy: 11, r: 4.200, fill: '#b5894e', ...EDGE }), svg('circle', { cx: 8, cy: 11, r: 1.300, fill: '#1b1006' }));
/** a cocked hat: the governor's friends at work */
const hat = () => icon('c-hat', '0 0 24 18',
  svg('path', { d: 'M1 13C5 12 6 4 12 3s8 8 11 10c-5 3-17 3-22 0z', fill: '#140c06', stroke: '#fbe7c4', 'stroke-width': 1.400, 'stroke-linejoin': 'round' }),
  svg('circle', { cx: 8, cy: 10, r: 2, fill: '#e0462c' }));
export const tradeMark = (sea: boolean, x: number, y: number) => svg('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`, class: 'c-port' },
  svg('circle', { r: 9 }), svg('path', { d: sea ? 'M-6 2h12l-3 4h-6zM0 2v-8l5 6z' : 'M-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M-6 0h12M0-6v12' }));

export function spotButton(id: SiteId) {
  const face = h('span', { class: 'c-face' });
  return h('button', { type: 'button', class: 'c-spot', 'data-spot': id }, face);
}
export function paintSpot(button: HTMLElement, s: MapSpot) {
  const face = button.firstElementChild as HTMLElement;
  const abroad = s.kind !== 'town' && s.kind !== 'fort';
  button.classList.toggle('held', s.held);
  button.classList.toggle('nation', s.kind === 'nation');
  button.classList.toggle('big', s.id === 'boston');
  button.classList.toggle('taken', s.taken);
  const way = WAY[s.id];
  const arrow = way ? h('i', { class: `c-way ${way}`, 'aria-hidden': 'true' }) : null;
  const pips = h('span', { class: 'c-pips', 'aria-hidden': 'true' });
  const takes = s.hat?.takes ?? 0;
  for (let i = 0; i < 3; i++) {
    const dot = i < Math.abs(s.support) ? (s.support > 0 ? 'us' : 'crown') : '';
    // the dots the governor's friends will take: ours go out, or one more turns red
    const goes = s.support > 0 ? i < s.support && i >= s.support - takes : i >= -s.support && i < -s.support + takes;
    pips.append(h('i', { class: `${dot}${goes ? ` goes ${s.support > 0 ? '' : 'gains'}` : ''}` }));
  }
  const marks = [s.store ? keg(s.store) : null, ...Array.from({ length: s.works }, works), s.shut ? h('em', {}, 'shut') : null];
  face.replaceChildren(
    h('span', { class: 'c-name' }, way === 'e' ? null : arrow, h('b', {}, s.name), way === 'e' ? arrow : null),
    ...(abroad ? [] : [h('span', { class: 'c-under' }, pips, ...marks)]),
    ...(s.line ? [h('small', {}, s.line)] : []),
  );
  if (s.held) face.append(flag());
  if (s.hat) face.append(h('span', { class: 'c-hatpin', 'aria-hidden': 'true', 'data-hat': s.hat.id }, hat()));
  button.setAttribute('aria-label', [s.name,
    abroad ? '' : s.support > 0 ? `${s.support} of 3 with you` : s.support < 0 ? `${-s.support} of 3 with the Crown` : 'undecided',
    s.held ? 'you hold it' : '', s.store ? `${s.store === 'us' ? 'your' : 'the Crown’s'} powder store` : '',
    s.works ? `earthworks ${s.works}` : '', s.shut ? 'port shut' : '', s.route ? 'trade route' : '', s.hat ? 'the governor’s friends are coming' : '', s.line ?? ''].filter(Boolean).join(', '));
}

export interface PieceView { el: HTMLButtonElement; cv: HTMLCanvasElement | null; count: HTMLElement | null; key: string }
export function pieceView(p: MapPiece): PieceView {
  const el = h('button', { type: 'button', class: `c-piece ${p.kind}`, 'data-piece': p.id });
  if (p.kind === 'person') {
    el.append(h('img', { src: `./war/${p.id}.webp`, alt: '', draggable: 'false' }));
    return { el, cv: null, count: null, key: '' };
  }
  const cv = sheet(46, 34).c, count = h('b');
  el.append(cv, count);
  return { el, cv, count, key: '' };
}
export function paintPiece(v: PieceView, p: MapPiece) {
  v.el.classList.toggle('picked', p.picked);
  v.el.classList.toggle('sent', p.tick);
  v.el.setAttribute('aria-pressed', String(p.picked));
  v.el.setAttribute('aria-label', p.kind === 'person' ? `${p.name}${p.tick ? ', has orders' : ''}`
    : `${p.name}, ${num(p.men)} men${p.guns ? ', with cannon' : ''}${p.tick ? ', has orders' : ''}`);
  const key = `${p.men} ${p.tick} ${p.guns}`;
  if (v.key === key) return false;
  v.key = key;
  v.el.querySelectorAll('.c-tick, .c-gun').forEach((n) => n.remove());
  if (p.tick) v.el.append(h('i', { class: 'c-tick', 'aria-hidden': 'true' }, '✓'));
  if (p.guns) v.el.append(cannon());
  if (v.count) v.count.textContent = num(p.men);
  return true;
}

/** on the front piece of a fan: how many stand there */
export function count(el: HTMLElement, n: number) {
  let mark = el.querySelector<HTMLElement>('.c-n');
  if (n < 2) { mark?.remove(); return; }
  if (!mark) el.append(mark = h('i', { class: 'c-n', 'aria-hidden': 'true' }));
  mark.textContent = `${n}`;
}

/** the flag run up over a town that has just changed hands */
export function flip(ours: boolean): HTMLElement {
  return h('i', { class: `c-flip ${ours ? 'us' : 'crown'}`, 'aria-hidden': 'true' }, icon('c-flipflag', '0 0 34 40',
    svg('path', { d: 'M5 3v35', stroke: '#f6e2ab', 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svg('path', { d: 'M6 4c7-3 12 4 26 1l-6 9 6 9c-14 3-19-4-26-1z', fill: ours ? '#3d86d8' : '#d5321f', stroke: '#fff1c4', 'stroke-width': 1.8, 'stroke-linejoin': 'round' })));
}

/** false while the painted sheets have not arrived */
export function drawMen(v: PieceView, p: MapPiece, walking: { dx: number; dy: number; step: number } | null): boolean {
  if (!v.cv) return true;
  const g = v.cv.getContext('2d')!;
  const res = v.cv.width / 46;
  g.setTransform(res, 0, 0, res, 0, 0);
  g.clearRect(0, 0, 46, 34);
  const ours = p.kind === 'company';
  const n = p.men >= 1200 ? 5 : p.men >= 600 ? 4 : 3;
  const { row, mirror } = walking ? heading(walking.dx, walking.dy) : { row: 1, mirror: !ours };
  const spots = ([[15, 27], [31, 28], [23, 32], [7, 33], [39, 33]] as [number, number][]).slice(0, n).sort((a, b) => a[1] - b[1]);
  return spots.every(([x, y], i) => {
    const coat: Coat = !ours ? 'regular' : i % 2 ? 'minuteman' : 'militia';
    const s = sprite(`${coat}_${row}_${walking ? [1, 2, 3, 2][(walking.step + i) % 4] : 0}`);
    if (!s) return false;
    shade(g, x, y, 5, 2);
    put(g, s, x, y, .42, mirror);
    return true;
  });
}

/** the label of a march */
export function intentButton(a: MapArrow) {
  return h('button', { type: 'button', class: 'c-tag', 'data-arrow': a.id });
}
export function paintIntent(el: HTMLElement, a: MapArrow) {
  el.setAttribute('aria-label', `The Crown: ${a.label}`);
  el.replaceChildren(h('span', {}, h('b', {}, a.label)));
}

/** ships under sail, with their number and when they land */
export function fleetButton() {
  return h('button', { type: 'button', class: 'c-fleet', 'data-fleet': true });
}
const ship = () => icon('c-ship', '0 0 30 26',
  svg('path', { d: 'M15 2v17M7 6v13', stroke: '#3d2616', 'stroke-width': 1.5 }),
  svg('path', { d: 'M16 3c8 2 10 8 9 13h-9zM14 4c-5 3-5 8-4 12h4zM7 7c-4 3-5 6-5 9h5z', fill: '#f6ecd4', ...EDGE }),
  svg('path', { d: 'M1 18h28l-5 7H7z', fill: '#7a2012', ...EDGE }),
  svg('path', { d: 'M15 2l7 2-7 2.500z', fill: '#e0462c' }));
export function paintFleet(el: HTMLElement, f: NonNullable<MapData['fleet']>) {
  el.setAttribute('aria-label', `The Crown: ${num(f.men)} regulars at sea, ${f.when}`);
  el.replaceChildren(h('span', {}, h('span', { class: 'c-ships' }, ship(), ship(), ship()), h('b', {}, `${num(f.men)} men`), h('small', {}, f.when)));
}

/** the red arrow of a march: a little to one side of the road, and stopping short of both pins. The head is drawn apart, over everything */
export function marchShapes(way: Pt[], boards: Box[]): [SVGElement[], SVGElement] {
  const side = way.map((p, i) => {
    const q = way[Math.min(i + 1, way.length - 1)]!, o = way[Math.max(i - 1, 0)]!;
    const len = Math.hypot(q.x - o.x, q.y - o.y) || 1;
    return { x: p.x - (q.y - o.y) / len * 7, y: p.y + (q.x - o.x) / len * 7 };
  });
  // the head stops short of any name it would lie on
  const hits = (p: Pt) => boards.some(([l, t, r, b]) => p.x > l && p.x < r && p.y > t && p.y < b);
  let tail = 9;
  while (tail < 90 && hits(clip(side, 0, tail).at(-1)!)) tail += 6;
  const body = clip(side, 12, tail + 15);
  const tip = clip(side, 0, tail).at(-1)!, prev = body.at(-1)!;
  const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
  const wing = (k: number) => ({ x: tip.x - Math.cos(ang + k) * 21, y: tip.y - Math.sin(ang + k) * 21 });
  return [
    [svg('polyline', { class: 'c-arrow edge', points: points(body) }), svg('polyline', { class: 'c-arrow', points: points(body) })],
    svg('polygon', { class: 'c-head', points: points([tip, wing(-.5), wing(.5)]) }),
  ];
}

/** hangs the painting of the season in the box, once it has arrived; spring is painted as summer */
export function painter(box: HTMLElement): (season: MapData['season']) => void {
  const loading = new Map<string, Promise<HTMLImageElement | null>>();
  let wanted = '';
  return (season) => {
    const name = season === 'autumn' ? 'map' : season === 'winter' ? 'map-winter' : 'map-summer';
    if (name === wanted) return;
    wanted = name;
    let p = loading.get(name);
    if (!p) {
      const img = h('img', { alt: '', width: MW, height: MH, draggable: 'false', class: 'c-paint' });
      img.src = `./war/${name}.webp`;
      loading.set(name, (p = img.decode().then(() => img, () => { loading.delete(name); return null; })));
    }
    void p.then((img) => { if (wanted === name && img) box.replaceChildren(img); });
  };
}
