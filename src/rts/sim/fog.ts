/** What is in sight (2), what has been seen (1), and finding places by seeing them. */
import { MAP } from '../types';
import type { P } from '../types';
import { SIGHT } from './balance';
import { ACROSS, SIZE, chunkOf } from './nav';
import { idx, mid, note, working, type G } from './state';

/** chunks that hold tiles in sight, so only those are dimmed again */
const lit = new WeakMap<G, Uint8Array>();

function chunks(g: G): Uint8Array {
  let c = lit.get(g);
  if (!c) {
    lit.set(g, (c = new Uint8Array(ACROSS * ACROSS)));
    for (let i = 0; i < g.seen.length; i++) if (g.seen[i] === 2) c[chunkOf(i % MAP, (i / MAP) | 0)] = 1;
  }
  return c;
}

function light(g: G, on: Uint8Array, p: P, radius: number): void {
  // high ground sees farther
  const r = g.terrain[idx(Math.floor(p.x), Math.floor(p.y))] === 'hill' ? radius + SIGHT.hill : radius;
  const y1 = Math.min(MAP - 1, Math.floor(p.y + r));
  for (let y = Math.max(0, Math.floor(p.y - r)); y <= y1; y++) {
    const dy = y + 0.5 - p.y;
    const half = Math.sqrt(Math.max(0, r * r - dy * dy));
    const a = Math.max(0, Math.ceil(p.x - half - 0.5)), b = Math.min(MAP - 1, Math.floor(p.x + half - 0.5));
    if (b < a) continue;
    g.seen.fill(2, y * MAP + a, y * MAP + b + 1);
    for (let cx = (a / SIZE) | 0; cx <= ((b / SIZE) | 0); cx++) on[((y / SIZE) | 0) * ACROSS + cx] = 1;
  }
}

export function look(g: G): void {
  const on = chunks(g);
  const seen = g.seen;
  for (let c = 0; c < on.length; c++) {
    if (!on[c]) continue;
    on[c] = 0;
    const ox = (c % ACROSS) * SIZE, oy = ((c / ACROSS) | 0) * SIZE;
    for (let y = oy; y < oy + SIZE; y++) for (let i = y * MAP + ox; i < y * MAP + ox + SIZE; i++) if (seen[i] === 2) seen[i] = 1;
  }
  for (const b of g.buildings) light(g, on, mid(b), b.type === 'centre' ? SIGHT.centre : b.type === 'lighthouse' && working(b) ? SIGHT.lighthouse : SIGHT.building);
  // people standing on the same spot need only one lantern
  const done = new Set<number>();
  for (const v of g.villagers) {
    const k = ((v.y / 2) | 0) * MAP + ((v.x / 2) | 0);
    if (!done.has(k)) { done.add(k); light(g, on, v, SIGHT.villager); }
  }
  for (const c of g.companies) if (c.side === 'town') light(g, on, c, SIGHT.company);
  for (const p of g.places) {
    if (p.known || p.x >= MAP || !seen[idx(Math.floor(p.x), Math.floor(p.y))]) continue;
    p.known = true;
    if (g.time > 0) note(g, `You have found ${p.name}.`, 'good', p);
  }
}

/** marks a circle as known without anyone there */
export function reveal(g: G, p: P, r: number): void {
  for (let y = Math.max(0, Math.floor(p.y - r)); y <= Math.min(MAP - 1, Math.ceil(p.y + r)); y++) {
    for (let x = Math.max(0, Math.floor(p.x - r)); x <= Math.min(MAP - 1, Math.ceil(p.x + r)); x++) {
      if ((x + 0.5 - p.x) ** 2 + (y + 0.5 - p.y) ** 2 <= r * r && !g.seen[idx(x, y)]) g.seen[idx(x, y)] = 1;
    }
  }
}
