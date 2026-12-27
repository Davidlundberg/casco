/**
 * The painted map of the eight places: drag and pinch, name boards, pieces and the Crown's arrows.
 * Everything that stands on it is laid out so that no board, piece or label hides another.
 */
import { h } from '../../ui/dom';
import { storeIcon, svg } from '../../war/ui/art';
import { heading, loadPaint, put, shade, sheet, sprite, type Coat } from '../../war/ui/paint';
import type { PlaceId } from '../types';
import { num } from './words';

/** the painting's own size, and where each place is painted (as in the campaign's map) */
const MW = 1024, MH = 1536;
const AT: Record<PlaceId, [number, number]> = {
  boston: [740, 625], charlestown: [735, 410], cambridge: [372, 545], concord: [372, 340],
  salem: [690, 250], worcester: [295, 725], plymouth: [592, 940], providence: [170, 1115],
};
/** the bend of each road, as the point it leans toward on the painting; chosen so no road seems to run through a third town */
const BEND: Record<string, [number, number]> = {
  'boston-cambridge': [560, 655], 'boston-charlestown': [682, 515], 'cambridge-charlestown': [540, 415], 'charlestown-salem': [655, 325],
  'cambridge-concord': [408, 445], 'cambridge-worcester': [360, 660], 'concord-worcester': [165, 505], 'cambridge-plymouth': [545, 715],
  'cambridge-providence': [425, 865], 'plymouth-providence': [400, 1105], 'providence-worcester': [130, 900],
};
/** one road as points on the painting, from the first place to the second */
function track(a: PlaceId, b: PlaceId): [number, number][] {
  const p = AT[a], q = AT[b];
  const c = BEND[a < b ? `${a}-${b}` : `${b}-${a}`] ?? [(p[0] + q[0]) / 2 + 30, (p[1] + q[1]) / 2];
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16, u = 1 - t;
    return [u * u * p[0] + 2 * u * t * c[0] + t * t * q[0], u * u * p[1] + 2 * u * t * c[1] + t * t * q[1]];
  });
}
const MAX_SCALE = 1.5;
const SLOP = 10;

type Off = [number, number];
/** where a place's board, its companies, the Crown's men and our people like to stand, in screen pixels from the pin */
const SPOT: Record<PlaceId, { board: Off[]; force: Off[]; folk: Off }> = {
  salem: { board: [[-62, -6], [0, -34]], force: [[24, 46], [-32, 44]], folk: [-28, 42] },
  concord: { board: [[-58, -4], [0, -36]], force: [[42, 4], [-40, 52]], folk: [-30, 40] },
  charlestown: { board: [[-66, -4], [0, -34]], force: [[2, -48], [-40, 44]], folk: [-30, 36] },
  cambridge: { board: [[-62, 2], [0, 34]], force: [[40, -6], [-30, 52]], folk: [30, 42] },
  boston: { board: [[-52, 8], [-20, 30]], force: [[8, -50], [-60, 54]], folk: [-84, 70] },
  worcester: { board: [[-56, -6], [0, 34]], force: [[20, 46], [46, 4]], folk: [-38, 46] },
  plymouth: { board: [[62, -4], [0, 32]], force: [[-42, 8], [8, 52]], folk: [30, 46] },
  providence: { board: [[68, -2], [30, -36]], force: [[20, -48], [44, 40]], folk: [72, -42] },
};

export interface MapPlace { id: PlaceId; name: string; roads: PlaceId[]; support: number; committee: boolean; store: boolean; works: number; port: boolean }
export interface MapPiece {
  id: string; kind: 'company' | 'crown' | 'garrison' | 'leader'; at: PlaceId; name: string; men: number;
  tick: boolean; picked: boolean;
}
export interface MapArrow { key: string; path: PlaceId[]; label: string; sure: boolean; bySea: boolean; text: string }
export interface MapData {
  places: MapPlace[]; pieces: MapPiece[]; arrows: MapArrow[];
  /** where each ordered piece is going, road by road */
  lines: { piece: string; path: PlaceId[] }[];
  can: PlaceId[];
  /** places two or three roads off, where a company would arrive tired */
  far: PlaceId[];
  lit: PlaceId[];
  /** where the piece in hand stands: never dimmed */
  here: PlaceId | null;
  season: 'autumn' | 'winter' | 'summer';
}

