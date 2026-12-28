/** The painted town: the picture, what you built standing in it, the soldiers, and the name plates over it. */
import { btn, h } from '../../ui/dom';
import { put, shade, sprite } from '../../war/ui/paint';
import type { BuildKind, Built } from '../types';
import type { TownProps } from './parts';
import towns from './towns.json';

type Pt = [number, number];
/** `plots` are dry ground, `shore` the water's edge */
const TOWNS = towns as unknown as Record<string, { src: string; plots: Pt[]; shore: Pt[] }>;
export const still = matchMedia('(prefers-reduced-motion: reduce)');
export const RISE = 900;

export interface Chimney { x: number; y: number; r: number }
export interface Drawn { chimneys: Chimney[]; /** a painted sheet had not arrived */ missing: boolean }
/** what the picture is drawn on and from; `base` keeps everything that stands still */
export interface Easel {
  stage: HTMLElement; canvas: HTMLCanvasElement; base: HTMLCanvasElement; board: HTMLElement; marks: HTMLElement;
  pictures: Map<string, HTMLImageElement>; /** buildings coming up out of the ground, and since when */ rising: Map<BuildKind, number>;
  props: TownProps; redraw(): void; /** the free plot was tapped */ build(): void;
}

const BY_WATER: BuildKind[] = ['wharf', 'shipyard', 'fishery'];

/** Which plot each building stands on: sea trades take the shore while there is room, the rest dry ground. */
function seat(built: Built[], land: number, total: number): (Built | undefined)[] {
  const on: (Built | undefined)[] = Array.from({ length: total });
  const take = (b: Built, from: number, to: number) => {
    for (let i = from; i < to; i++) if (!on[i]) { on[i] = b; return true; }
    return false;
  };
  const later = built.filter((b) => !(BY_WATER.includes(b.kind) ? take(b, land, total) : take(b, 0, land)));
  for (const b of later) take(b, 0, total);
  return on;
}

interface Look {
  name: string; art: string;
  /** painted width at level 1, before the screen's scale */
  w: number;
  /** what joins it at level 2 */
  extra: string;
  /** chimney, as shares of the painted box */
  smoke?: Pt;
}
export const LOOKS: Record<BuildKind, Look> = {
  market: { name: 'Market', art: 'stalls', w: 78, extra: 'cart' },
  wharf: { name: 'Wharf', art: 'wharf', w: 92, extra: 'barrels' },
  fishery: { name: 'Fishery', art: 'fisherhouse', w: 66, extra: 'racks', smoke: [0.22, 0.06] },
  fur: { name: 'Trading post', art: 'post', w: 74, extra: 'pelts' },
  shipyard: { name: 'Shipyard', art: 'shipyard', w: 94, extra: 'logs' },
  press: { name: 'Press', art: 'printshop', w: 68, extra: 'barrels', smoke: [0.64, 0.05] },
  meeting: { name: 'Meeting house', art: 'meetinghouse', w: 70, extra: 'cart' },
  committee: { name: 'Committee room', art: 'tavern', w: 68, extra: 'barrels', smoke: [0.6, 0.05] },
  drill: { name: 'Drill ground', art: 'camp', w: 90, extra: 'kegs' },
  armory: { name: 'Armory', art: 'smithy', w: 74, extra: 'kegs', smoke: [0.66, 0.03] },
  battery: { name: 'Gun battery', art: 'battery', w: 82, extra: 'kegs' },
  cellars: { name: 'Hidden cellars', art: 'cabin', w: 66, extra: 'kegs', smoke: [0.36, 0.05] },
};
/** the market gets its hall from level 2 */
export const artOf = (kind: BuildKind, level: number) => (kind === 'market' && level > 1 ? 'market' : LOOKS[kind].art);

export const menAt = (g: TownProps['g'], place: string, side: 'us' | 'crown') => g.forces.filter((f) => f.at === place && f.side === side).reduce((n, f) => n + f.men, 0);

function picture(pictures: Map<string, HTMLImageElement>, src: string, redraw: () => void): HTMLImageElement {
  let img = pictures.get(src);
  if (!img) {
    img = new Image();
    img.addEventListener('load', redraw);
    img.src = `${import.meta.env.BASE_URL}cause/${src}.webp`;
    pictures.set(src, img);
  }
  return img;
}

