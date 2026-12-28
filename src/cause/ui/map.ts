/**
 * The painted map: drag and pinch, name boards, pieces, roads and the Crown's arrows.
 * Everything that stands on it is laid out so that no board, piece or label hides another.
 * Layout is in painting pixels at the present scale, so dragging only moves two layers.
 */
import './map.css';
import { h } from '../../ui/dom';
import { svg } from '../../war/ui/art';
import { loadPaint } from '../../war/ui/paint';
import type { CreateMap, MapData, MapPiece, MapSpot } from './parts';
import type { SiteId } from '../types';
import { along, AT, BOARD, curve, MH, MW, placer, points, scaled, TRADE, winding, type Box, type Pt } from './map-lay';
import { fan, frontFirst } from './map-fan';
import { touch } from './map-touch';
import { count, drawMen, fleetButton, flip, intentButton, marchShapes, painter, paintFleet, paintIntent, paintPiece, paintSpot, pieceView, spotButton, tradeMark, type PieceView } from './map-pieces';

const MAX_SCALE = 1.2;
const TAP = 44;

interface SpotItem { s: MapSpot; el: HTMLButtonElement; pin: HTMLElement; key: string; at: Pt }
interface PieceItem extends PieceView { p: MapPiece; at: Pt; slide: { path: SiteId[]; t: number; ms: number; step: number; dx: number; dy: number } | null }
interface IntentItem { el: HTMLButtonElement; key: string }

