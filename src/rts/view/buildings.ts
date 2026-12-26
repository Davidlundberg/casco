import type { Age, Building, BuildingType, Game } from '../types';
import { box, put, type Art, type Sprite } from './atlas';
import type { Frame } from './frame';
import { HH, HW, canvas, fix, context, hash, tileAt, wx, wyl as wy } from './math';
import { flame } from './flame';
import { SIZES } from './sizes';
import { strips } from './strips';
import { yard } from './yard';
import { bettered, dressing, forecourt } from './levels';

/** the picture of a building as first raised */
export function spriteName(type: BuildingType, age: Age, id: number): string {
  const h = hash(id, 11);
  switch (type) {
    case 'centre': return age === 1 ? 'great' : age === 2 ? 'centre2' : 'statehouse';
    case 'house':
      if (age === 1) return 'cottage';
      if (age === 2) return h < 0.6 ? 'clapboard' : 'cabin';
      return h < 0.7 ? 'clapboard' : 'cabin';
    case 'mill': return age === 1 ? 'workshed' : 'mill';
    case 'longwharf': return 'wharf';
    case 'breastwork': return 'logwork';
    case 'stockade': return 'gate';
    default: return type;
  }
}

/** art size of a building against the footprint its picture was painted for */
export const sizeOf = (b: { type: BuildingType; size: number }) => (b.size || 1) / (SIZES[b.type] || 1);

/** chimney tops and forges, as shares of the sprite's box */
const CHIMNEYS: Record<string, [number, number][]> = {
  cabin: [[0.385, 0.04]], clapboard: [[0.27, 0.06]], brick: [[0.3, 0.02], [0.8, 0.17]], garrison: [[0.63, 0.02]], smithy: [[0.62, 0.02]],
  wharf: [[0.63, 0.01]], cottage: [[0.61, 0.02]], great: [[0.31, 0.02]], dutch: [[0.66, 0.02]], terrace: [[0.22, 0.02], [0.68, 0.14]],
  tavern: [[0.33, 0.15], [0.6, 0.03]], saltbox: [[0.32, 0.01]], jettied: [[0.5, 0.01]], fisherhouse: [[0.28, 0.01]], gambrel: [[0.5, 0.01]],
  yellow: [[0.53, 0.01]], georgian: [[0.29, 0.01], [0.73, 0.07]], printshop: [[0.54, 0.01]], warehouse: [[0.68, 0.01]], market: [[0.7, 0.24]], lighthouse: [[0.78, 0.56]], powdermill: [[0.31, 0.07]],
};
/** low open works: people walk over their front half */
const LOW = new Set<BuildingType>(['wharf', 'shipyard', 'battery', 'longwharf', 'breastwork']);

export function footprint(b: { x: number; y: number; size: number }) {
  const n = b.size || 1;
  return { cx: wx(b.x + n / 2, b.y + n / 2), cy: wy(b.x + n / 2, b.y + n / 2), hw: n * HW, hh: n * HH };
}
export function diamond(g: CanvasRenderingContext2D, cx: number, cy: number, hw: number, hh: number): void {
  g.beginPath(); g.moveTo(cx, cy - hh); g.lineTo(cx + hw, cy); g.lineTo(cx, cy + hh); g.lineTo(cx - hw, cy); g.closePath();
}
export const covers = (list: Building[], x: number, y: number, pad = 0) =>
  list.some((b) => x > b.x - pad && y > b.y - pad && x < b.x + b.size + pad && y < b.y + b.size + pad);

let soft: HTMLCanvasElement | ImageBitmap | null = null;
/** the shade a building throws to the lower right */
function shade(g: CanvasRenderingContext2D, b: Building): void {
  if (!soft) {
    const c = canvas(320, 200), s = context(c);
    soft = c;
    // drawn far off the canvas so that only its blurred shadow lands: works everywhere, unlike ctx.filter
    s.shadowColor = 'rgba(10,16,6,1)'; s.shadowBlur = 16; s.shadowOffsetX = 1000;
    s.translate(-1000, 0);
    s.beginPath(); s.moveTo(130, 40); s.lineTo(210, 58); s.lineTo(296, 122); s.lineTo(246, 160); s.lineTo(140, 164); s.lineTo(58, 110); s.closePath(); s.fill();
    fix(c, (bitmap) => { soft = bitmap; });
  }
  const f = footprint(b), k = b.size / 2;
  g.globalAlpha = 0.34;
  g.drawImage(soft, f.cx - 130 * k, f.cy - 102 * k, 320 * k, 200 * k);
  g.globalAlpha = 1;
}

