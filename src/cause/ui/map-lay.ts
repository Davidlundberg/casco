/** Where things are on the painting, how the roads run, and where a board or a piece can stand without hiding another. */
import type { SiteId } from '../types';

/** the painting's own size */
export const MW = 1024, MH = 1536;

/** towns as painted (as in the campaign's map); the places beyond it are set near its border */
export const AT: Record<SiteId, [number, number]> = {
  boston: [740, 625], charlestown: [735, 410], cambridge: [372, 545], concord: [372, 340], salem: [690, 250],
  gloucester: [862, 180], newburyport: [505, 178], worcester: [295, 725], plymouth: [592, 940], providence: [170, 1115],
  portsmouth: [350, 80], ticonderoga: [70, 110], springfield: [60, 720], oneida: [70, 420], stockbridge: [65, 935],
  london: [915, 1360], philadelphia: [90, 1385],
};
/** the point each road leans toward, chosen so none seems to run through a third town */
const BEND: Record<string, [number, number]> = {
  'boston-cambridge': [560, 655], 'boston-charlestown': [682, 515], 'cambridge-charlestown': [540, 415], 'charlestown-salem': [655, 325],
  'cambridge-concord': [408, 445], 'cambridge-worcester': [360, 660], 'concord-worcester': [165, 505], 'cambridge-plymouth': [545, 715],
  'cambridge-providence': [425, 865], 'plymouth-providence': [400, 1105], 'providence-worcester': [130, 900],
  'gloucester-salem': [790, 240], 'newburyport-salem': [600, 185], 'newburyport-portsmouth': [485, 95],
  'springfield-worcester': [170, 690], 'springfield-ticonderoga': [160, 420],
};
/** where each place's trade goes: out to sea, or off to the west. [x, y, by sea] */
export const TRADE: Partial<Record<SiteId, [number, number, boolean]>> = {
  boston: [975, 700, true], charlestown: [950, 465, true], salem: [945, 350, true], gloucester: [985, 265, true],
  newburyport: [760, 75, true], portsmouth: [690, 45, true], plymouth: [880, 990, true], providence: [330, 1350, true],
  springfield: [10, 825, false], ticonderoga: [10, 235, false], stockbridge: [10, 1045, false], oneida: [10, 520, false],
};

/** where each board likes to sit, in screen pixels from its pin, set by hand so that all are clear on a phone; the tight corners first */
export const BOARD: [SiteId, number, number][] = [
  ['ticonderoga', 28, 31], ['portsmouth', 62, 4], ['newburyport', 2, 31], ['gloucester', 7, -31], ['salem', 5, 31], ['charlestown', 56, 8],
  ['concord', -60, 0], ['oneida', 6, 31], ['cambridge', 0, 31], ['springfield', 25, -31], ['boston', 6, 31], ['worcester', 8, 31],
  ['stockbridge', 27, 31], ['plymouth', 0, 31], ['providence', 15, 31], ['london', -11, -31], ['philadelphia', 17, -31],
];

export interface Pt { x: number; y: number }
export type Box = [number, number, number, number];

export const curve = (p: [number, number], c: [number, number], q: [number, number]): [number, number][] =>
  Array.from({ length: 17 }, (_, i) => {
    const t = i / 16, u = 1 - t;
    return [u * u * p[0] + 2 * u * t * c[0] + t * t * q[0], u * u * p[1] + 2 * u * t * c[1] + t * t * q[1]];
  });

/** one road as points on the painting, from the first place to the second */
function track(a: SiteId, b: SiteId): [number, number][] {
  const p = AT[a], q = AT[b];
  const c = BEND[a < b ? `${a}-${b}` : `${b}-${a}`] ?? [(p[0] + q[0]) / 2 + 30, (p[1] + q[1]) / 2];
  return curve(p, c, q);
}