/** Draws everything that stands still into `base` and lays the name plates over it. */
export function drawTown({ stage, canvas, base, board, marks, pictures, rising, props, redraw, build }: Easel): Drawn | null {
  if (!stage.clientWidth) return null;
  const { g: game, id } = props, p = game.places[id];
  const W = stage.clientWidth, H = stage.clientHeight + 14, res = Math.min(2, devicePixelRatio || 1);
  canvas.width = base.width = Math.round(W * res); canvas.height = base.height = Math.round(H * res);
  canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
  const c = base.getContext('2d')!;
  c.setTransform(res, 0, 0, res, 0, 0);
  c.fillStyle = '#4c5a2c'; c.fillRect(0, 0, W, H);

  const town = TOWNS[id]!;
  const plots = [...town.plots, ...town.shore];
  const img = picture(pictures, town.src, redraw), ready = img.complete && img.naturalWidth > 0;
  const nw = ready ? img.naturalWidth : 900, nh = ready ? img.naturalHeight : 1000;
  const k = Math.max(W / nw, H / nh), iw = nw * k, ih = nh * k, s = Math.max(0.95, W / 393 * 1.1);
  // slide the picture so that all the plots show between the board and the sheet
  const ys = plots.map((q) => q[1] * ih);
  const freeTop = board.offsetTop + board.offsetHeight, freeBot = H - 14;
  const top = Math.min(...ys) - 60 * s, bot = Math.max(...ys) + 40;
  const want = bot - top > freeBot - freeTop ? freeBot - bot : (freeTop + freeBot - top - bot) / 2;
  const ox = (W - iw) / 2, oy = Math.min(0, Math.max(H - ih, want));
  if (ready) c.drawImage(img, ox, oy, iw, ih);
  const winter = game.season === 'winter';
  if (ready && winter) snow(c, W, H, .9, .5);
  const at = (q: Pt): Pt => [Math.max(46, Math.min(W - 46, ox + q[0] * iw)), oy + q[1] * ih];

  let missing = false;
  const stamp = (n: string, x: number, y: number, width: number) => {
    const sp = sprite(n);
    if (!sp) { missing = true; return null; }
    const q = width / (sp.w / sp.d);
    put(c, sp, x, y, q);
    return { left: x - sp.ax / sp.d * q, top: y - sp.ay / sp.d * q, w: sp.w / sp.d * q, h: sp.h / sp.d * q };
  };

  const spots = plots.map(at);
  const stands = seat(p.built, town.plots.length, spots.length);
  const order = spots.map((_, i) => i).sort((a, b) => spots[a]![1] - spots[b]![1]);
  const chimneys: Chimney[] = [];
  const tops: number[] = [];
  const now = performance.now();
  for (const i of order) {
    const [x, y] = spots[i]!, b = stands[i];
    if (!b) { stake(c, x, y, s); continue; }
    const look = LOOKS[b.kind], width = look.w * s * (1 + (b.level - 1) * 0.11);
    const t = rising.has(b.kind) ? Math.min(1, (now - rising.get(b.kind)!) / RISE) : 1;
    c.save();
    if (t < 1) {
      // it comes up out of the ground
      c.beginPath(); c.rect(0, 0, W, y + width * 0.2); c.clip();
      c.translate(0, (1 - t) * (1 - t) * width * 0.7);
    }
    glow(c, x, y, width);
    if (b.level > 2) stamp('clapboard', x - width * 0.48, y - width * 0.2, width * 0.55);
    const box = stamp(artOf(b.kind, b.level), x, y, width);
    if (b.level > 1) stamp(look.extra, x + width * 0.46, y + width * 0.14, width * (look.extra === 'barrels' || look.extra === 'kegs' ? 0.28 : 0.44));
    if (b.level > 2) flag(c, x + width * 0.36, y - width * 0.06, s);
    c.restore();
    if (t < 1) dust(c, x, y, width, t);
    else if (box && look.smoke) chimneys.push({ x: box.left + box.w * look.smoke[0], y: box.top + box.h * look.smoke[1], r: 2.6 * s });
    tops[i] = box?.top ?? y - width * 0.7;
  }

  // a lighter fall over what stands on the ground
  if (winter) snow(c, W, H, .25, .14);

  // ---------- soldiers and name plates ----------
  const taken: Rect[] = [{ l: board.offsetLeft, t: 0, r: board.offsetLeft + board.offsetWidth, b: freeTop }];
  const wanted: { node: HTMLElement; x: number; y: number; above: number }[] = [];
  // a free plot is offered only where something can be put up
  let free = !(p.held || props.view.build.some((o) => !o.blocked));
  spots.forEach(([x, y], i) => {
    const b = stands[i];
    if (b) wanted.push({ node: h('span', { class: 't-plate' }, LOOKS[b.kind].name, h('small', {}, `level ${b.level}`)), x, y: y + 5, above: tops[i]! });
    else if (!free) {
      free = true;
      wanted.push({ node: btn(['Free plot', h('small', {}, 'tap to build')], build, { class: 't-plate t-free' }), x, y: y + 12 * s, above: y - 14 * s });
    }
  });
  marks.replaceChildren(...wanted.map((w) => w.node));
  for (const w of wanted) {
    const bw = w.node.offsetWidth, bh = w.node.offsetHeight;
    const tries: Pt[] = [[0, w.y], [0, w.above - bh], [0, w.y + bh * 0.6], [-bw * 0.5, w.y], [bw * 0.5, w.y], [-bw * 0.5, w.above - bh], [bw * 0.5, w.above - bh], [0, w.y - bh], [0, w.y + bh * 1.2]];
    const boxes = tries.map(([dx, ty]) => {
      const l = Math.max(3, Math.min(W - bw - 3, w.x + dx - bw / 2)), t = Math.max(freeTop + 2, Math.min(freeBot - bh - 2, ty));
      return { l, t, r: l + bw, b: t + bh };
    });
    const best = boxes.find((r) => !taken.some((o) => meet(r, o)))
      ?? boxes.reduce((a, r) => (covered(r, taken) < covered(a, taken) ? r : a));
    taken.push(best);
    w.node.style.left = `${best.l}px`; w.node.style.top = `${best.t}px`;
  }

  const crown = menAt(game, id, 'crown'), ours = menAt(game, id, 'us');
  const troops = (coat: 'regular' | 'militia', men: number, label: string | null) => {
    const count = Math.min(8, 3 + Math.floor(men / 500)), gap = 13 * s, width = gap * 4 + 16;
    const node = label ? h('span', { class: 't-plate t-red' }, label) : null;
    if (node) marks.append(node);
    const bw = node?.offsetWidth ?? 0, bh = node?.offsetHeight ?? 0;
    const built = spots.map(([px, py], i) => (stands[i] ? { l: px - 34, t: py - 44, r: px + 34, b: py + 8 } : { l: px - 26, t: py - 12, r: px + 26, b: py + 12 }));
    // the clearest patch of ground, low in the picture where the lanes are; their number stands over their heads
    let body_: Rect = { l: 0, t: freeBot - 60, r: width, b: freeBot - 8 }, sign_: Rect | null = null, score = -Infinity;
    for (let x = width / 2 + 6; x <= W - width / 2 - 6; x += 14) {
      for (let y = freeTop + 46 + bh; y <= freeBot - 8; y += 10) {
        const body = { l: x - width / 2, t: y - 44, r: x + width / 2, b: y + 6 };
        const l = Math.max(3, Math.min(W - bw - 3, x - bw / 2));
        const sign = node ? { l, t: body.t - bh - 1, r: l + bw, b: body.t - 1 } : null;
        const clear = -(covered(body, taken) + (sign ? covered(sign, taken) : 0)) * 10 - covered(body, built)
          - Math.abs(x - W / 2) - Math.abs(y - (freeBot - 24)) * 4;
        if (clear > score) { score = clear; body_ = body; sign_ = sign; }
      }
    }
    for (let i = 0; i < count; i++) {
      const row = i < 4 ? 0 : 1, x = (body_.l + body_.r) / 2 + ((i % 4) - 1.5) * gap + row * gap / 2, y = body_.b - 18 + row * 11;
      shade(c, x, y, 7 * s, 2.6 * s);
      stamp(`${coat}_1_0`, x, y, 15 * s);
    }
    taken.push(body_);
    if (node && sign_) {
      node.style.left = `${sign_.l}px`; node.style.top = `${sign_.t}px`;
      taken.push(sign_);
    }
  };
  if (crown) troops('regular', crown, `${crown.toLocaleString('en-US')} regulars`);
  if (ours) troops('militia', ours, null);

  return { chimneys, missing };
}