interface Pt { x: number; y: number }
interface Cam { s: number; x: number; y: number }
type Box = [number, number, number, number];
interface PieceItem { p: MapPiece; el: HTMLButtonElement; cv: HTMLCanvasElement | null; label: HTMLElement | null; count: HTMLElement | null; slide: { path: PlaceId[]; t: number; ms: number } | null; step: number; key: string; dir: Pt }
interface PlaceItem { p: MapPlace; el: HTMLButtonElement; pin: HTMLElement; key: string; pos: Pt }

export interface MapView {
  el: HTMLElement;
  set(d: MapData): void;
  /** the bars: how much of the top and foot they cover */
  setFree(top: number, bottom: number): void;
  /** frame the whole country between the bars */
  home(): void;
  travel(piece: string, from: PlaceId, to: PlaceId, ms: number): void;
  flash(place: PlaceId): void;
  settle(): void;
  frame(dt: number): void;
}

export function createMap(on: { place(id: PlaceId): void; piece(id: string): void; arrow(key: string): void; empty(): void }): MapView {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const paints = h('div', { class: 'r-paints' });
  const land = h('div', { class: 'r-land' }, paints);
  const lines = svg('svg', { class: 'r-lines', 'aria-hidden': 'true' });
  const marks = h('div', { class: 'r-marks' });
  /* the arrowheads lie over the pieces, so it is always plain where the Crown is going */
  const heads = svg('svg', { class: 'r-lines r-heads', 'aria-hidden': 'true' });
  const el = h('div', { class: 'r-map', role: 'application', 'aria-label': 'Map of the country around Boston' }, land, lines, marks, heads);

  let W = 0, H = 0, freeTop = 0, freeBottom = 0, dirty = true;
  const cam: Cam = { s: .55, x: 0, y: 0 };
  let data: MapData | null = null;
  const places = new Map<PlaceId, PlaceItem>();
  const pieces = new Map<string, PieceItem>();
  const tags = new Map<string, HTMLButtonElement>();
  let waiting: (() => boolean)[] = [];
  let retry = 0;
  const paint = (draw: () => boolean) => { if (!draw()) waiting.push(draw); };

  const minScale = () => Math.max(W / MW, (H - freeTop - freeBottom) / MH);
  function limit() {
    cam.s = Math.min(MAX_SCALE, Math.max(minScale(), cam.s));
    cam.x = Math.min(0, Math.max(W - MW * cam.s, cam.x));
    cam.y = Math.min(freeTop, Math.max(H - freeBottom - MH * cam.s, cam.y));
  }
  function measure() {
    const r = el.getBoundingClientRect();
    const changed = Math.round(r.width) !== W || Math.round(r.height) !== H;
    W = Math.round(r.width); H = Math.round(r.height);
    return changed;
  }
  function home() {
    measure();
    if (!W) return;
    const xs = Object.values(AT).map((a) => a[0]), ys = Object.values(AT).map((a) => a[1]);
    const lo = Math.min(...ys), hi = Math.max(...ys), left = Math.min(...xs), right = Math.max(...xs);
    const room = H - freeTop - freeBottom;
    cam.s = Math.max(minScale(), Math.min((W - 80) / (right - left), (room - 66) / (hi - lo)));
    cam.x = W / 2 - (left + right) / 2 * cam.s;
    cam.y = freeTop + room / 2 - (lo + hi) / 2 * cam.s + 6;
    limit();
    dirty = true;
  }

  const onScreen = (id: PlaceId): Pt => ({ x: AT[id][0] * cam.s + cam.x, y: AT[id][1] * cam.s + cam.y });
  /** a way through several places, following the bends of the roads */
  const winding = (way: PlaceId[]): Pt[] => way.length < 2 ? way.map(onScreen)
    : way.slice(1).flatMap((b, i) => track(way[i]!, b).slice(i ? 1 : 0).map(([x, y]) => ({ x: x * cam.s + cam.x, y: y * cam.s + cam.y })));
  /** points along every road, so boards and pieces can keep off them */
  let paved: Pt[] = [];
  function road(from: PlaceId, to: PlaceId): PlaceId[] {
    const back = new Map<PlaceId, PlaceId>();
    const queue: PlaceId[] = [from];
    for (let i = 0; i < queue.length; i++) {
      for (const next of places.get(queue[i]!)?.p.roads ?? []) {
        if (next !== from && !back.has(next)) { back.set(next, queue[i]!); queue.push(next); }
      }
    }
    if (!back.has(to)) return [from, to];
    const way = [to];
    while (way[0] !== from) way.unshift(back.get(way[0]!)!);
    return way;
  }
  function along(pts: Pt[], t: number): Pt & { dx: number; dy: number } {
    const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y));
    let d = lens.reduce((a, b) => a + b, 0) * t;
    for (let i = 0; i < lens.length; i++) {
      if (d <= lens[i]! || i === lens.length - 1) {
        const k = lens[i] ? Math.min(1, d / lens[i]!) : 1, dx = pts[i + 1]!.x - pts[i]!.x, dy = pts[i + 1]!.y - pts[i]!.y;
        return { x: pts[i]!.x + dx * k, y: pts[i]!.y + dy * k, dx, dy };
      }
      d -= lens[i]!;
    }
    return { ...pts[0]!, dx: 0, dy: 0 };
  }
  const ease = (t: number) => (t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
  /** the line with `head` px cut from its start and `tail` px from its end */
  function clip(way: Pt[], head: number, tail: number): Pt[] {
    const total = way.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - way[i]!.x, p.y - way[i]!.y), 0) || 1;
    const from = Math.min(.3, head / total), to = 1 - Math.min(.45, tail / total);
    const out: Pt[] = [along(way, from)];
    let d = 0;
    for (let i = 1; i < way.length; i++) {
      d += Math.hypot(way[i]!.x - way[i - 1]!.x, way[i]!.y - way[i - 1]!.y);
      if (d / total > from && d / total < to) out.push(way[i]!);
    }
    out.push(along(way, to));
    return out;
  }
  const move = (node: HTMLElement, x: number, y: number) => { node.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; };
  const pts = (list: Pt[]) => list.map((p) => `${p.x.toFixed(0)},${p.y.toFixed(0)}`).join(' ');

  /**
   * The cheapest spot that hides nothing already placed. `cost` says how far it is from where the thing belongs.
   */
  function clear(wants: Pt[], near: Pt, w: number, hh: number, taken: Box[], cost: (p: Pt) => number): Pt {
    // what has been dragged out of sight is left where it belongs; what is in sight stays between the bars
    const seen = near.x > -10 && near.x < W + 10 && near.y > freeTop - 10 && near.y < H - freeBottom + 10;
    const free = (p: Pt) => {
      const l = p.x - w / 2, r = p.x + w / 2, t = p.y - hh / 2, b = p.y + hh / 2;
      if (seen && (l < 2 || r > W - 2 || t < freeTop + 1 || b > H - freeBottom - 1)) return false;
      return !taken.some(([a, c, d, e]) => a < r && d > l && c < b && e > t);
    };
    let found: Pt | null = null, best = Infinity;
    const consider = (p: Pt, bonus: number) => {
      let c = cost(p) - bonus;
      if (c >= best || !free(p)) return;
      for (const r of paved) if (Math.abs(r.x - p.x) < w / 2 && Math.abs(r.y - p.y) < hh / 2) c += 5;
      if (c < best) { found = p; best = c; }
    };
    wants.forEach((p, i) => consider(p, 12 - i * 3));
    for (let r = 20; r <= 220; r += 4) {
      if (r - 90 > best) break;
      for (let k = 0; k < 36; k++) consider({ x: near.x + Math.cos(k * Math.PI / 18) * r, y: near.y + Math.sin(k * Math.PI / 18) * r }, 0);
    }
    const at: Pt = found ?? wants[0] ?? near;
    taken.push([at.x - w / 2 - 1, at.y - hh / 2 - 1, at.x + w / 2 + 1, at.y + hh / 2 + 1]);
    return at;
  }
  /** how far from its own pin, with a heavy price for sitting nearer to somebody else's */
  function belongs(own: PlaceId): (p: Pt) => number {
    const pin = onScreen(own);
    const others = [...places.keys()].filter((id) => id !== own).map(onScreen);
    return (p) => {
      const d = Math.hypot(p.x - pin.x, p.y - pin.y);
      const other = Math.min(...others.map((o) => Math.hypot(p.x - o.x, p.y - o.y)));
      return d + 4 * Math.max(0, d + 8 - other);
    };
  }
  function stand(node: HTMLElement, at: Pt, w: number, hh: number) {
    move(node, at.x - w / 2, at.y - hh / 2);
  }

  // smaller on a short phone, as the stylesheet has them
  const sizeOf = (k: MapPiece['kind']): [number, number] => {
    const short = matchMedia('(max-height: 700px)').matches;
    if (k === 'leader') return short ? [44, 44] : [46, 46];
    if (k === 'company') return short ? [54, 58] : [62, 66];
    return short ? [52, 54] : [58, 60];
  };

  function draw() {
    if (!data) return;
    land.style.transform = `translate3d(${cam.x}px,${cam.y}px,0) scale(${cam.s})`;
    const taken: Box[] = [];
    const under: SVGElement[] = [];
    const over: SVGElement[] = [];
    const tips: SVGElement[] = [];
    // the roads themselves, so it is plain what joins what: every dark edge first, then every track over them
    const edges: SVGElement[] = [], dust: SVGElement[] = [];
    paved = [];
    for (const item of places.values()) {
      item.pos = onScreen(item.p.id);
      for (const n of item.p.roads) {
        if (item.p.id > n) continue;
        const way = winding([item.p.id, n]);
        const data_ = { points: pts(way), 'data-road': `${item.p.id}-${n}` };
        edges.push(svg('polyline', { class: 'r-road edge', points: data_.points }));
        dust.push(svg('polyline', { class: 'r-road', ...data_ }));
        for (let i = 1; i < way.length; i++) for (let k = 0; k < 2; k++) paved.push({ x: way[i - 1]!.x + (way[i]!.x - way[i - 1]!.x) * k / 2, y: way[i - 1]!.y + (way[i]!.y - way[i - 1]!.y) * k / 2 });
      }
    }
    under.push(...edges, ...dust);
    for (const item of places.values()) {
      move(item.pin, item.pos.x, item.pos.y);
      taken.push([item.pos.x - 8, item.pos.y - 8, item.pos.x + 8, item.pos.y + 8]);
    }
    for (const item of places.values()) {
      const face = item.el.firstElementChild as HTMLElement;
      const w = Math.max(48, face.offsetWidth), hh = face.offsetHeight || 38;
      const p = item.pos;
      const wants = SPOT[item.p.id].board.map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy }));
      const at = clear(wants, p, w, hh, taken, belongs(item.p.id));
      stand(item.el, at, item.el.offsetWidth || w, item.el.offsetHeight || 48);
    }

    // the Crown's arrows lie beneath the pieces; their labels are placed after the pieces
    const live = new Set<string>();
    const label = (key: string, spots: Pt[], near: Pt) => {
      const tag = tags.get(key)!;
      const face = tag.firstElementChild as HTMLElement;
      const w = Math.max(48, face.offsetWidth), hh = Math.max(44, face.offsetHeight);
      const at = clear(spots, near, w, hh, taken, (p) => Math.min(...spots.map((q) => Math.hypot(p.x - q.x, p.y - q.y))));
      stand(tag, at, tag.offsetWidth || w, tag.offsetHeight || hh);
      live.add(key);
    };
    const tagged: { key: string; mid: Pt[]; anchor: Pt }[] = [];
    for (const a of data.arrows) {
      let way = a.bySea ? a.path.map(onScreen) : winding(a.path);
      // a sail bends out over the water, so it is never taken for a road
      if (a.bySea && way.length === 2) {
        const [from, to] = way as [Pt, Pt], bend = Math.min(64, W - 14 - Math.max(from.x, to.x));
        // the way home bends further out, clear of the Charlestown road
        const home = a.path[a.path.length - 1] === 'boston';
        const c = { x: Math.max(from.x, to.x) + bend * 2 - (home ? 0 : 20), y: (from.y + to.y) / 2 };
        way = [0, .2, .4, .6, .8, 1].map((t) => ({ x: (1 - t) ** 2 * from.x + 2 * t * (1 - t) * c.x + t * t * to.x, y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * c.y + t * t * to.y }));
      }
      // no road to draw (the arrests): the mark takes its place by the city before the pieces do
      if (way.length < 2) { const p = way[0]!; label(a.key, [{ x: p.x - 20, y: p.y + 50 }, { x: p.x - 40, y: p.y - 40 }], p); continue; }
      // a little to one side of the road, and stopping short of both pins
      const off = way.map((p, i) => {
        const q = way[Math.min(i + 1, way.length - 1)]!, o = way[Math.max(i - 1, 0)]!;
        const len = Math.hypot(q.x - o.x, q.y - o.y) || 1;
        // a sail keeps to the seaward side whichever way it goes
        const side = a.bySea && q.y > o.y ? -9 : 9;
        return { x: p.x - (q.y - o.y) / len * side, y: p.y + (q.x - o.x) / len * side };
      });
      const clipped = clip(off, 12, 22);
      const tip = clip(off, 0, 10).at(-1)!, prev = clipped.at(-1)!;
      const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
      const cls = `r-arrow${a.sure ? '' : ' guess'}`;
      under.push(svg('polyline', { class: `${cls} edge`, points: pts(clipped) }), svg('polyline', { class: cls, points: pts(clipped) }));
      tips.push(svg('polygon', { class: 'r-head', points: pts([tip, { x: tip.x - Math.cos(ang - .5) * 20, y: tip.y - Math.sin(ang - .5) * 20 }, { x: tip.x - Math.cos(ang + .5) * 20, y: tip.y - Math.sin(ang + .5) * 20 }]) }));
      tagged.push({ key: a.key, anchor: along(off, .5), mid: [.5, .35, .65, .25, .8].map((t) => along(off, t)) });
    }

    // pieces: the Crown's first, then ours, companies before people
    const order: MapPiece['kind'][] = ['garrison', 'crown', 'company', 'leader'];
    const all = [...pieces.values()].sort((a, b) => order.indexOf(a.p.kind) - order.indexOf(b.p.kind));
    const sliding = all.filter((i) => i.slide);
    const counts = new Map<string, number>();
    const spot = new Map<string, Pt>();
    for (const item of all) {
      if (item.slide) continue;
      const { p } = item, pin = onScreen(p.at);
      const [w, hh] = sizeOf(p.kind);
      const family = `${p.at} ${p.kind === 'leader' ? 'l' : 'f'}`;
      const i = counts.get(family) ?? 0;
      counts.set(family, i + 1);
      let wants: Pt[];
      if (p.kind === 'leader') {
        // people stand in a row, fanned so each can be tapped
        const [dx, dy] = SPOT[p.at].folk;
        const step = dx > 40 ? -48 : 48;
        wants = [{ x: pin.x + dx + i * step, y: pin.y + dy }, { x: pin.x + dx - step, y: pin.y + dy }, { x: pin.x + dx + i * step, y: pin.y + dy + 48 }];
      } else {
        wants = SPOT[p.at].force.map(([dx, dy]) => ({ x: pin.x + dx, y: pin.y + dy }));
      }
      const at = clear(wants, pin, w, hh, taken, belongs(p.at));
      spot.set(p.id, at);
      // one that has had to stand off is tied back to its place
      const away = Math.hypot(at.x - pin.x, at.y - pin.y);
      if (away > w / 2 + 22) under.push(svg('line', { class: 'r-tether', x1: pin.x, y1: pin.y, x2: at.x, y2: at.y }));
      stand(item.el, at, w, hh);
      item.el.style.zIndex = String(10 + Math.round(at.y / 10));
    }
    for (const item of sliding) {
      const q = along(winding(item.slide!.path), ease(item.slide!.t));
      const [w, hh] = sizeOf(item.p.kind);
      item.dir = { x: q.dx, y: q.dy };
      stand(item.el, { x: q.x, y: q.y - 8 }, w, hh);
      item.el.style.zIndex = '60';
    }

    for (const t of tagged) label(t.key, t.mid, t.anchor);

    // where our ordered pieces are going
    for (const l of data.lines) {
      const item = pieces.get(l.piece), from = spot.get(l.piece);
      if (!item || !from) continue;
      const way = winding(l.path);
      // the lit road itself, under the pieces; a short lead from where the piece stands
      under.push(svg('polyline', { class: 'r-lit', points: pts(way) }));
      way.unshift(from);
      over.push(svg('polyline', { class: 'r-go edge', points: pts(way) }), svg('polyline', { class: 'r-go', points: pts(way) }),
        svg('circle', { class: 'r-goal-dot', cx: way[way.length - 1]!.x, cy: way[way.length - 1]!.y, r: 9 }));
    }
    lines.replaceChildren(...under, ...over);
    heads.replaceChildren(...tips);
  }

  function pips(n: number) {
    const box = h('span', { class: 'r-pips', 'aria-hidden': 'true' });
    for (let i = 0; i < 3; i++) box.append(h('i', { class: i < Math.abs(n) ? (n > 0 ? 'us' : 'crown') : '' }));
    return box;
  }
  function committeeMark() {
    const s = svg('svg', { viewBox: '0 0 16 16', class: 'r-mk', 'aria-hidden': 'true' });
    s.append(svg('circle', { cx: 8, cy: 8, r: 7, fill: '#24507f', stroke: '#f0cd7a', 'stroke-width': 1.4 }),
      svg('path', { d: 'M5 11c1-4 3-6 7-7-1 4-3 6-6 6.5zM5 11l-1.3 1.6', stroke: '#fff4d8', fill: 'none', 'stroke-width': 1.3, 'stroke-linejoin': 'round' }));
    return s;
  }
  function worksMark() {
    const s = svg('svg', { viewBox: '0 0 16 16', class: 'r-mk', 'aria-hidden': 'true' });
    s.append(svg('path', { d: 'M1 13 4.500 5h3L8 8l.500-3h3L15 13z', fill: '#b5894e', stroke: '#1b1006', 'stroke-width': 1.200, 'stroke-linejoin': 'round' }));
    return s;
  }
  function paintPlace(item: PlaceItem) {
    const t = item.p, can = data!.can.includes(t.id), far = can && data!.far.includes(t.id), lit = data!.lit.includes(t.id);
    item.el.classList.toggle('can', can);
    item.el.classList.toggle('lit', lit);
    item.el.classList.toggle('far', far);
    item.el.classList.toggle('dim', data!.can.length > 0 && !can && data!.here !== t.id);
    item.pin.className = `r-pin${can ? ' can' : ''}${far ? ' far' : ''}${lit ? ' lit' : ''}`;
    const key = JSON.stringify([t.name, t.support, t.committee, t.store, t.works, far]);
    if (item.key === key) return;
    item.key = key;
    const extra = [t.store ? storeIcon('powder', 'r-mk') : null, t.committee ? committeeMark() : null, ...Array.from({ length: t.works }, worksMark)].filter((v) => v !== null);
    item.el.replaceChildren(h('span', {}, h('b', {}, t.name), h('span', { class: 'r-under' }, pips(t.support), ...extra, far ? h('em', {}, 'tired') : null)));
    item.el.setAttribute('aria-label', `${t.name}, ${t.support > 0 ? `${t.support} of 3 with you` : t.support < 0 ? `${-t.support} of 3 with the Crown` : 'undecided'}${t.store ? ', powder store' : ''}${t.committee ? ', committee' : ''}${t.works ? `, earthworks ${t.works}` : ''}${far ? ', two roads off, the men would arrive tired' : ''}`);
  }
  function placeItem(p: MapPlace): PlaceItem {
    const b = h('button', { type: 'button', class: `r-town${p.id === 'boston' ? ' big' : ''}`, 'data-town': p.id });
    // a tap is handled by the map; this is for a keyboard or a screen reader
    b.addEventListener('click', (e) => { if (e.detail === 0) on.place(p.id); });
    const pin = h('i', { class: 'r-pin', 'data-pin': p.id, 'aria-hidden': 'true' });
    marks.append(pin, b);
    return { p, el: b, pin, key: '', pos: { x: 0, y: 0 } };
  }

  function drawMen(item: PieceItem) {
    if (!item.cv) return true;
    const g = item.cv.getContext('2d')!;
    const res = item.cv.width / 56;
    g.setTransform(res, 0, 0, res, 0, 0);
    g.clearRect(0, 0, 56, 44);
    const p = item.p;
    const coat = (i: number): Coat => (p.kind !== 'company' ? 'regular' : i % 2 ? 'minuteman' : 'militia');
    const n = p.men >= 2000 ? 5 : p.men >= 700 ? 4 : 3;
    const walking = !!item.slide && item.slide.t < 1;
    const { row, mirror } = walking ? heading(item.dir.x, item.dir.y) : { row: 1, mirror: p.kind !== 'company' };
    const spots = ([[18, 33], [38, 34], [28, 40], [9, 41], [47, 41]] as [number, number][]).slice(0, n).sort((a, b) => a[1] - b[1]);
    return spots.every(([x, y], i) => {
      const s = sprite(`${coat(i)}_${row}_${walking ? [1, 2, 3, 2][(item.step + i) % 4] : 0}`);
      if (!s) return false;
      shade(g, x, y, 6, 2.4);
      put(g, s, x, y, .5, mirror);
      return true;
    });
  }
  function pieceItem(p: MapPiece): PieceItem {
    const b = h('button', { type: 'button', class: `r-piece ${p.kind}`, 'data-piece': p.id });
    let cv: HTMLCanvasElement | null = null, label: HTMLElement | null = null, count: HTMLElement | null = null;
    if (p.kind === 'leader') {
      b.append(h('img', { src: `./war/${p.id}.webp`, alt: '', draggable: 'false' }));
    } else {
      cv = sheet(56, 44).c;
      label = h('em');
      count = h('b');
      b.append(cv, h('span', {}, ...(p.kind === 'company' ? [label, count] : [count])));
    }
    b.addEventListener('click', (e) => { if (e.detail === 0) on.piece(p.id); });
    marks.append(b);
    return { p, el: b, cv, label, count, slide: null, step: 0, key: '', dir: { x: 0, y: 0 } };
  }
  function paintPiece(item: PieceItem) {
    const p = item.p;
    item.el.classList.toggle('picked', p.picked);
    item.el.classList.toggle('sent', p.tick);
    item.el.setAttribute('aria-pressed', String(p.picked));
    item.el.setAttribute('aria-label', p.kind === 'leader' ? `${p.name}${p.tick ? ', has orders' : ''}`
      : `${p.kind === 'company' ? '' : 'Regulars: '}${p.name}, ${num(p.men)} men${p.tick ? ', has orders' : ''}`);
    const tick = item.el.querySelector('.r-tick');
    if (p.tick && !tick) item.el.append(h('i', { class: 'r-tick', 'aria-hidden': 'true' }, '\u2713'));
    if (!p.tick) tick?.remove();
    const key = `${p.men} ${p.name}`;
    if (item.key === key) return;
    item.key = key;
    // the garrison is not a number to beat
    if (item.count) item.count.textContent = p.kind === 'garrison' ? 'Garrison' : num(p.men);
    if (item.label) item.label.textContent = p.name;
    paint(() => drawMen(item));
  }

  function arrowTag(a: MapArrow) {
    let tag = tags.get(a.key);
    if (!tag) {
      tag = h('button', { type: 'button', class: 'r-tag', 'data-arrow': a.key });
      tag.addEventListener('click', (e) => { if (e.detail === 0) on.arrow(a.key); });
      marks.append(tag);
      tags.set(a.key, tag);
    }
    tag.classList.toggle('guess', !a.sure);
    tag.setAttribute('aria-label', `The Crown: ${a.text}${a.sure ? '' : ' Most likely.'}`);
    tag.replaceChildren(h('span', {}, h('b', {}, a.label), a.sure ? null : h('small', {}, 'most likely')));
  }

  const loading = new Map<string, Promise<HTMLImageElement | null>>();
  let painting = '';
  async function paintSeason(name: string) {
    if (name === painting) return;
    painting = name;
    let p = loading.get(name);
    if (!p) {
      const img = h('img', { alt: '', width: MW, height: MH, draggable: 'false', class: 'r-paint' });
      img.src = `./war/${name}.webp`;
      loading.set(name, (p = img.decode().then(() => img, () => { loading.delete(name); return null; })));
    }
    const img = await p;
    if (painting === name && img) paints.replaceChildren(img);
  }

  // one finger drags, two pinch, a still finger is a tap
  const down = new Map<number, { x: number; y: number; x0: number; y0: number; target: Element | null }>();
  let moved = false, many = false;
  const at = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pan = (dx: number, dy: number) => { cam.x += dx; cam.y += dy; limit(); dirty = true; };
  const zoom = (f: number, x: number, y: number) => {
    const s = Math.min(MAX_SCALE, Math.max(minScale(), cam.s * f)), k = s / cam.s;
    cam.x = x - (x - cam.x) * k; cam.y = y - (y - cam.y) * k; cam.s = s; limit(); dirty = true;
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.isPrimary) down.clear();
    if (!down.size) { moved = false; many = false; }
    const p = at(e);
    down.set(e.pointerId, { ...p, x0: p.x, y0: p.y, target: e.target as Element });
    if (down.size > 1) many = true;
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
  });
  el.addEventListener('pointermove', (e) => {
    const d = down.get(e.pointerId);
    if (!d) return;
    const p = at(e);
    const other = [...down].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const was = Math.hypot(d.x - other.x, d.y - other.y), now = Math.hypot(p.x - other.x, p.y - other.y);
      if (was > 8 && now > 8) zoom(now / was, (p.x + other.x) / 2, (p.y + other.y) / 2);
      pan((p.x - d.x) / 2, (p.y - d.y) / 2);
    } else if (moved) pan(p.x - d.x, p.y - d.y);
    else if (Math.hypot(p.x - d.x0, p.y - d.y0) > SLOP) { moved = true; pan(p.x - d.x0, p.y - d.y0); }
    d.x = p.x; d.y = p.y;
  });
  el.addEventListener('pointerup', (e) => {
    const d = down.get(e.pointerId);
    if (!d) return;
    down.delete(e.pointerId);
    if (moved || many) return;
    const b = d.target?.closest<HTMLElement>('.r-town, .r-piece, .r-tag');
    if (b) {
      if (b.dataset.piece) on.piece(b.dataset.piece);
      else if (b.dataset.arrow) on.arrow(b.dataset.arrow);
      else on.place(b.dataset.town as PlaceId);
      return;
    }
    for (const item of places.values()) if (Math.hypot(item.pos.x - d.x0, item.pos.y - d.y0) < 24) { on.place(item.p.id); return; }
    on.empty();
  });
  const drop = (e: PointerEvent) => { down.delete(e.pointerId); };
  el.addEventListener('pointercancel', drop);
  el.addEventListener('lostpointercapture', drop);
  el.addEventListener('wheel', (e) => { e.preventDefault(); const p = at(e); zoom(Math.exp(-e.deltaY * .0015), p.x, p.y); }, { passive: false });
  for (const t of ['touchstart', 'touchmove']) el.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  new ResizeObserver(() => { dirty = true; }).observe(el);
  void loadPaint();

  return {
    el,
    home,
    set(d) {
      data = d;
      el.classList.toggle('winter', d.season === 'winter');
      el.dataset.season = d.season;
      for (const p of d.places) {
        let item = places.get(p.id);
        if (!item) places.set(p.id, (item = placeItem(p)));
        item.p = p;
        paintPlace(item);
      }
      const live = new Set(d.pieces.map((p) => p.id));
      for (const [id, item] of pieces) if (!live.has(id)) { item.el.remove(); pieces.delete(id); }
      for (const p of d.pieces) {
        let item = pieces.get(p.id);
        if (!item) pieces.set(p.id, (item = pieceItem(p)));
        item.p = p;
        paintPiece(item);
      }
      const keys = new Set(d.arrows.map((a) => a.key));
      for (const [key, tag] of tags) if (!keys.has(key)) { tag.remove(); tags.delete(key); }
      for (const a of d.arrows) arrowTag(a);
      void paintSeason(d.season === 'autumn' ? 'map' : `map-${d.season}`);
      dirty = true;
    },
    setFree(top, bottom) { if (top !== freeTop || bottom !== freeBottom) { freeTop = top; freeBottom = bottom; home(); } },
    travel(piece, from, to, ms) {
      const item = pieces.get(piece);
      if (!item || reduced.matches || from === to) return;
      item.slide = { path: road(from, to), t: 0, ms };
      dirty = true;
    },
    flash(id) {
      for (const n of [places.get(id)?.el, places.get(id)?.pin]) {
        if (!n) continue;
        n.classList.remove('flash');
        void n.offsetWidth;
        n.classList.add('flash');
      }
    },
    settle() {
      for (const item of pieces.values()) if (item.slide) { item.slide = null; drawMen(item); }
      for (const item of places.values()) { item.el.classList.remove('flash'); item.pin.classList.remove('flash'); }
      dirty = true;
    },
    frame(dt) {
      if (measure()) home();
      if (!W) return;
      if (waiting.length && (retry -= dt) <= 0) { retry = 250; waiting = waiting.filter((d) => !d()); }
      for (const item of pieces.values()) {
        if (!item.slide) continue;
        item.slide.t = Math.min(1, item.slide.t + dt / item.slide.ms);
        dirty = true;
        const step = Math.floor((item.slide.t * item.slide.ms) / 130);
        if (step !== item.step || item.slide.t >= 1) { item.step = step; drawMen(item); }
        if (item.slide.t >= 1) item.slide = null;
      }
      if (dirty) { dirty = false; draw(); }
    },
  };
}
