import { h } from '../../ui/dom';
import type { Army, Person, Season, Town, TownId } from '../types';
import { face, leanOf, LEAN_WORDS, mark, svg } from './art';
import { heading, loadPaint, put, shade, sheet, sprite, type Coat } from './paint';

/** the painting's own size; Town.at is a fraction of it */
const MW = 1024, MH = 1536;
const MAX_SCALE = 1.7;
/** the painting for each season; where a file is missing the autumn one is tinted instead */
const PAINTS: Record<Season['name'], string> = { Autumn: 'map', Winter: 'map-winter', Spring: 'map-summer', Summer: 'map-summer' };
const SLOP = 10;

type Side = 'left' | 'right' | 'above' | 'below';
/**
 * Where each painted town's name and army stand, in screen pixels from its pin: chosen once, for the opening
 * view at phone widths, and never changed by anything that happens. army: x, y, and the step to the next one.
 */
const SPOTS: Partial<Record<TownId, { label: [Side, number, number]; army: [number, number, number] }>> = {
  newburyport: { label: ['left', 0, 0], army: [26, 8, 44] },
  gloucester: { label: ['left', 0, -2], army: [2, -34, -44] },
  salem: { label: ['left', -6, 4], army: [30, 16, -44] },
  concord: { label: ['left', 0, 0], army: [30, -8, 44] },
  charlestown: { label: ['left', 0, 0], army: [24, 30, -44] },
  cambridge: { label: ['left', 4, 0], army: [34, 8, 44] },
  boston: { label: ['left', 0, 0], army: [6, 47, -44] },
  worcester: { label: ['right', 0, 0], army: [-32, 10, 44] },
  plymouth: { label: ['right', 0, 0], army: [-32, -6, -44] },
  providence: { label: ['right', 0, -8], army: [20, -42, 44] },
};
/** towns beyond the sheet: the side they lie on, and the height on the opening view, as a height on the painting */
const EDGES: Partial<Record<TownId, { side: 'left' | 'right'; y: number }>> = {
  portsmouth: { side: 'left', y: 252 },
  ticonderoga: { side: 'left', y: 434 },
  springfield: { side: 'left', y: 868 },
};
/** where buildings go, on the painting, from the town's pin: clear of its name and its army */
const PLOTS: [number, number][] = [[2, 58], [66, 40], [-62, 52], [64, -40]];
const OWN_PLOTS: Partial<Record<TownId, [number, number][]>> = {
  boston: [[52, -40], [-16, -66], [-84, -60], [-20, 74]],
  concord: [[64, 2], [130, -16], [44, -56], [112, 46]],
  cambridge: [[-4, 66], [-74, 62], [58, 84], [-40, -58]],
  worcester: [[4, 66], [70, 62], [-58, 50], [30, -52]],
  charlestown: [[52, -30], [-10, -58], [-78, -50], [60, 30]],
};
/** by the rules' own words for what stands in a town */
const BUILDING: Record<string, { art: string; w: number }> = {
  'meeting house': { art: 'meetinghouse', w: 88 }, press: { art: 'printshop', w: 86 }, 'powder mill': { art: 'powdermill', w: 94 }, wharf: { art: 'wharf', w: 96 },
  'drill ground': { art: 'amcamp', w: 102 }, battery: { art: 'battery', w: 90 }, 'hidden arms': { art: 'kegs', w: 52 }, 'committee room': { art: 'gambrel', w: 76 },
  hospital: { art: 'barn', w: 78 }, smithy: { art: 'smithy', w: 86 }, storehouse: { art: 'warehouse', w: 72 },
};
/** not a building: one man stood by the town is mark enough */
const WATCH = 'minuteman_0_0';
const PORTS: TownId[] = ['boston', 'charlestown', 'salem', 'gloucester', 'newburyport', 'plymouth', 'providence'];
/** sloops of war off Boston, on the painting */
const FLEET: [number, number][] = [[668, 838], [780, 850], [590, 566]];

export interface MapTown extends Pick<Town, 'id' | 'name' | 'at' | 'edge' | 'roads' | 'lean' | 'held' | 'built' | 'route'> {}
export interface MapArmy extends Pick<Army, 'id' | 'side' | 'name' | 'men' | 'at' | 'to' | 'seen'> {}
export interface MapData { towns: MapTown[]; armies: MapArmy[]; season: Season['name']; year: number; regulars: boolean }