export const scaled = (list: [number, number][], s: number): Pt[] => list.map(([x, y]) => ({ x: x * s, y: y * s }));
/** a way through several places at a scale, following the bends of the roads */
export const winding = (way: SiteId[], s: number): Pt[] => way.length < 2 ? scaled(way.map((id) => AT[id]), s)
  : scaled(way.slice(1).flatMap((b, i) => track(way[i]!, b).slice(i ? 1 : 0)), s);

export const points = (list: Pt[]) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
const length = (way: Pt[]) => way.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - way[i]!.x, p.y - way[i]!.y), 0);

export function along(way: Pt[], t: number): Pt & { dx: number; dy: number } {
  let d = length(way) * t;
  for (let i = 0; i < way.length - 1; i++) {
    const a = way[i]!, b = way[i + 1]!, len = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= len || i === way.length - 2) {
      const k = len ? Math.min(1, d / len) : 1;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dx: b.x - a.x, dy: b.y - a.y };
    }
    d -= len;
  }
  return { ...way[0]!, dx: 0, dy: 0 };
}

/** the line with `head` px cut from its start and `tail` px from its end */
export function clip(way: Pt[], head: number, tail: number): Pt[] {
  const total = length(way) || 1;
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

/** Everything laid down so far, and the search for the next free spot. */
export function placer(bounds: Box, paved: Pt[]) {
  const taken: Box[] = [];
  /** how much it matters to hide each: 1 for a board or a mark */
  const weights: number[] = [];
  const [bl, bt, br, bb] = bounds;
  const reserve = (x: number, y: number, w: number, h: number, weight = 1) => { taken.push([x - w / 2, y - h / 2, x + w / 2, y + h / 2]); weights.push(weight); };
  /** how much of what is already placed would be hidden */
  const crowd = (x: number, y: number, w: number, h: number) => taken.reduce((n, [a, b, c, d], i) =>
    n + Math.max(0, Math.min(x + w / 2, c) - Math.max(x - w / 2, a)) * Math.max(0, Math.min(y + h / 2, d) - Math.max(y - h / 2, b)) * weights[i]!, 0);
  /** the cheapest spot that hides nothing already placed; `cost` says how far it is from where the thing belongs */
  function clear(wants: Pt[], near: Pt, w: number, h: number, cost: (p: Pt) => number): Pt {
    const free = ({ x, y }: Pt) => {
      const l = x - w / 2, r = x + w / 2, t = y - h / 2, b = y + h / 2;
      return l >= bl && r <= br && t >= bt && b <= bb && !taken.some(([a, b0, d, e]) => a < r && d > l && b0 < b && e > t);
    };
    // the place it likes best, if nothing is there
    const first = wants[0]!;
    if (free(first)) { reserve(first.x, first.y, w + 1, h + 1); return first; }
    let found: Pt | null = null, best = Infinity;
    const consider = (p: Pt, bonus: number) => {
      let c = cost(p) - bonus;
      if (c >= best || !free(p)) return;
      // lying over a road is allowed, but costs
      for (const q of paved) if (Math.abs(q.x - p.x) < w / 2 && Math.abs(q.y - p.y) < h / 2) c += 1.6;
      if (c < best) { found = p; best = c; }
    };
    wants.forEach((p, i) => consider(p, Math.max(0, 14 - i * 3)));
    // whatever was dragged to the edge of the painting is brought inside before the rings are searched
    const cx = Math.min(br - w / 2, Math.max(bl + w / 2, near.x)), cy = Math.min(bb - h / 2, Math.max(bt + h / 2, near.y));
    for (let r = 0; r <= 420; r += 4) {
      if (r - 90 > best) break;
      // points about a finger's width apart, so a narrow gap far out is not stepped over
      const n = r ? Math.max(32, Math.ceil(r / 2)) : 1;
      for (let k = 0; k < n; k++) consider({ x: cx + Math.cos(k * 2 * Math.PI / n) * r, y: cy + Math.sin(k * 2 * Math.PI / n) * r }, 0);
    }
    const at: Pt = found ?? { x: cx, y: cy };
    reserve(at.x, at.y, w + 1, h + 1);
    return at;
  }
  return { reserve, clear, crowd };
}