/** the still picture, and light smoke from the chimneys */
export function paintTown({ stage, canvas, base }: Easel, chimneys: Chimney[], time: number): void {
  const c = canvas.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(base, 0, 0);
  const res = canvas.width / (stage.clientWidth || 1);
  c.setTransform(res, 0, 0, res, 0, 0);
  if (still.matches) return;
  chimneys.forEach((ch, n) => {
    for (let i = 0; i < 4; i++) {
      const a = (time / 3200 + i / 4 + n * 0.37) % 1;
      c.fillStyle = `rgba(226,220,208,${(0.42 * (1 - a)).toFixed(3)})`;
      c.beginPath(); c.arc(ch.x + a * a * 11, ch.y - a * 24, ch.r * (0.7 + a * 1.6), 0, 7); c.fill();
    }
  });
}

interface Rect { l: number; t: number; r: number; b: number }
const meet = (a: Rect, b: Rect) => a.l < b.r + 2 && a.r > b.l - 2 && a.t < b.b + 2 && a.b > b.t - 2;
const covered = (a: Rect, others: Rect[]) => others.reduce((n, o) => n + Math.max(0, Math.min(a.r, o.r) - Math.max(a.l, o.l)) * Math.max(0, Math.min(a.b, o.b) - Math.max(a.t, o.t)), 0);

