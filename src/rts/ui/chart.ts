/** The country as an old engraved map: names on the parchment, marks in the holder's colour. Pinch, pan, double tap. */
import { MAP, type P, type Place } from '../types';
import { btn, h, setText } from '../../ui/dom';
import { art, type Art } from './icons';
import { gestures } from './gestures';
import { distance, layout, markBox, type Box } from './chartlayout';
import { hostile } from './words';
import { HOLDER, INK, face, letter, mark, type MarkKind } from './engrave';
import { openChapters, stepsSheet } from './steps';
import type { Ctx } from './ctx';

/** the small map is the diamond seen as the ground is: x to the lower right, y to the lower left, filling a square */
export function miniToTile(fx: number, fy: number): P {
  const a = (fx - 0.5) * 2 * MAP, b = fy * 2 * MAP;
  const clamp = (n: number) => Math.min(MAP - 1, Math.max(1, n));
  return { x: clamp((a + b) / 2), y: clamp((b - a) / 2) };
}

/** how far in the parchment may be drawn; it is painted at this size once */
const MOST = 3;
/** places this near home go into the harbour inset when the names crowd */
const HARBOUR = 30;
interface Item { place: Place | null; at: P; name: string; kind: MarkKind; holder: Place['holder']; aim: boolean; el: HTMLButtonElement }
interface Drawn { item: Item; mark: P; label: Box }