interface Pt { x: number; y: number }
interface Cam { s: number; x: number; y: number }
interface TownItem { t: MapTown; el: HTMLButtonElement; pin: HTMLElement; key: string; w: number; pos: Pt; builds: Map<string, HTMLElement>; route: HTMLElement | null }
interface ArmyItem { a: MapArmy; el: HTMLButtonElement; cv: HTMLCanvasElement; label: HTMLElement; key: string; slide: null | { path: TownId[]; t: number; ms: number }; step: number; dir: Pt }
interface Rider { el: HTMLElement; path: TownId[]; t: number; ms: number }

export interface MapView {
  el: HTMLElement;
  set(d: MapData): void;
  /** the bars: where the map's clear part begins and ends, from the top and from the bottom */
  setFree(top: number, bottom: number, head: number): void;
  opening(animate: boolean): void;
  light(town: TownId | null): void;
  /** bring places into view; `below` is the height of a panel that will cover the foot */
  look(towns: TownId[], below?: number): void;
  march(army: MapArmy, from: TownId, to: TownId, ms: number): void;
  ride(who: Person, to: TownId, ms: number): void;
  flash(town: TownId): void;
  /** finish every slide at once */
  settle(): void;
  frame(dt: number): void;
}

export function createMap(on: { town(id: TownId): void; empty(): void }): MapView {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const paints = h('div', { class: 'w-paints' });
  const tint = h('div', { class: 'w-tint' });
  const things = h('div', { class: 'w-things' });
  const land = h('div', { class: 'w-land' }, paints, tint, things);
  const lines = svg('svg', { class: 'w-lines', 'aria-hidden': 'true' });
  const marks = h('div', { class: 'w-marks' });
  const el = h('div', { class: 'w-map', role: 'application', 'aria-label': 'Map of New England' }, land, lines, marks);

  let W = 0, H = 0, freeTop = 0, freeBottom = 0, head = 0, slack = 0;
  const cam: Cam = { s: .55, x: 0, y: 0 };
  let openCam: Cam = { ...cam };
  let goal: Cam | null = null;
  let dirty = true;
  const towns = new Map<TownId, TownItem>();
  const armies = new Map<string, ArmyItem>();
  let fleet: HTMLElement[] = [];
  let rider: Rider | null = null;
  let lit: TownId | null = null;
  let data: MapData | null = null;
  /** pictures still waiting for their sheet */
  let waiting: (() => boolean)[] = [];
  const paint = (draw: () => boolean) => { if (!draw()) waiting.push(draw); };
  let retry = 0;

  const minScale = () => Math.max(W / MW, (H - freeTop) / MH);
  function limit(c: Cam) {
    c.s = Math.min(Math.max(MAX_SCALE, minScale()), Math.max(minScale(), c.s));
    c.x = Math.min(0, Math.max(W - MW * c.s, c.x));
    // the sheet may start below the top bar, on the wood it lies on
    c.y = Math.min(slack ? head : freeTop, Math.max(H - MH * c.s - slack, c.y));
    return c;
  }
  function measure() {
    const r = el.getBoundingClientRect();
    const changed = Math.round(r.width) !== W || Math.round(r.height) !== H;
    W = Math.round(r.width); H = Math.round(r.height);
    return changed;
  }

  /** every painted town at its true place, between the bars */
  function openingCam(): Cam {
    const pts = [...towns.values()].flatMap((v) => (v.t.at ? [{ x: v.t.at.x * MW, y: v.t.at.y * MH }] : []));
    if (!pts.length) return limit({ ...cam });
    const ys = pts.map((p) => p.y), xs = pts.map((p) => p.x);
    const lo = Math.min(...ys), hi = Math.max(...ys), left = Math.min(...xs), right = Math.max(...xs);
    const top = freeTop, bottom = H - freeBottom;
    const s = Math.max(minScale(), Math.min(.58 * W / 393, .64, (bottom - top - 32) / (hi - lo), (W - 12) / (right - left)));
    // names stand left of the western pins, so the whole sits a little east
    return limit({ s, x: W / 2 - (left + right) / 2 * s + 7, y: (top + bottom) / 2 - (lo + hi) / 2 * s });
  }

  const onScreen = (at: { x: number; y: number }): Pt => ({ x: at.x * MW * cam.s + cam.x, y: at.y * MH * cam.s + cam.y });
  function anchor(id: TownId): Pt {
    const item = towns.get(id);
    if (!item) return { x: W / 2, y: H / 2 };
    return item.t.at ? onScreen(item.t.at) : item.pos;
  }
  function along(path: TownId[], t: number): Pt & { dx: number; dy: number } {
    const pts = path.map(anchor);
    const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
    let d = lens.reduce((a, b) => a + b, 0) * t;
    for (let i = 0; i < lens.length; i++) {
      if (d <= lens[i] || i === lens.length - 1) {
        const k = lens[i] ? Math.min(1, d / lens[i]) : 1, dx = pts[i + 1].x - pts[i].x, dy = pts[i + 1].y - pts[i].y;
        return { x: pts[i].x + dx * k, y: pts[i].y + dy * k, dx, dy };
      }
      d -= lens[i];
    }
    return { ...pts[0], dx: 0, dy: 0 };
  }
  /** the shortest way by road, or straight if the roads do not join */
  function road(from: TownId, to: TownId): TownId[] {
    const back = new Map<TownId, TownId>();
    const queue: TownId[] = [from];
    for (let i = 0; i < queue.length; i++) {
      for (const next of towns.get(queue[i])?.t.roads ?? []) {
        if (next !== from && !back.has(next)) { back.set(next, queue[i]); queue.push(next); }
      }
    }
    if (!back.has(to)) return [from, to];
    const path = [to];
    while (path[0] !== from) path.unshift(back.get(path[0])!);
    return path;
  }
  const trail = (path: TownId[], cls: string) => svg('polyline', { class: cls, points: path.map((id) => { const p = anchor(id); return `${p.x.toFixed(0)},${p.y.toFixed(0)}`; }).join(' ') });
  const ease = (t: number) => (t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
  const move = (node: HTMLElement, x: number, y: number) => { node.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; };

  function draw() {
    land.style.transform = `translate3d(${cam.x}px,${cam.y}px,0) scale(${cam.s})`;
    const plates: number[][] = [];
    for (const item of towns.values()) {
      if (!item.w) item.w = item.el.offsetWidth;
      if (!item.t.at) continue;
      const p = onScreen(item.t.at), [side, dx, dy] = SPOTS[item.t.id]?.label ?? ['right', 0, 0];
      move(item.pin, p.x, p.y);
      const hh = item.el.offsetHeight;
      const x = side === 'left' ? p.x - 8 - item.w : side === 'right' ? p.x + 8 : p.x - item.w / 2;
      const y = side === 'above' ? p.y - 8 - hh / 2 - 15 : side === 'below' ? p.y + 8 + 15 - hh / 2 : p.y - hh / 2;
      move(item.el, x + dx, y + dy);
      item.pos = p;
      if (lit !== item.t.id) plates.push([x + dx, y + dy + 8, x + dx + item.w, y + dy + hh - 8]);
    }
    for (const item of towns.values()) {
      if (item.t.at) continue;
      const edge = EDGES[item.t.id] ?? { side: 'left', y: 448 };
      let y = cam.y + edge.y * cam.s;
      // under an open panel the other edge plates are put away, and its own is kept in sight
      if (lit === item.t.id && y > H - slack - 30) y = freeTop + 26;
      item.el.hidden = slack > 0 && lit !== item.t.id;
      const x = edge.side === 'left' ? 3 : W - item.w - 3;
      item.pos = { x: x + item.w / 2, y };
      const half = item.el.offsetHeight / 2;
      move(item.el, x, y - half);
      // while the map moves, the plate of a far town gives way to a name on the painting
      item.el.classList.toggle('under', lit !== item.t.id && plates.some(([l, t, r, b]) => l < x + item.w && r > x && t < y + half - 4 && b > y - half + 4));
    }
    const paths: SVGElement[] = [];
    const count = new Map<TownId, number>();
    for (const item of armies.values()) {
      const { a } = item, town = towns.get(a.at);
      let p: Pt;
      if (item.slide) {
        const q = along(item.slide.path, ease(item.slide.t));
        item.dir = { x: q.dx, y: q.dy };
        p = { x: q.x, y: q.y - 6 };
        item.el.hidden = false;
        paths.push(trail(item.slide.path, a.side));
      } else {
        const i = count.get(a.at) ?? 0;
        count.set(a.at, i + 1);
        // the garrison of a town beyond the sheet is told on its plate
        item.el.hidden = !town?.t.at;
        const [dx, dy, step] = SPOTS[a.at]?.army ?? [30, 0, 44];
        const o = anchor(a.at);
        p = { x: o.x + dx + i * step, y: o.y + dy };
        if (a.to && a.to !== a.at) paths.push(trail(road(a.at, a.to), a.side));
      }
      move(item.el, p.x - 24, p.y - 28);
      item.el.style.zIndex = String(10 + Math.round(p.y / 10));
    }
    if (rider) {
      const p = along(rider.path, ease(rider.t));
      move(rider.el, p.x - 26, p.y - 26);
      paths.push(trail(rider.path, 'ride'));
    }
    lines.replaceChildren(...paths);
  }

  const loading = new Map<string, Promise<HTMLImageElement | null>>();
  function fetchPaint(name: string) {
    let p = loading.get(name);
    if (!p) {
      const img = h('img', { alt: '', width: MW, height: MH, draggable: 'false', class: 'w-paint', 'data-paint': name });
      img.src = `./war/${name}.webp`;
      // a missing one is asked for again at the next turn of the season
      loading.set(name, (p = img.decode().then(() => img, () => { loading.delete(name); return null; })));
    }
    return p;
  }
  let painting: Season['name'] | null = null;
  async function paintSeason(season: Season['name']) {
    if (season === painting) return;
    painting = season;
    const own = await fetchPaint(PAINTS[season]);
    const img = own ?? (await fetchPaint('map'));
    if (painting !== season || !img) return;
    tint.className = `w-tint ${own ? (season === 'Spring' ? 'spring' : '') : season.toLowerCase()}`;
    if (paints.lastElementChild !== img) {
      const first = !paints.childElementCount;
      img.classList.toggle('in', !first);
      paints.append(img);
      // the old one stays beneath until the new one is fully there
      setTimeout(() => { while (paints.childElementCount > 1 && paints.lastElementChild === img) paints.firstElementChild!.remove(); }, 1600);
    }
    // the others wait until the map is up
    setTimeout(() => { for (const name of new Set(Object.values(PAINTS))) void fetchPaint(name); }, 2500);
  }

  // a name changes width when it is reworded and when the lettering arrives, which can be long after the map is up
  const sizes = new ResizeObserver(() => {
    let moved = false;
    for (const i of towns.values()) {
      const w = i.el.offsetWidth;
      if (!w || w === i.w) continue;
      i.w = w; dirty = true;
      if (i.t.at) moved = true;
    }
    if (moved) arrange();
  });
  function townItem(t: MapTown): TownItem {
    const b = h('button', { type: 'button', class: 'w-town', 'data-town': t.id });
    // a tap is handled by the map; this is for a keyboard or a screen reader
    b.addEventListener('click', (e) => { if (e.detail === 0) on.town(t.id); });
    const pin = h('i', { class: 'w-pin', 'data-pin': t.id, 'aria-hidden': 'true' });
    if (t.at) marks.append(pin);
    marks.append(b);
    sizes.observe(b);
    return { t, el: b, pin, key: '', w: 0, pos: { x: 0, y: 0 }, builds: new Map(), route: null };
  }
  function paintTown(item: TownItem) {
    const t = item.t, lean = leanOf(t.lean), far = !t.at;
    const here = far ? (data?.armies ?? []).filter((a) => a.at === t.id && a.men > 0) : [];
    const garrison = here.map((a) => `${a.men.toLocaleString('en-US')} ${a.side === 'us' ? 'of yours' : 'regulars'}`).join(', ');
    const key = `${t.name} ${lean} ${far} ${garrison}`;
    item.el.classList.toggle('lit', lit === t.id);
    item.pin.className = `w-pin ${lean}${lit === t.id ? ' lit' : ''}`;
    if (item.key === key) return;
    item.key = key; item.w = 0;
    item.el.classList.toggle('big', t.id === 'boston');
    item.el.classList.toggle('far', far);
    item.el.setAttribute('aria-label', `${t.name}, ${LEAN_WORDS[lean]}${far ? `, off the map to the ${t.edge}${garrison ? `, ${garrison}` : ''}` : ''}`);
    const arrow = far ? h('em', { 'aria-hidden': 'true' }, t.edge === 'north' ? '\u2191' : t.edge === 'south' ? '\u2193' : '\u2190') : null;
    const line = h('b', {}, ...[arrow, mark(lean), t.name].filter((v) => v !== null));
    item.el.replaceChildren(h('span', {}, line, garrison ? h('small', {}, garrison) : null));
  }

  /** a thing standing on the painting: `w` wide in map pixels, its foot at (x, y) */
  function standing(name: string, x: number, y: number, w: number, cls: string, flip = false, lit = false) {
    const box = h('div', { class: `w-thing ${cls}` });
    box.style.left = `${x - w}px`; box.style.top = `${y - w * 1.5}px`;
    box.style.width = `${w * 2}px`; box.style.height = `${w * 2}px`;
    const { c, g } = sheet(w * 2, w * 2, 1.5);
    box.append(c);
    paint(() => {
      const s = sprite(name);
      if (!s) return false;
      const k = w / (s.w / s.d);
      put(g, s, w, w * 1.5, k, flip);
      if (lit) {
        // the painting is dark and busy: a warm light on the roof and walls
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = 'rgba(255,232,180,.24)';
        g.fillRect(0, 0, w * 2, w * 2);
      }
      g.globalCompositeOperation = 'destination-over';
      shade(g, w, w * 1.5, w * .5, w * .17);
      g.globalCompositeOperation = 'source-over';
      box.dataset.painted = name;
      return true;
    });
    things.append(box);
    return box;
  }
  type Box = [number, number, number, number];
  const meets = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  /** what the buildings must not stand under, in the painting's own pixels, as it is at the opening view */
  function taken(): Box[] {
    const s = openCam.s, out: Box[] = [];
    const add = (x: number, y: number, x1: number, y1: number) => out.push([x / s, y / s, x1 / s, y1 / s]);
    for (const item of towns.values()) {
      if (!item.t.at) {
        const e = EDGES[item.t.id];
        if (e) add(e.side === 'left' ? -openCam.x : W - 160 - openCam.x, e.y * s - 28, e.side === 'left' ? 160 - openCam.x : W - openCam.x, e.y * s + 28);
        continue;
      }
      const px = item.t.at.x * MW * s, py = item.t.at.y * MH * s;
      const [side, dx, dy] = SPOTS[item.t.id]?.label ?? ['right', 0, 0];
      const wide = item.el.offsetWidth || 120;
      const x = px + dx + (side === 'left' ? -8 - wide : side === 'right' ? 8 : -wide / 2), y = py + dy + (side === 'above' ? -23 : side === 'below' ? 23 : 0);
      add(x, y - 18, x + wide, y + 18);
      add(px - 11, py - 11, px + 11, py + 11);
      const [ax, ay] = SPOTS[item.t.id]?.army ?? [30, 0, 44];
      // room for the army that stands there now or may come
      add(px + ax - 24, py + ay - 24, px + ax + 24, py + ay + 30);
    }
    return out;
  }
  /** the first clear plot: the chosen ones, then wider and wider about the pin */
  function plot(t: MapTown, i: number, w: number, used: Box[]): [number, number] {
    const x = t.at!.x * MW, y = t.at!.y * MH;
    const tries: [number, number][] = [(OWN_PLOTS[t.id] ?? PLOTS)[i]];
    for (let r = 56; r <= 170; r += 14) for (let a = 0; a < 16; a++) {
      const turn = Math.PI / 2 + ((a % 2 ? 1 : -1) * Math.ceil(a / 2) * Math.PI) / 8;
      tries.push([Math.cos(turn) * r, Math.sin(turn) * r * .8 + 14]);
    }
    const obstacles = [...taken(), ...used];
    const right = (W - openCam.x) / openCam.s, leftEdge = -openCam.x / openCam.s;
    let best = tries[0], bad = Infinity;
    for (const [dx, dy] of tries) {
      const box: Box = [x + dx - w * .46, y + dy - w * .66, x + dx + w * .46, y + dy + w * .08];
      const over = obstacles.reduce((n, o) => n + meets(box, o), 0) + (box[0] < leftEdge || box[2] > right ? w * w : 0);
      if (over < bad) { best = [dx, dy]; bad = over; if (!over) break; }
    }
    return best;
  }
  /** dust and a ring where a building has just gone up */
  function puff(x: number, y: number, w: number) {
    const node = h('div', { class: 'w-puff' }, h('i'), h('i'), h('i'), h('i'), h('i'), h('b'));
    node.style.left = `${x}px`; node.style.top = `${y - w * .25}px`;
    node.style.setProperty('--w', `${w}px`);
    things.append(node);
    setTimeout(() => node.remove(), 2400);
  }
  const boxes = () => [...towns.values()].flatMap((v) => [...v.builds.values()].map((n) => n.dataset.box!.split(',').map(Number) as Box));
  /** after the labels change size or the view does, each building finds its plot again */
  function arrange() {
    if (!W || !openCam) return;
    for (const item of towns.values()) { for (const n of item.builds.values()) n.remove(); item.builds.clear(); }
    for (const item of towns.values()) paintBuilds(item, false);
  }

  function paintBuilds(item: TownItem, rising: boolean) {
    const t = item.t;
    if (!t.at) return;
    const x = t.at.x * MW, y = t.at.y * MH;
    const list = t.built.filter((b) => BUILDING[b]).slice(0, PLOTS.length);
    for (const [b, node] of item.builds) if (!list.includes(b) && !(b === 'watch' && t.built.includes('watch'))) { node.remove(); item.builds.delete(b); }
    list.forEach((b, i) => {
      if (item.builds.has(b)) return;
      const { art, w } = BUILDING[b];
      const [dx, dy] = plot(t, i, w, boxes());
      const node = standing(art, x + dx, y + dy, w, `w-built${rising && !reduced.matches ? ' rise' : ''}`, false, true);
      node.dataset.built = `${t.id}:${b}`;
      node.dataset.box = [x + dx - w * .46, y + dy - w * .66, x + dx + w * .46, y + dy + w * .08].map(Math.round).join(',');
      if (rising && !reduced.matches) puff(x + dx, y + dy, w);
      item.builds.set(b, node);
    });
    if (t.built.includes('watch') && !item.builds.has('watch')) {
      const [dx, dy] = plot(t, 3, 30, boxes());
      const node = standing(WATCH, x + dx, y + dy, 26, 'w-built', false, true);
      node.dataset.built = `${t.id}:watch`;
      node.dataset.box = [x + dx - 12, y + dy - 30, x + dx + 12, y + dy + 4].map(Math.round).join(',');
      item.builds.set('watch', node);
    }
    const trade = t.route;
    if (trade && !item.route) {
      const port = PORTS.includes(t.id);
      const to = towns.get(t.id === 'boston' ? 'cambridge' : 'boston')?.t.at;
      // ships go out to sea, carts along the road to Boston
      const dx = port ? 90 : to ? (to.x * MW - x) * .35 : 80, dy = port ? (y < 600 ? -10 : 36) : to ? (to.y * MH - y) * .35 : 0;
      item.route = standing(port ? 'sloop' : 'cart', x + (port ? 40 : 14), y + (port ? 16 : 24), port ? 40 : 34, 'w-route');
      item.route.dataset.route = t.id;
      if (!reduced.matches) item.route.animate([{ translate: '0 0' }, { translate: `${dx}px ${dy}px` }], { duration: 7000, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    } else if (!trade && item.route) { item.route.remove(); item.route = null; }
  }

  /** a few men of the right coat, standing or on the march */
  function drawMen(item: ArmyItem) {
    const g = item.cv.getContext('2d')!;
    const res = item.cv.width / 56;
    g.setTransform(res, 0, 0, res, 0, 0);
    g.clearRect(0, 0, 56, 44);
    const a = item.a;
    const coat = (i: number): Coat => (a.side === 'crown' ? 'regular' : data && data.year >= 1775 && data.season !== 'Spring' ? 'continental' : i % 2 ? 'minuteman' : 'militia');
    const n = a.men >= 3000 ? 5 : a.men >= 1000 ? 4 : 3;
    const walking = !!item.slide && item.slide.t < 1;
    const { row, mirror } = walking ? heading(item.dir.x, item.dir.y) : { row: 1, mirror: a.side === 'crown' };
    const spots = [[18, 33], [38, 34], [28, 40], [9, 41], [47, 41]].slice(0, n).sort((p, q) => p[1] - q[1]);
    return spots.every(([x, y], i) => {
      const s = sprite(`${coat(i)}_${row}_${walking ? [1, 2, 3, 2][(item.step + i) % 4] : 0}`);
      if (!s) return false;
      shade(g, x, y, 6, 2.4);
      put(g, s, x, y, .5, mirror);
      return true;
    });
  }
  function armyItem(a: MapArmy): ArmyItem {
    const cv = sheet(56, 44).c;
    const label = h('b');
    const b = h('button', { type: 'button', class: 'w-army' }, cv, label);
    b.addEventListener('click', (e) => { if (e.detail === 0) on.town(armies.get(a.id)!.a.at); });
    marks.append(b);
    return { a, el: b, cv, label, key: '', slide: null, step: 0, dir: { x: 0, y: 0 } };
  }
  function paintArmy(item: ArmyItem) {
    const a = item.a;
    item.el.dataset.army = a.id;
    item.el.setAttribute('aria-label', `${a.name}, ${a.men} men${a.seen ? '' : ', last seen'}`);
    const key = `${a.side} ${a.men} ${a.seen} ${data?.season}`;
    if (item.key === key) return;
    item.key = key;
    item.el.className = `w-army ${a.side}${a.seen ? '' : ' faded'}`;
    item.label.textContent = a.men ? `${a.men.toLocaleString('en-US')}${a.seen ? '' : '?'}` : '\u265B';
    paint(() => drawMen(item));
  }

  // one finger pans, two pinch, a still finger is a tap, two taps zoom
  const down = new Map<number, { x: number; y: number; x0: number; y0: number; target: Element | null }>();
  let moved = false, many = false, lastTap = { t: 0, x: 0, y: 0 };
  const at = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pan = (dx: number, dy: number) => { goal = null; cam.x += dx; cam.y += dy; limit(cam); dirty = true; };
  const zoom = (f: number, x: number, y: number) => {
    goal = null;
    const s = Math.min(MAX_SCALE, Math.max(minScale(), cam.s * f)), k = s / cam.s;
    cam.x = x - (x - cam.x) * k; cam.y = y - (y - cam.y) * k; cam.s = s; limit(cam); dirty = true;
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
    const b = d.target?.closest<HTMLElement>('.w-town, .w-army');
    if (b) { on.town(b.dataset.town ? (b.dataset.town as TownId) : armies.get(b.dataset.army!)!.a.at); return; }
    // the pin itself answers too
    for (const item of towns.values()) if (item.t.at && Math.hypot(item.pos.x - d.x0, item.pos.y - d.y0) < 24) { on.town(item.t.id); return; }
    const now = performance.now();
    if (now - lastTap.t < 320 && Math.hypot(d.x0 - lastTap.x, d.y0 - lastTap.y) < 40) {
      zoom(cam.s > MAX_SCALE * .85 ? minScale() / cam.s : 1.6, d.x0, d.y0);
      lastTap.t = 0;
    } else {
      lastTap = { t: now, x: d.x0, y: d.y0 };
      on.empty();
    }
  });
  const drop = (e: PointerEvent) => { down.delete(e.pointerId); };
  el.addEventListener('pointercancel', drop);
  el.addEventListener('lostpointercapture', drop);
  el.addEventListener('wheel', (e) => { e.preventDefault(); const p = at(e); zoom(Math.exp(-e.deltaY * 0.0015), p.x, p.y); }, { passive: false });
  for (const t of ['touchstart', 'touchmove']) el.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  new ResizeObserver(() => { dirty = true; }).observe(el);
  void loadPaint();

  function aim(to: Cam, animate: boolean) {
    limit(to);
    if (animate && !reduced.matches) goal = to;
    else { goal = null; Object.assign(cam, to); dirty = true; }
  }

  return {
    el,
    set(d) {
      data = d;
      for (const t of d.towns) {
        let item = towns.get(t.id);
        const fresh = !item;
        if (!item) towns.set(t.id, (item = townItem(t)));
        item.t = t;
        paintTown(item);
        // what appears while the map is already being watched rises where it is built
        if (!fresh) paintBuilds(item, true);
      }
      for (const item of towns.values()) paintBuilds(item, false);
      const live = new Set(d.armies.map((a) => a.id));
      for (const [id, item] of armies) if (!live.has(id)) { item.el.remove(); armies.delete(id); }
      for (const a of d.armies) {
        let item = armies.get(a.id);
        if (!item) armies.set(a.id, (item = armyItem(a)));
        item.a = a;
        paintArmy(item);
      }
      const held = d.towns.find((t) => t.id === 'boston')?.held === 'crown';
      if (held && !fleet.length) fleet = FLEET.map(([x, y]) => standing('sloopofwar', x, y, 50, 'w-sloop'));
      if (!held && fleet.length) {
        // they make sail and are gone
        for (const s of fleet) { s.classList.add('leaving'); setTimeout(() => s.remove(), reduced.matches ? 0 : 5000); }
        fleet = [];
      }
      void paintSeason(d.season);
      dirty = true;
    },
    setFree(top, bottom, under) { if (top !== freeTop || bottom !== freeBottom || under !== head) { freeTop = top; freeBottom = bottom; head = under; dirty = true; } },
    opening(animate) {
      measure();
      slack = 0;
      const was = openCam;
      openCam = openingCam();
      if (Math.abs(was.s - openCam.s) > .001 || Math.abs(was.x - openCam.x) + Math.abs(was.y - openCam.y) > 2) arrange();
      aim({ ...openCam }, animate);
      dirty = true;
    },
    light(id) { lit = id; for (const item of towns.values()) paintTown(item); if (!id) slack = 0; dirty = true; },
    look(ids, below = 0) {
      measure();
      const pts = ids.flatMap((id) => { const t = towns.get(id)?.t; return t?.at ? [{ x: t.at.x * MW, y: t.at.y * MH }] : []; });
      slack = below;
      dirty = true;
      if (!pts.length) return;
      const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length, my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
      const s = below ? openCam.s : cam.s;
      const mid = ((below ? head : freeTop) + H - Math.max(freeBottom, below)) / 2;
      // the name stands to one side of the pin, so the pin is put a little to the other
      const side = ids.length === 1 ? SPOTS[ids[0]]?.label[0] : undefined;
      aim({ s, x: W / 2 - mx * s + (side === 'left' ? 50 : side === 'right' ? -50 : 0), y: mid - my * s }, true);
    },
    march(a, from, to, ms) {
      let item = armies.get(a.id);
      if (!item) armies.set(a.id, (item = armyItem(a)));
      item.a = { ...a, at: to, to: null };
      paintArmy(item);
      item.el.classList.add('moving');
      item.slide = { path: road(from, to), t: reduced.matches ? 1 : 0, ms };
      dirty = true;
    },
    ride(who, to, ms) {
      rider?.el.remove();
      const from = who.at && who.at !== to ? who.at : to === 'boston' ? 'cambridge' : 'boston';
      const node = h('div', { class: 'w-rider' }, face(who, 'round'));
      marks.append(node);
      rider = { el: node, path: road(from, to), t: reduced.matches ? 1 : 0, ms };
      dirty = true;
    },
    flash(id) {
      for (const b of [towns.get(id)?.el, towns.get(id)?.pin]) {
        if (!b) continue;
        b.classList.remove('flash');
        void b.offsetWidth;
        b.classList.add('flash');
      }
    },
    settle() {
      for (const item of armies.values()) if (item.slide) { item.slide = null; item.el.classList.remove('moving'); drawMen(item); }
      rider?.el.remove();
      rider = null;
      dirty = true;
    },
    frame(dt) {
      if (dirty && measure()) limit(cam);
      if (!W) { measure(); if (!W) return; }
      if (waiting.length && (retry -= dt) <= 0) { retry = 250; waiting = waiting.filter((draw) => !draw()); }
      if (goal) {
        const k = 1 - Math.exp(-dt / 170);
        cam.s += (goal.s - cam.s) * k; cam.x += (goal.x - cam.x) * k; cam.y += (goal.y - cam.y) * k;
        if (Math.abs(goal.x - cam.x) + Math.abs(goal.y - cam.y) < .5 && Math.abs(goal.s - cam.s) < .002) { Object.assign(cam, goal); goal = null; }
        dirty = true;
      }
      for (const item of armies.values()) {
        if (!item.slide || item.slide.t >= 1) continue;
        item.slide.t = Math.min(1, item.slide.t + dt / item.slide.ms);
        dirty = true;
        const step = Math.floor((item.slide.t * item.slide.ms) / 130);
        if (step !== item.step || item.slide.t >= 1) { item.step = step; drawMen(item); }
      }
      if (rider && rider.t < 1) { rider.t = Math.min(1, rider.t + dt / rider.ms); dirty = true; }
      if (dirty) { dirty = false; draw(); }
    },
  };
}