function stakes(f: Frame, b: Building, dashed: boolean): void {
  const g = f.g, { cx, cy, hw, hh } = footprint(b);
  diamond(g, cx, cy, hw - 8, hh - 4);
  g.fillStyle = 'rgba(125,92,52,0.45)'; g.fill();
  g.strokeStyle = '#e8d6ac'; g.lineWidth = 2.5; if (dashed) g.setLineDash([9, 7]);
  g.stroke(); g.setLineDash([]);
  for (const [x, y] of [[cx, cy - hh + 4], [cx + hw - 8, cy], [cx, cy + hh - 4], [cx - hw + 8, cy]] as const) {
    f.items.push({ y: y + 2, draw: () => { g.fillStyle = '#5c4020'; g.fillRect(x - 3, y - 20, 6, 22); g.fillStyle = '#d9b77c'; g.fillRect(x - 3, y - 22, 6, 4); } });
  }
}

export class Buildings {
  private puffed = new Map<number, number>();

  draw(f: Frame): void {
    const g = f.g, list = f.game.buildings;
    for (const b of list) if (b.type !== 'field' && b.type !== 'stockade' && b.built >= 0.5 && !b.ruin && !LOW.has(b.type)) {
      const p = footprint(b);
      if (f.seen(p.cx - p.hw * 2, p.cy - p.hw, p.cx + p.hw * 2, p.cy + p.hw)) shade(g, b);
    }
    for (const b of list) {
      if (b.type === 'stockade') continue;
      const { cx, cy, hw, hh } = footprint(b);
      if (!f.seen(cx - hw - 80, cy - 460, cx + hw + 80, cy + hh + 80)) continue;
      const front = (col: number) => cy + hh - Math.min(hw, Math.abs(col - cx)) * 0.5 - 8;
      const depth = LOW.has(b.type) ? () => cy - hh * 0.35 : front;
      if (b.waiting) { stakes(f, b, true); continue; }
      if (b.ruin) { strips(f, f.art.get('ruin'), cx, cy, b.size / 2.1, false, depth); continue; }
      if (b.type === 'field') { this.field(f, b); continue; }
      // the oldest houses are poor ones: weathered boards, smaller
      const worn = !!b.old && b.type === 'house';
      const [better, grown] = bettered(b.type, f.game.age, b.level ?? 0, b.id) ?? [spriteName(b.type, f.game.age, b.id), 1];
      const name = worn ? (['saltbox', 'jettied', 'fisherhouse'] as const)[Math.floor(hash(b.id, 13) * 3)]! : better, s = f.art.get(name), k = sizeOf(b) * (worn ? 0.9 : grown);
      if (b.built >= 1) forecourt(f, b);
      if (b.built < 1) this.rising(f, b, s, depth);
      else if (b.type === 'liberty') this.liberty(f, b, s);
      else {
        if (b.type === 'longwharf') { const pier = f.art.get('pier'); f.items.push({ y: cy - hh, draw: () => put(g, pier, cx + hw * 0.7, cy + hh * 0.9, k * 1.2) }); }
        strips(f, s, cx, cy, k, false, depth);
        this.smoke(f, b, s, name);
      }
      if (b.built >= 1) { this.decor(f, b); dressing(f, b); }
      if (b.upgrading !== undefined) this.scaffold(f, b, s, k);
      if (b.built >= 1 && b.type === 'house' && !worn && !f.lite) yard(f, b);
      if (b.fire > 0) this.fire(f, b, s);
    }
  }