export function createChart(ctx: Ctx, home: () => P) {
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const names = h('div', { class: 'r-names' });
  const area = h('div', { class: 'r-chartarea', 'aria-label': 'The country. Tap a place; tap twice to look closer' }, canvas, names);
  const warn = h('p', { class: 'r-chartwarn', role: 'alert', hidden: true });
  const aims = h('div', { class: 'r-aims linen' });
  const el = h('section', { class: 'r-chart wood', hidden: true, 'aria-label': 'Chart' },
    h('div', { class: 'r-maphead' }, h('h2', {}, 'The country'), btn(art('close'), () => close(), { class: 'r-x', 'aria-label': 'Close the chart' })),
    warn, area, aims);
  const base = document.createElement('canvas');
  let map: ReturnType<Ctx['view']['chart']> | null = null;
  let items: Item[] = [];
  let drawn: Drawn[] = [];
  let inset: Box | null = null;
  /** how the inset is enlarged, to find the ground under a finger in it */
  let lens = { k: 1, ox: 0, oy: 0 };
  /** zoom, and where the sheet's corner lies */
  let s = 1, tx = 0, ty = 0, W = 0, H = 0, Q = 0, dpr = 1;
  let crowded = false;
  /** where the whole sheet lies: at the top when the inset needs the room under it */
  let restX = 0, restY = 0;
  let last = { t: 0, x: 0, y: 0 };
  let pending = 0;

  function close() { clearTimeout(pending); el.hidden = true; }
  function go(p: P) { close(); ctx.view.look(p, undefined, true); }
  const open = (item: Item) => (item.place ? ctx.openPlace(item.place.id) : go(item.at));

  /** a tile in css px on the unzoomed sheet */
  const sheet = (p: P): P => { const q = map!.toCanvas(p); return { x: q.x / (dpr * MOST), y: q.y / (dpr * MOST) }; };
  const screen = (p: P): P => { const q = sheet(p); return { x: q.x * s + tx, y: q.y * s + ty }; };
  function clampPan() {
    tx = Q * s <= W ? restX : Math.min(0, Math.max(W - Q * s, tx));
    ty = Q * s <= H ? restY : Math.min(0, Math.max(H - Q * s, ty));
  }
  function zoomTo(next: number, x: number, y: number) {
    const to = Math.min(MOST, Math.max(1, next));
    if (inset && distance({ x, y }, inset) === 0) {
      // looking closer in the harbour inset goes to that ground on the sheet
      tx = W / 2 - ((x - lens.ox) / lens.k) * to; ty = H / 2 - ((y - lens.oy) / lens.k) * to;
    } else { tx = x - ((x - tx) * to) / s; ty = y - ((y - ty) * to) / s; }
    s = to;
    clampPan(); paint();
  }

  gestures(area, {
    tap(x, y) {
      const p = { x, y };
      const inBox = inset && distance(p, inset) === 0;
      let best: Drawn | null = null, d = 22.5;
      for (const it of drawn) {
        if (inBox !== null && !!inBox !== (distance(it.mark, inset!) === 0)) continue;
        const far = Math.min(distance(p, it.label), distance(p, markBox(it.mark)));
        if (far < d) { d = far; best = it; }
      }
      const twice = performance.now() - last.t < 450 && Math.hypot(x - last.x, y - last.y) < 30;
      last = { t: twice ? 0 : performance.now(), x, y };
      clearTimeout(pending);
      if (best) { open(best.item); return; }
      if (twice) { zoomTo(s > 1.5 ? 1 : 2.4, x, y); return; }
      // a second tap may be coming, to look closer
      pending = window.setTimeout(() => { if (map && !inBox) go(map.toTile(((x - tx) / s) * dpr * MOST, ((y - ty) / s) * dpr * MOST)); }, 460);
    },
    pan(dx, dy) { clearTimeout(pending); tx += dx; ty += dy; clampPan(); paint(); },
    zoom(f, x, y) { clearTimeout(pending); zoomTo(s * f, x, y); },
  });

  function line(c: CanvasRenderingContext2D, a: P, b: P, colour: string, width: number, dash: number[]) {
    c.save(); c.strokeStyle = colour; c.lineWidth = width; c.setLineDash(dash);
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.restore();
  }

  function moving(c: CanvasRenderingContext2D) {
    const g = ctx.g;
    for (const r of g.routes) {
      const to = g.places.find((p) => p.id === r.to);
      if (to) line(c, screen(home()), screen(to), r.safe ? '#6b4a1e' : '#a8321d', 2, [6, 4]);
    }
    const attack = g.attack && g.attack.at <= g.attack.warn ? g.attack : null;
    warn.hidden = !attack;
    if (attack) {
      const a = screen(attack.from);
      const b = screen(attack.target === 'home' ? home() : g.places.find((p) => p.id === attack.target) ?? home());
      line(c, a, b, '#a8251a', 3.5, []);
      const t = Math.atan2(b.y - a.y, b.x - a.x);
      c.fillStyle = '#a8251a'; c.beginPath(); c.moveTo(b.x, b.y);
      for (const side of [-0.45, 0.45]) c.lineTo(b.x - 14 * Math.cos(t + side), b.y - 14 * Math.sin(t + side));
      c.fill();
      setText(warn, `${attack.title}, in ${Math.ceil(attack.at)} seconds`);
    }
    for (const co of g.companies) {
      if (co.men <= 0 || (co.side === 'foe' && g.seen[Math.floor(co.y) * MAP + Math.floor(co.x)] !== 2)) continue;
      const p = screen(co);
      c.fillStyle = co.side === 'town' ? '#24447e' : hostile(co) ? '#9d2617' : '#8a7a62'; c.strokeStyle = '#fbeabf'; c.lineWidth = 1.5;
      c.fillRect(p.x - 4, p.y + 6, 9, 7); c.strokeRect(p.x - 4, p.y + 6, 9, 7);
    }
  }

  /** draw one set of names, each beside its mark */
  function write(c: CanvasRenderingContext2D, set: Item[], points: P[], room: Box, avoid: Box[], px: number): boolean {
    const widths = set.map((i) => { c.font = face(px, i.kind === 'home'); return Math.ceil(c.measureText(i.name).width) + 2; });
    const { boxes, clear } = layout(points, widths, px + 4, room, avoid);
    set.forEach((item, k) => {
      const p = points[k], box = boxes[k];
      if (item.aim) { c.strokeStyle = '#8a5a10'; c.lineWidth = 1.5; c.setLineDash([3, 3]); c.beginPath(); c.arc(p.x, p.y, 11, 0, 7); c.stroke(); c.setLineDash([]); }
      mark(c, item.kind, item.holder, p.x, p.y, 1);
      c.font = face(px, item.kind === 'home'); c.textBaseline = 'middle'; c.textAlign = 'left';
      letter(c, item.name, box.x + 1, box.y + box.h / 2 + 1);
      drawn.push({ item, mark: p, label: box });
    });
    return clear;
  }

  function paint() {
    if (el.hidden || !map) return;
    const c = canvas.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.drawImage(base, tx, ty, Q * s, Q * s);
    moving(c);
    drawn = []; inset = null;
    const px = document.body.classList.contains('r-big') ? 16 : 13;
    const room: Box = { x: tx + 2, y: ty + 2, w: Q * s - 4, h: Q * s - 4 };
    const near = (i: Item) => crowded && s < 1.5 && Math.hypot(i.at.x - home().x, i.at.y - home().y) <= HARBOUR;
    const out = items.filter((i) => !near(i)), inside = items.filter(near);
    const outAt = out.map((i) => screen(i.at));
    let frame: Box | null = null;
    if (inside.length) {
      const own = inside.map((i) => sheet(i.at));
      const x0 = Math.min(...own.map((p) => p.x)) - 14, y0 = Math.min(...own.map((p) => p.y)) - 14;
      const bw = Math.max(...own.map((p) => p.x)) + 14 - x0, bh = Math.max(...own.map((p) => p.y)) + 14 - y0;
      // below the sheet, which has drawn back to make room
      const ih = Math.min(290, H - Q - 8);
      frame = { x: 4, y: H - ih - 4, w: W - 8, h: ih };
      inset = frame;
      // the ground it enlarges, ruled off on the main sheet
      c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(x0 * s + tx, y0 * s + ty, bw * s, bh * s);
      for (const i of inside) { const p = screen(i.at); if (distance(p, frame) > 0) mark(c, i.kind, i.holder, p.x, p.y, 0.6); }
    }
    write(c, out, outAt, room, frame ? [frame] : [], px);
    if (frame) {
      const own = inside.map((i) => sheet(i.at));
      const x0 = Math.min(...own.map((p) => p.x)), y0 = Math.min(...own.map((p) => p.y));
      const bw = Math.max(1, Math.max(...own.map((p) => p.x)) - x0), bh = Math.max(1, Math.max(...own.map((p) => p.y)) - y0);
      const k = Math.min((frame.w - 90) / bw, (frame.h - 70) / bh, 6);
      // kept over the sheet, so that no bare paper shows beside it
      const over = (want: number, from: number, size: number) => Math.min(from, Math.max(from + size - Q * k, want));
      const ox = over(frame.x + (frame.w - bw * k) / 2 - x0 * k, frame.x, frame.w), oy = over(frame.y + 12 + (frame.h - bh * k) / 2 - y0 * k, frame.y, frame.h);
      lens = { k, ox, oy };
      c.save(); c.beginPath(); c.rect(frame.x, frame.y, frame.w, frame.h); c.clip();
      c.fillStyle = '#d6bd8c'; c.fillRect(frame.x, frame.y, frame.w, frame.h);
      c.drawImage(base, ox, oy, Q * k, Q * k);
      c.restore();
      c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(frame.x, frame.y, frame.w, frame.h);
      c.lineWidth = 0.8; c.strokeRect(frame.x + 3, frame.y + 3, frame.w - 6, frame.h - 6);
      c.font = face(px, false); c.textAlign = 'center'; c.textBaseline = 'middle';
      letter(c, 'Boston harbour', frame.x + frame.w / 2, frame.y + 13);
      write(c, inside, own.map((p) => ({ x: p.x * k + ox, y: p.y * k + oy })), { x: frame.x + 4, y: frame.y + 22, w: frame.w - 8, h: frame.h - 26 }, [], px);
    }
    place();
  }

  /** unseen keys over the names, for a screen reader and a keyboard */
  function place() {
    const shown = new Map(drawn.map((d) => [d.item, d]));
    for (const i of items) {
      const d = shown.get(i);
      const on = !!d && d.mark.x >= 0 && d.mark.x <= W && d.mark.y >= 0 && d.mark.y <= H;
      i.el.hidden = !on;
      if (!d || !on) continue;
      const m = markBox(d.mark);
      const x = Math.min(m.x, d.label.x), y = Math.min(m.y, d.label.y);
      const w = Math.max(44, Math.max(m.x + m.w, d.label.x + d.label.w) - x), ht = Math.max(44, Math.max(m.y + m.h, d.label.y + d.label.h) - y);
      Object.assign(i.el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${ht}px` });
      i.el.dataset.at = `${Math.round(d.mark.x)},${Math.round(d.mark.y)}`;
    }
  }

  function draw() {
    if (el.hidden) return;
    drawAims();
    W = area.clientWidth; H = area.clientHeight;
    if (!W || !H) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    // the parchment is painted large once, so that looking closer stays sharp
    const g = ctx.g;
    const wanted = new Set(ctx.sim.aims(g).filter((a) => !a.done).map((a) => a.place));
    const make = (place: Place | null, at: P, name: string, kind: MarkKind, holder: Place['holder'], post?: string): Item => {
      const item: Item = {
        place, at, name, kind, holder, aim: !!place && wanted.has(place.id),
        el: btn('', () => open(item), { class: 'r-place', 'data-place': place?.id ?? post ?? 'home', 'aria-label': place ? `${name}. ${HOLDER[holder]}` : post ? name : 'Home, Boston' }),
      };
      return item;
    };
    items = [make(null, home(), 'Boston', 'home', 'town'),
      // farms and road posts: held in our colour, lost in the enemy's
      ...(g.posts ?? []).map((p) => make(null, p, p.held ? p.name : `${p.name}, lost`, 'camp', p.held ? 'town' : 'british', p.id)),
      ...g.places.filter((p) => p.known).map((p) => make(p, p, p.name, p.kind, p.holder)).sort((a, b) => Number(b.aim) - Number(a.aim))];
    names.replaceChildren(...items.map((i) => i.el));
    // the parchment is painted large once, so that looking closer stays sharp
    const lay = (side: number) => {
      Q = side;
      base.width = base.height = Math.round(Q * dpr * MOST);
      map = ctx.view.chart(ctx.g, base);
    };
    lay(Math.min(W, H));
    // a crowded sheet draws back to the top, to leave the harbour its room below
    const c = canvas.getContext('2d')!;
    const px = document.body.classList.contains('r-big') ? 16 : 13;
    const widths = items.map((i) => { c.font = face(px, i.kind === 'home'); return Math.ceil(c.measureText(i.name).width) + 2; });
    crowded = !layout(items.map((i) => sheet(i.at)), widths, px + 4, { x: 2, y: 2, w: Q - 4, h: Q - 4 }).clear;
    if (crowded && H - Q < 186) lay(Math.min(W, H - 186));
    restX = (W - Q) / 2; restY = crowded ? 0 : (H - Q) / 2;
    clampPan();
    paint();
  }

  const iconFor = (text: string): Art => (/trade|route/i.test(text) ? 'trade' : /spy/i.test(text) ? 'eye' : /attack|take|storm|drive/i.test(text) ? 'aim' : 'resolve');
  function drawAims() {
    const list = ctx.sim.aims(ctx.g).slice(0, 3);
    aims.hidden = !list.length;
    aims.replaceChildren(...list.map((a) => btn(
      [art(a.done ? 'tick' : iconFor(`${a.id} ${a.text}`)), h('span', {}, a.text)],
      () => (a.done ? ctx.toast('Done already.', 'good') : a.place ? ctx.openPlace(a.place) : openChapters(ctx).some((c) => c.id === a.id) ? stepsSheet(ctx) : ctx.toast(a.text)),
      { class: 'r-aim', 'data-aim': a.id })));
  }

  return {
    el, close, draw,
    get up() { return !el.hidden; },
    open() { el.hidden = false; s = 1; draw(); },
  };
}
