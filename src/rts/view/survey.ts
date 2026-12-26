// The old chart's linework: smooth shores from the tile grid, and roads thinned to one line.
import { MAP } from './math';

export function mask(is: (i: number) => boolean): Float32Array {
  const out = new Float32Array(MAP * MAP);
  for (let i = 0; i < out.length; i++) out[i] = is(i) ? 1 : 0;
  return out;
}

/** a few rounds of 1-2-1 blur, so that contours come out as curves and not as stairs */
export function soften(field: Float32Array, rounds: number): Float32Array {
  let from = field;
  for (let r = 0; r < rounds; r++) for (const step of [1, MAP]) {
    const to = new Float32Array(from.length);
    for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
      const i = y * MAP + x, at = step === 1 ? x : y;
      to[i] = (from[i]! * 2 + from[at > 0 ? i - step : i]! + from[at < MAP - 1 ? i + step : i]!) / 4;
    }
    from = to;
  }
  return from;
}

/** the corners of each square of tile centres, the map's edge stretched out to the frame */
function squares(field: Float32Array, each: (x: number[], y: number[], v: number[]) => void): void {
  const at = (x: number, y: number) => field[Math.min(MAP - 1, Math.max(0, y)) * MAP + Math.min(MAP - 1, Math.max(0, x))]!;
  for (let y = -1; y < MAP; y++) for (let x = -1; x < MAP; x++) {
    each([x + 0.5, x + 1.5, x + 1.5, x + 0.5], [y + 0.5, y + 0.5, y + 1.5, y + 1.5], [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)]);
  }
}

function fill(g: CanvasPath, level: number): Corners {
  return (x, y, v) => {
    let first = true;
    const to = (px: number, py: number) => { if (first) g.moveTo(px, py); else g.lineTo(px, py); first = false; };
    for (let a = 0; a < 4; a++) {
      const b = (a + 1) % 4;
      if (v[a]! > level) to(x[a]!, y[a]!);
      if (v[a]! > level !== v[b]! > level) { const t = (level - v[a]!) / (v[b]! - v[a]!); to(x[a]! + (x[b]! - x[a]!) * t, y[a]! + (y[b]! - y[a]!) * t); }
    }
    if (!first) g.closePath();
  };
}

/** adds to the path everything where the field is over the level */
export function above(g: CanvasRenderingContext2D, field: Float32Array, level: number): void { squares(field, fill(g, level)); }

/** the same for one window of a field given corner by corner */
export function aboveOf(g: CanvasPath, value: (x: number, y: number) => number, x0: number, y0: number, x1: number, y1: number, level: number): void {
  window_(value, x0, y0, x1, y1, fill(g, level));
}

function window_(value: (x: number, y: number) => number, x0: number, y0: number, x1: number, y1: number, each: Corners): void {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) each([x + 0.5, x + 1.5, x + 1.5, x + 0.5], [y + 0.5, y + 0.5, y + 1.5, y + 1.5], [value(x, y), value(x + 1, y), value(x + 1, y + 1), value(x, y + 1)]);
}

type Corners = (x: number[], y: number[], v: number[]) => void;
function cross(g: CanvasRenderingContext2D, level: number): Corners {
  return (x, y, v) => {
    const cut: number[] = [];
    for (let a = 0; a < 4; a++) {
      const b = (a + 1) % 4;
      if (v[a]! > level !== v[b]! > level) { const t = (level - v[a]!) / (v[b]! - v[a]!); cut.push(x[a]! + (x[b]! - x[a]!) * t, y[a]! + (y[b]! - y[a]!) * t); }
    }
    for (let i = 0; i + 3 < cut.length; i += 4) { g.moveTo(cut[i]!, cut[i + 1]!); g.lineTo(cut[i + 2]!, cut[i + 3]!); }
  };
}

/** adds to the path the line where the field crosses the level */
export function contour(g: CanvasRenderingContext2D, field: Float32Array, level: number): void { squares(field, cross(g, level)); }

/** the same for one window of a field given tile by tile */
export function contourOf(g: CanvasRenderingContext2D, value: (x: number, y: number) => number, x0: number, y0: number, x1: number, y1: number, level: number): void {
  window_(value, x0, y0, x1, y1, cross(g, level));
}

// neighbours clockwise from north
const DX = [0, 1, 1, 1, 0, -1, -1, -1], DY = [-1, -1, 0, 1, 1, 1, 0, -1];

/** thins the road tiles to a line (Zhang and Suen's method), then adds it to the path as smooth runs */
export function tracks(g: CanvasRenderingContext2D, road: Float32Array): void {
  const on = (x: number, y: number) => (x >= 0 && y >= 0 && x < MAP && y < MAP && road[y * MAP + x]! > 0 ? 1 : 0);
  for (let thinned = true; thinned;) {
    thinned = false;
    for (const pass of [0, 1]) {
      const drop: number[] = [];
      for (let i = 0; i < road.length; i++) {
        if (!road[i]) continue;
        const x = i % MAP, y = Math.floor(i / MAP), n = DX.map((dx, d) => on(x + dx, y + DY[d]!));
        const count = n.reduce<number>((a, b) => a + b, 0), turns = n.filter((v, d) => !v && n[(d + 1) % 8]).length;
        const [north, east, south, west] = [n[0]!, n[2]!, n[4]!, n[6]!];
        const side = pass ? north * east * west + north * south * west : north * east * south + east * south * west;
        if (count >= 2 && count <= 6 && turns === 1 && !side) drop.push(i);
      }
      for (const i of drop) road[i] = 0;
      thinned ||= drop.length > 0;
    }
  }
  const used = new Set<number>();
  const links = (i: number) => {
    const x = i % MAP, y = Math.floor(i / MAP), out: number[] = [];
    // a diagonal step counts only where no square step does the same work
    for (let d = 0; d < 8; d++) if (on(x + DX[d]!, y + DY[d]!) && (d % 2 === 0 || (!on(x + DX[d]!, y) && !on(x, y + DY[d]!)))) out.push(i + DY[d]! * MAP + DX[d]!);
    return out;
  };
  const key = (a: number, b: number) => Math.min(a, b) * MAP * MAP + Math.max(a, b);
  const walk = (start: number) => {
    for (const first of links(start)) {
      if (used.has(key(start, first))) continue;
      const run = [start];
      let from = start, to: number | undefined = first;
      while (to !== undefined) {
        used.add(key(from, to));
        run.push(to);
        const here: number = to, next: number[] = links(here);
        from = here;
        to = next.length === 2 ? next.find((n) => !used.has(key(here, n))) : undefined;
      }
      const px = (i: number) => (i % MAP) + 0.5, py = (i: number) => Math.floor(i / MAP) + 0.5;
      g.moveTo(px(run[0]!), py(run[0]!));
      for (let i = 1; i < run.length - 1; i++) g.quadraticCurveTo(px(run[i]!), py(run[i]!), (px(run[i]!) + px(run[i + 1]!)) / 2, (py(run[i]!) + py(run[i + 1]!)) / 2);
      g.lineTo(px(run[run.length - 1]!), py(run[run.length - 1]!));
    }
  };
  // from the ends and forks first, then whatever closes on itself
  for (let i = 0; i < road.length; i++) if (road[i] && links(i).length !== 2) walk(i);
  for (let i = 0; i < road.length; i++) if (road[i]) walk(i);
}