export const createMap: CreateMap = (on) => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const paints = h('div', { class: 'c-paints' });
  const paintSeason = painter(paints);
  const land = h('div', { class: 'c-land' }, paints, h('div', { class: 'c-shade' }));
  const lines = svg('svg', { class: 'c-lines', 'aria-hidden': 'true' });
  const marks = h('div', { class: 'c-marks' });
  /* the arrowheads lie over the pieces, so it is always plain where the Crown is going */
  const heads = svg('svg', { class: 'c-lines c-heads', 'aria-hidden': 'true' });
  const world = h('div', { class: 'c-world' }, lines, marks, heads);
  const el = h('div', { class: 'c-map', role: 'application', 'aria-label': 'Map of New England' }, land, world);

  let W = 0, H = 0, freeTop = 0, freeBottom = 0, over = 0, homeScale = .4, laidAt = 0;
  let dirty = true, moving = true, zoomed = true;
  const cam = { s: .4, x: 0, y: 0 };
  let data: MapData | null = null;
  const spots = new Map<SiteId, SpotItem>();
  const pieces = new Map<string, PieceItem>();
  const intents = new Map<string, IntentItem>();
  let unpainted = new Set<PieceItem>();
  let retry = 0;

  let fleet: HTMLButtonElement | null = null;

  const room = () => H - freeTop - freeBottom;
  /** what lies over the foot of the screen now */
  const under = () => Math.max(freeBottom, over);
  const minScale = () => Math.max(.2, Math.min(W / MW, room() / MH));
  /** keeps the painting over the screen; where it is smaller than the screen it is centred */
  function limit() {
    cam.s = Math.min(MAX_SCALE, Math.max(minScale(), cam.s));
    const w = MW * cam.s, hh = MH * cam.s;
    cam.x = w < W ? (W - w) / 2 : Math.min(0, Math.max(W - w, cam.x));
    const centred = freeTop + (room() - hh) / 2;
    const lo = Math.min(H - under() - hh, hh < room() ? centred : freeTop), hi = hh < room() ? centred : freeTop;
    cam.y = Math.min(hi, Math.max(lo, cam.y));
    moving = true;
  }
  function measure() {
    const w = el.clientWidth, hh = el.clientHeight;
    const changed = w !== W || hh !== H;
    W = w; H = hh;
    return changed;
  }
  function home() {
    measure();
    if (!W) return;
    homeScale = Math.max(minScale(), W / MW);
    cam.s = homeScale;
    cam.x = 0;
    // the whole country when it fits; on a short phone the towns come first and the sea ports of call lie below
    // the north is never put under the top board: what stands there would be pushed away from its town
    cam.y = freeTop + Math.max(0, room() - MH * cam.s) / 2;
    dirty = true;
    limit();
    zoomed = true;
  }

  const pin = (id: SiteId): Pt => ({ x: AT[id][0] * cam.s, y: AT[id][1] * cam.s });
  const move = (node: HTMLElement, x: number, y: number) => { node.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; };
  const stand = (node: HTMLElement, at: Pt) => move(node, at.x - node.offsetWidth / 2, at.y - node.offsetHeight / 2);
  const sizeOf = (node: HTMLElement): [number, number] => {
    const face = node.firstElementChild as HTMLElement;
    return [Math.max(TAP, face.offsetWidth), Math.max(TAP, face.offsetHeight)];
  };
  /** those standing together at one place, front first */
  const together = (at: SiteId) => [...pieces.values()].filter((i) => !i.slide && i.p.at === at).sort((a, b) => frontFirst(a.p, b.p));
  const tapped = (id: string) => on.piece(id, together(pieces.get(id)!.p.at).map((i) => i.p.id));

  /** how far from its own pin, with a heavy price for sitting nearer to somebody else's */
  function belongs(own: SiteId, shy: number): (p: Pt) => number {
    const mine = pin(own);
    const others = [...spots.keys()].filter((id) => id !== own).map(pin);
    return (p) => {
      const d = Math.hypot(p.x - mine.x, p.y - mine.y);
      let other = Infinity;
      for (const o of others) other = Math.min(other, Math.hypot(p.x - o.x, p.y - o.y));
      return d + shy * Math.max(0, d + 8 - other);
    };
  }
  /** the part of the painting everything must stay inside: at home, what shows between the bars */
  function bounds(): Box {
    const s = cam.s, all: Box = [2, 2, MW * s - 2, MH * s - 2];
    if (s > homeScale * 1.01) return all;
    const top = freeTop - cam.y, bottom = top + room();
    const fits = [...spots.keys()].every((id) => pin(id).y > top + 6 && pin(id).y < bottom - 6);
    return fits ? [2, Math.max(0, top), all[2], Math.min(all[3], bottom)] : all;
  }

  /** roads, pins, boards, pieces, then the Crown's plans and our own */
  function layout() {
    if (!data) return;
    const s = cam.s;
    laidAt = s;
    const beneath: SVGElement[] = [], coming: SVGElement[] = [], tips: SVGElement[] = [];
    const edges: SVGElement[] = [], dust: SVGElement[] = [];
    const paved: Pt[] = [];
    for (const [a, b] of data.roads) {
      const way = winding([a, b], s);
      edges.push(svg('polyline', { class: 'c-road edge', points: points(way) }));
      dust.push(svg('polyline', { class: 'c-road', points: points(way) }));
      for (let i = 1; i < way.length; i += 2) paved.push(way[i]!);
    }
    beneath.push(...edges, ...dust);
    const ports: Pt[] = [];
    for (const item of spots.values()) {
      const trade = item.s.route ? TRADE[item.s.id] : undefined;
      if (!trade) continue;
      const [x, y, sea] = trade, from = AT[item.s.id];
      const way = scaled(curve(from, [(from[0] + x) / 2 + (sea ? 30 : 0), (from[1] + y) / 2 + 45], [x, y]), s);
      beneath.push(svg('polyline', { class: 'c-trade edge', points: points(way) }), svg('polyline', { class: 'c-trade', points: points(way) }),
        tradeMark(sea, Math.max(10, x * s), y * s));
      ports.push({ x: Math.max(10, x * s), y: y * s });
    }

    const space = placer(bounds(), paved);
    for (const item of spots.values()) {
      const p = pin(item.s.id);
      move(item.pin, p.x, p.y);
      space.reserve(p.x, p.y, 14, 14, .3);
    }
    // at home no board may lie half under the foot: whole above it, or whole below, its hat too
    if (s <= homeScale * 1.01 && MH * s > room() + 1) space.reserve(MW * s / 2, room() + 7, MW * s, 16, 0);
    for (const [id, dx, dy] of BOARD) {
      const item = spots.get(id);
      if (!item) continue;
      const p = pin(id), [w, hh] = sizeOf(item.el);
      item.at = space.clear([{ x: p.x + dx, y: p.y + dy }], p, w, hh, belongs(id, 2.5));
      space.reserve(item.at.x, item.at.y, w, hh, 4);
      stand(item.el, item.at);
    }
    // the fleet rides off its port, with a broken red line to where it will land
    if (fleet && data.fleet) {
      const port = data.fleet.to, [tx, ty] = TRADE[port] ?? [AT[port][0] + 200, AT[port][1], true];
      const [w, hh] = sizeOf(fleet), mine = pin(port);
      // at home it must show between the bars: a fleet under the foot of a short phone is a fleet nobody sees
      const floor = s <= homeScale * 1.01 ? freeTop + room() - cam.y : Infinity;
      const shows = (p: Pt) => p.y + hh / 2 <= floor;
      const wants = [{ x: Math.min(MW - 70, tx) * s, y: ty * s }, { x: mine.x + 60, y: mine.y - 30 }, { x: mine.x + 60, y: mine.y + 36 }];
      const near = { x: mine.x, y: Math.min(mine.y, floor - hh / 2) };
      const inView = wants.filter(shows);
      const at = space.clear(inView.length ? inView : [{ x: mine.x + 60, y: floor - hh / 2 }], near, w, hh, (p) => Math.hypot(p.x - mine.x, p.y - mine.y) + (shows(p) ? 0 : 1000));
      stand(fleet, at);
      beneath.push(svg('line', { class: 'c-sail edge', x1: at.x, y1: at.y, x2: mine.x, y2: mine.y }), svg('line', { class: 'c-sail', x1: at.x, y1: at.y, x2: mine.x, y2: mine.y }));
    }
    for (const m of ports) space.reserve(m.x, m.y, 18, 18, .2);

    // one fan to a place, the crowded corners of the painting first
    for (const [id] of BOARD) {
      const here = together(id);
      if (!here.length) continue;
      const others = [...spots.keys()].filter((o) => o !== id).map(pin);
      const set = fan(space, bounds(), pin(id), others, here.length);
      here.forEach((item, i) => {
        item.at = set.at[i]!;
        // under a glowing board (35), over everything else on the ground
        item.el.style.zIndex = String(20 - Math.min(i, 9));
        item.el.dataset.at = id;
        stand(item.el, item.at);
        if (set.size < 1) item.el.style.transform += ` scale(${set.size})`;
        count(item.el, i === 0 ? here.length : 1);
      });
    }

    // the Crown's marks find what room is left, each label by its own arrow
    for (const a of data.arrows) {
      const item = intents.get(a.id)!;
      const goal = a.path[a.path.length - 1]!;
      let way = winding(a.path, s);
      // a sail bends out over the water, so it is never taken for a road
      if (a.bySea && a.path.length > 1) {
        const from = AT[a.path[0]!], to = AT[goal];
        way = scaled(curve(from, [Math.min(1120, Math.max(from[0], to[0]) + 280), (from[1] + to[1]) / 2], to), s);
      }
      if (way.length > 1) {
        const boards = [...spots.values()].map((i) => { const [w, hh] = sizeOf(i.el); return [i.at.x - w / 2 - 5, i.at.y - hh / 2 - 5, i.at.x + w / 2 + 5, i.at.y + hh / 2 + 5] as Box; });
        const [body, tip] = marchShapes(way, boards);
        beneath.push(...body);
        tips.push(tip);
      }
      const [w, hh] = sizeOf(item.el);
      const mid = way.length > 1 ? [.74, .66, .8, .55, .4].map((t) => along(way, t)) : [{ x: way[0]!.x, y: way[0]!.y - 44 }];
      stand(item.el, space.clear(mid, mid[0]!, w, hh, (p) => Math.min(...mid.map((q) => Math.hypot(p.x - q.x, p.y - q.y)))));
    }

    // where our ordered pieces are going
    for (const l of data.lines) {
      const item = pieces.get(l.piece);
      if (!item || item.slide) continue;
      const way = winding(l.path.length > 1 ? l.path : [l.from, l.to], s);
      way.unshift(item.at);
      coming.push(svg('polyline', { class: 'c-go edge', points: points(way) }), svg('polyline', { class: 'c-go', points: points(way) }),
        svg('circle', { class: 'c-goal', cx: way[way.length - 1]!.x, cy: way[way.length - 1]!.y, r: 9 }));
    }
    lines.replaceChildren(...beneath, ...coming);
    heads.replaceChildren(...tips);
  }

  function walk(item: PieceItem) {
    const slide = item.slide!;
    const t = slide.t < .5 ? 2 * slide.t * slide.t : 1 - 2 * (1 - slide.t) * (1 - slide.t);
    const q = along(winding(slide.path, cam.s), t);
    slide.dx = q.dx; slide.dy = q.dy;
    stand(item.el, { x: q.x, y: q.y - 10 });
    item.el.style.zIndex = '30';
    count(item.el, 1);
  }
  function draw(item: PieceItem) {
    if (!drawMen(item, item.p, item.slide)) unpainted.add(item);
  }

  const aimed = (id: SiteId) => !!data?.can?.includes(id);
  function dress() {
    const aim = !!data!.can;
    el.classList.toggle('aim', aim);
    for (const item of spots.values()) {
      const can = aimed(item.s.id), lit = data!.lit.includes(item.s.id);
      for (const n of [item.el, item.pin]) { n.classList.toggle('can', can); n.classList.toggle('lit', lit); }
    }
  }

  const pan = (dx: number, dy: number) => { cam.x += dx; cam.y += dy; limit(); };
  const zoom = (f: number, x: number, y: number) => {
    const s = Math.min(MAX_SCALE, Math.max(minScale(), cam.s * f)), k = s / cam.s;
    cam.x = x - (x - cam.x) * k; cam.y = y - (y - cam.y) * k; cam.s = s; limit(); zoomed = true;
  };
  touch(el, { pan, zoom, tap: (target, x, y) => {
    const b = target.closest<HTMLElement>('[data-spot], [data-piece], [data-arrow], [data-fleet]');
    if (b) {
      if (b.dataset.piece) tapped(b.dataset.piece);
      else if (b.dataset.fleet) on.fleet();
      else if (b.dataset.arrow) on.arrow(b.dataset.arrow);
      else on.spot(b.dataset.spot as SiteId);
      return;
    }
    for (const id of spots.keys()) {
      const p = pin(id);
      if (Math.hypot(p.x + cam.x - x, p.y + cam.y - y) < TAP / 2) { on.spot(id); return; }
    }
    on.empty();
  } });
  // a tap is handled above; this is for a keyboard or a screen reader
  const keyed = (node: HTMLElement, run: () => void) => node.addEventListener('click', (e) => { if (e.detail === 0) run(); });
  void loadPaint();
  // everything is laid out again once the lettering has arrived
  document.fonts.addEventListener('loadingdone', () => { dirty = true; });

  return {
    el,
    home,
    set(d) {
      data = d;
      el.dataset.season = d.season;
      for (const s of d.spots) {
        let item = spots.get(s.id);
        if (!item) {
          const button = spotButton(s.id), mark = h('i', { class: 'c-pin', 'aria-hidden': 'true', 'data-pin': s.id });
          keyed(button, () => on.spot(s.id));
          marks.append(mark, button);
          spots.set(s.id, (item = { s, el: button, pin: mark, key: '', at: { x: 0, y: 0 } }));
        }
        item.s = s;
        const key = JSON.stringify(s);
        if (item.key !== key) { item.key = key; paintSpot(item.el, s); }
      }
      const live = new Set(d.pieces.map((p) => p.id));
      for (const [id, item] of pieces) if (!live.has(id)) { item.el.remove(); pieces.delete(id); }
      for (const p of d.pieces) {
        let item = pieces.get(p.id);
        if (!item) {
          item = { ...pieceView(p), p, at: { x: 0, y: 0 }, slide: null };
          keyed(item.el, () => tapped(p.id));
          marks.append(item.el);
          pieces.set(p.id, item);
        }
        item.p = p;
        if (paintPiece(item, p)) draw(item);
      }
      const ids = new Set(d.arrows.map((a) => a.id));
      for (const [id, item] of intents) if (!ids.has(id)) { item.el.remove(); intents.delete(id); }
      for (const a of d.arrows) {
        let item = intents.get(a.id);
        if (!item) {
          const button = intentButton(a);
          keyed(button, () => on.arrow(a.id));
          marks.append(button);
          intents.set(a.id, (item = { el: button, key: '' }));
        }
        const key = `${a.kind} ${a.label}`;
        if (item.key !== key) { item.key = key; paintIntent(item.el, a); }
      }
      if (d.fleet) {
        if (!fleet) { fleet = fleetButton(); keyed(fleet, () => on.fleet()); marks.append(fleet); }
        paintFleet(fleet, d.fleet);
      } else { fleet?.remove(); fleet = null; }
      dress();
      paintSeason(d.season);
      dirty = true;
    },
    setFree(top, bottom) {
      if (top === freeTop && bottom === freeBottom) return;
      freeTop = top; freeBottom = bottom;
      home();
    },
    cover(bottom, ids) {
      over = bottom;
      if (bottom && ids.length) {
        // the stretch of the screen between the bars that shows the most of these places
        const top = freeTop + 40, end = H - under() - 24, ys = ids.map((id) => pin(id).y + cam.y);
        const shown = (by: number) => ys.filter((y) => y + by >= top && y + by <= end).length;
        const best = [0, ...ys.flatMap((y) => [top - y, end - y])].reduce((a, b) => (shown(b) > shown(a) || (shown(b) === shown(a) && Math.abs(b) < Math.abs(a)) ? b : a));
        pan(0, best);
      } else limit();
    },
    show(id) {
      const p = pin(id), x = p.x + cam.x, y = p.y + cam.y;
      if (x > 30 && x < W - 30 && y > freeTop + 40 && y < H - under() - 40) return;
      pan(W / 2 - x, freeTop + (H - freeTop - under()) / 2 - y);
    },
    flag(id, ours) {
      const item = spots.get(id);
      if (!item) return;
      this.flash(id);
      item.el.querySelector('.c-flip')?.remove();
      item.el.append(flip(ours));
    },
    travel(piece, path, ms) {
      const item = pieces.get(piece);
      if (!item || reduced.matches || path.length < 2 || path[0] === path[path.length - 1]) return;
      item.slide = { path, t: 0, ms, step: 0, dx: 0, dy: 0 };
      dirty = true;
    },
    flash(id) {
      const item = spots.get(id);
      for (const n of item ? [item.el, item.pin] : []) {
        n.classList.remove('flash');
        void n.offsetWidth;
        n.classList.add('flash');
      }
    },
    settle() {
      for (const item of pieces.values()) if (item.slide) { item.slide = null; draw(item); }
      for (const item of spots.values()) { item.el.classList.remove('flash'); item.pin.classList.remove('flash'); item.el.querySelector('.c-flip')?.remove(); }
      dirty = true;
    },
    frame(dt) {
      if (measure()) home();
      if (!W) return;
      if (unpainted.size && (retry -= dt) <= 0) {
        retry = 250;
        const again = unpainted;
        unpainted = new Set();
        again.forEach(draw);
      }
      if (zoomed) { zoomed = false; if (cam.s !== laidAt) dirty = true; }
      if (moving) {
        moving = false;
        land.style.transform = `translate3d(${cam.x}px,${cam.y}px,0) scale(${cam.s})`;
        move(world, cam.x, cam.y);
      }
      const walking = [...pieces.values()].filter((i) => i.slide);
      let arrived = false;
      for (const item of walking) {
        const slide = item.slide!;
        slide.t = Math.min(1, slide.t + dt / slide.ms);
        const step = Math.floor((slide.t * slide.ms) / 130);
        if (step !== slide.step) { slide.step = step; draw(item); }
        if (slide.t >= 1) { item.slide = null; draw(item); arrived = true; }
      }
      if (dirty || arrived) { dirty = false; layout(); }
      for (const item of walking) if (item.slide) walk(item);
    },
  };
};