/** drains the green and lays a pale snow over everything drawn so far */
function snow(c: CanvasRenderingContext2D, w: number, h: number, drain: number, white: number): void {
  c.save();
  c.globalCompositeOperation = 'saturation'; c.fillStyle = `rgba(128,128,128,${drain})`; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'screen'; c.fillStyle = `rgba(176,194,216,${white})`; c.fillRect(0, 0, w, h);
  c.restore();
}

/** trodden earth under a building, so it stands clear of the painted roofs */
function glow(c: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  c.save();
  c.translate(x, y - w * 0.08); c.scale(1, 0.55);
  const g = c.createRadialGradient(0, 0, w * 0.2, 0, 0, w * 0.72);
  g.addColorStop(0, 'rgba(166,138,84,.95)'); g.addColorStop(0.65, 'rgba(140,118,66,.75)'); g.addColorStop(1, 'rgba(140,118,66,0)');
  c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, w * 0.72, 0, 7); c.fill();
  c.restore();
}

/** an empty plot: cleared earth with four stakes */
function stake(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  glow(c, x, y + 4 * s, 56 * s);
  c.save();
  c.setLineDash([4, 3]); c.lineWidth = 1.5; c.strokeStyle = '#ffd56a';
  const q: Pt[] = [[x - 24 * s, y], [x, y - 12 * s], [x + 24 * s, y], [x, y + 12 * s]];
  c.beginPath(); q.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); c.stroke();
  c.fillStyle = '#3d2616';
  for (const [a, b] of q) c.fillRect(a - 1.5, b - 7 * s, 3, 8 * s);
  c.restore();
}

function flag(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.save();
  c.fillStyle = '#3d2616'; c.fillRect(x - 1, y - 34 * s, 2, 34 * s);
  c.fillStyle = '#2f6cb4'; c.strokeStyle = '#0d2038'; c.lineWidth = 0.8;
  c.beginPath(); c.moveTo(x + 1, y - 34 * s);
  c.quadraticCurveTo(x + 9 * s, y - 37 * s, x + 17 * s, y - 32 * s);
  c.lineTo(x + 16 * s, y - 23 * s);
  c.quadraticCurveTo(x + 9 * s, y - 28 * s, x + 1, y - 24 * s);
  c.closePath(); c.fill(); c.stroke();
  c.restore();
}

function dust(c: CanvasRenderingContext2D, x: number, y: number, w: number, t: number): void {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, d = w * (0.25 + t * 0.4);
    c.fillStyle = `rgba(214,188,140,${(0.75 * (1 - t)).toFixed(3)})`;
    c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.4 - t * 6, w * (0.08 + t * 0.12), 0, 7); c.fill();
  }
}