  /** poles, planks and ladders round a building being bettered, climbing with the work */
  private scaffold(f: Frame, b: Building, s: Sprite, k: number): void {
    const { cx, cy, hw, hh } = footprint(b), q = box(s, cx, cy, k), g = f.g;
    const tall = Math.min(q.h * 0.78, 90 + b.size * 34), at = 0.3 + 0.7 * (b.upgrading ?? 0);
    const feet = [[cx - hw * 0.86, cy + hh * 0.04], [cx - hw * 0.43, cy + hh * 0.46], [cx, cy + hh * 0.86], [cx + hw * 0.43, cy + hh * 0.46], [cx + hw * 0.86, cy + hh * 0.04]] as const;
    f.items.push({ y: cy + hh + 1, draw: () => {
      const pole = (x0: number, y0: number, x1: number, y1: number, w: number, tone: string) => { g.strokeStyle = tone; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      for (const [x, y] of feet) { pole(x, y, x, y - tall * at - 14, 7, '#4a3218'); pole(x - 1.5, y, x - 1.5, y - tall * at - 14, 2.5, '#d2ad6e'); }
      for (let level = 0.36; level <= at + 0.02; level += 0.32) for (let i = 0; i + 1 < feet.length; i++) {
        const [x0, y0] = feet[i]!, [x1, y1] = feet[i + 1]!;
        pole(x0, y0 - tall * level, x1, y1 - tall * level, 9, '#8a6638'); pole(x0, y0 - tall * level - 3, x1, y1 - tall * level - 3, 2.5, '#e0bd80');
        if (i % 2 === 0) pole(x0, y0 - tall * (level - 0.32), x1, y1 - tall * level, 3, '#6b4a26');
      }
      const [lx, ly] = feet[1]!;
      for (const dx of [-7, 9]) pole(lx + 22 + dx, ly + 16, lx + dx, ly - tall * 0.36, 3.5, '#c9a466');
      for (let i = 1; i < 6; i++) pole(lx - 7 + 22 * (1 - i / 6), ly + 16 - (tall * 0.36 + 16) * (i / 6), lx + 9 + 22 * (1 - i / 6), ly + 16 - (tall * 0.36 + 16) * (i / 6), 2.5, '#c9a466');
    } });
    const pile = f.art.get('logs');
    f.items.push({ y: cy + hh + 6, draw: () => put(g, pile, cx - hw * 0.66, cy + hh * 0.8, 0.62) });
  }

  private rising(f: Frame, b: Building, s: Sprite, depth: (col: number) => number): void {
    const { cx, cy } = footprint(b), p = b.built;
    stakes(f, b, false);
    if (p < 0.55) {
      const pile = f.art.get('logs');
      f.items.push({ y: cy + 6, draw: () => put(f.g, pile, cx - b.size * 14, cy + 6, Math.min(1, b.size / 2)) });
    }
    if (p < 0.2) return;
    if (p < 0.96) strips(f, f.art.get('frame'), cx, cy, b.size / 2.15, false, depth, { from: 1 - Math.min(1, 0.3 + (p - 0.2) / 0.3 * 0.7) });
    if (p >= 0.6) strips(f, s, cx, cy, sizeOf(b), false, (c) => depth(c) + 0.5, { from: 1 - (0.3 + (p - 0.6) / 0.4 * 0.7) });
  }

  private field(f: Frame, b: Building): void {
    const g = f.g, { cx, cy, hw, hh } = footprint(b), s = f.art.get('field');
    if (b.built < 1) {
      stakes(f, b, false);
      g.globalAlpha = Math.min(1, b.built * 1.1); put(g, s, cx, cy); g.globalAlpha = 1;
      return;
    }
    put(g, s, cx, cy);
    dressing(f, b);
    // the near fence stands in front of whoever works the rows
    const q = box(s, cx, cy);
    for (let x = q.x; x < q.x + q.w; x += 36) {
      const mid = x + 18, y = cy + hh - Math.min(hw, Math.abs(mid - cx)) * 0.5 - 4;
      f.items.push({ y, draw: () => {
        g.save(); g.beginPath();
        g.moveTo(x, y - 30 + (mid < cx ? -9 : 9)); g.lineTo(x + 36.6, y - 30 + (mid < cx ? 9 : -9)); g.lineTo(x + 36.6, y + 70); g.lineTo(x, y + 70);
        g.clip(); put(g, s, cx, cy); g.restore();
      } });
    }
    this.decor(f, b);
    if (b.fire > 0) this.fire(f, b, s);
  }

  /** the pole stands still and the flag flies */
  private liberty(f: Frame, b: Building, s: Sprite): void {
    const { cx, cy } = footprint(b), q = box(s, cx, cy);
    if (!f.seen(q.x, q.y, q.x + q.w, q.y + q.h)) return;
    f.items.push({ y: cy + 6, draw: () => {
      const g = f.g;
      const part = (u: number, v: number, w: number, h: number, dy = 0) =>
        g.drawImage(s.img, s.x + u * s.w, s.y + v * s.h, w * s.w, h * s.h, q.x + u * q.w, q.y + v * q.h + dy, w * q.w + 0.5, h * q.h);
      part(0, 0, 0.36, 0.55); part(0, 0.55, 1, 0.45);
      for (let i = 0; i < 10; i++) part(0.36 + i * 0.064, 0, 0.064, 0.55, f.still ? 0 : Math.sin(f.time * 6 - i * 0.7) * i * 0.55);
    } });
  }

  private smoke(f: Frame, b: Building, s: Sprite, name: string): void {
    const at = CHIMNEYS[name];
    if (!at || f.dt <= 0) return;
    const beat = Math.floor(f.time * 4 + b.id * 0.37);
    if (this.puffed.get(b.id) === beat) return;
    this.puffed.set(b.id, beat);
    const { cx, cy } = footprint(b), q = box(s, cx, cy);
    for (const [u, v] of at) f.fx.add('white', q.x + u * q.w, q.y + v * q.h - 4, { life: 4.6, size: 20, grow: 3.6, vx: 13 + hash(beat, b.id) * 9, vy: -30, alpha: 0.3 });
    if (b.type === 'smithy') f.fx.add('flame', q.x + q.w * 0.52, q.y + q.h * 0.64, { life: 0.5, size: 46, grow: 1.2, alpha: 0.55 });
  }

  private fire(f: Frame, b: Building, s: Sprite): void {
    const { cx, cy, hh } = footprint(b), q = box(s, cx, cy), n = 3 + Math.round(b.fire * 4);
    const flat = b.type === 'field';
    for (let i = 0; i < n; i++) {
      const x = q.x + q.w * (0.24 + hash(b.id, i, 1) * 0.52), y = flat ? cy + (hash(b.id, i, 2) - 0.5) * hh : q.y + q.h * (0.34 + hash(b.id, i, 2) * 0.42);
      const size = (10 + hash(b.id, i, 3) * 15) * (0.6 + b.fire * 0.7);
      f.items.push({ y: cy + hh + 2, draw: () => flame(f.g, x, y, size, f.time * 9 + i * 2.1) });
      if (f.dt > 0 && hash(i, Math.floor(f.time * 30), b.id) < f.dt * 5) {
        if (hash(b.id, i, Math.floor(f.time * 47)) < 0.55) f.fx.add(i % 3 ? 'dark' : 'grey', x, y - size * 1.5, { wait: 0.2, life: 4.5, size: size * 1.2, grow: 3.8, vx: 14 + hash(i, Math.floor(f.time * 11)) * 22, vy: -50, alpha: 0.3 });
        f.fx.add('spark', x, y - size, { life: 1.1, size: 6, grow: 0.5, vx: (hash(i, b.id) - 0.5) * 50, vy: -110 });
      }
    }
  }

  private decor(f: Frame, b: Building): void {
    const n = b.size, h = hash(b.id, 23);
    const spots: [string, number, number, number][] =
      b.type === 'centre' ? [['barrels', n + 0.25, 0.9, 0.95], ...(f.game.age > 1 ? [['cart', -0.7, n - 0.7, 0.9] as [string, number, number, number]] : [])]
      : b.type === 'house' ? (h < 0.3 ? [['haystack', -0.4, n - 0.4, 0.8]] : h < 0.55 ? [['barrels', n + 0.25, 0.5, 0.85]] : h < 0.8 ? [['logs', -0.45, n - 0.6, 0.75]] : [])
      : b.type === 'mill' ? [['cart', n + 0.7, n - 0.4, 1], ['logs', -0.55, n - 0.2, 1]]
      : b.type === 'garrison' ? [['cannon', n + 0.4, n - 0.5, 1]]
      : b.type === 'smithy' ? [['barrels', n + 0.3, 0.6, 0.85]]
      : b.type === 'shipyard' ? [['logs', n + 0.4, 0.6, 1]]
      : b.type === 'post' ? [['pelts', n + 0.35, n - 0.5, 1]]
      : b.type === 'powdermill' ? [['kegs', -0.4, n - 0.4, 1]]
      : b.type === 'field' && h < 0.7 ? [['haystack', n + 0.45, 0.5, 0.95]] : [];
    for (const [name, dx, dy, k] of spots) {
      const x = b.x + dx, y = b.y + dy;
      if (occupied(f.game, x, y) || covers(f.game.buildings, x, y, 0.2)) continue;
      const X = wx(x, y), Y = wy(x, y);
      if (!f.seen(X - 100, Y - 100, X + 100, Y + 40)) continue;
      f.g.fillStyle = 'rgba(12,16,6,0.24)';
      f.g.beginPath(); f.g.ellipse(X + 10, Y + 3, 34 * k, 13 * k, 0.1, 0, 7); f.g.fill();
      f.items.push({ y: Y, draw: () => put(f.g, f.art.get(name), X, Y, k) });
    }
  }
}

function occupied(game: Game, x: number, y: number): boolean {
  const t = tileAt(game.terrain, x, y);
  return t !== 'grass' && t !== 'dirt';
}

/** The see-through copy that shows where a building would go. */
export function ghost(f: { g: CanvasRenderingContext2D; art: Art }, type: BuildingType, age: Age, x: number, y: number, size: number, ok: boolean): void {
  const g = f.g, p = footprint({ x, y, size });
  diamond(g, p.cx, p.cy, p.hw, p.hh);
  g.fillStyle = ok ? 'rgba(110,220,90,0.34)' : 'rgba(230,60,45,0.4)'; g.fill();
  g.strokeStyle = ok ? '#c6ffa8' : '#ff9a86'; g.lineWidth = 3.5; g.stroke();
  g.globalAlpha = 0.66;
  const [name, grown] = bettered(type, age, type === 'house' ? 1 : 0, 1) ?? [spriteName(type, age, 1), 1];
  put(g, f.art.get(name), p.cx, p.cy, sizeOf({ type, size }) * grown);
  g.globalAlpha = 1;
}
