import { atEase } from './companies';
import type { Ring, RingPiece } from '../types';
import { ringPieces } from '../sim/ring';
import { box, layLog, put } from './atlas';
import type { Frame } from './frame';
import { clamp, hash, wx, wyl as wy } from './math';

const LOGS = ['logA', 'logB', 'logC'];
const AXES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** The ring of sharpened logs: each stake stands alone, so people pass behind and in front. */
export function stockade(f: Frame, ring: Ring): void {
  // paid for or not, a ring still waiting is only a line on the ground
  if (ring.waiting) { stakedOut(f, true); return; }
  const gates = gateways(ring.pieces);
  const total = ring.pieces.length, order = raising(ring);
  const taken = new Set(ring.pieces.map((p) => p.x + ',' + p.y));
  ring.pieces.forEach((p, i) => {
    const X = wx(p.x, p.y), Y = wy(p.x, p.y);
    if (!f.seen(X - 240, Y - 210, X + 240, Y + 110)) return;
    const built = ring.built * total - order[i]!;
    if (built <= 0) { peg(f, X, Y); return; }
    // while it goes up the rules give every piece part of its strength: that is not damage
    const health = ring.built < 1 || !p.maxHp ? 1 : p.hp / p.maxHp;
    // two stakes out to the edge of the tile toward each neighbour, so corners and ends always meet
    const at: [number, number, number][] = [];
    for (const [ax, ay] of AXES) if (taken.has(p.x + ax + ',' + (p.y + ay))) for (const t of [0.125, 0.375]) at.push([ax * t, ay * t, 1]);
    if (p.kind === 'corner') at.push([0, 0, 1.14], [0.04, 0.04, 1.02]);
    const gate = gates.find((q) => q.pieces.includes(p));
    for (let k = 0; k < at.length; k++) {
      if (built < 1 && k >= built * at.length) break;
      const [dx, dy, tall] = at[k]!, x = p.x + dx, y = p.y + dy;
      // the gateway itself is left open for the leaves
      if (gate && across(gate, x, y) < GAP) continue;
      stake(f, x, y, i * 7 + k, health, tall);
    }
  });
  if (ring.built >= 1) for (const q of gates) gate(f, q, ring);
}

/** half the width of the gateway, in tiles */
const GAP = 0.78;

interface Gateway { x: number; y: number; along: 'x' | 'y'; health: number; pieces: RingPiece[] }
const across = (g: Gateway, x: number, y: number) => Math.abs(g.along === 'x' ? x - g.x : y - g.y);

/** neighbouring gate pieces make one gate */
function gateways(pieces: RingPiece[]): Gateway[] {
  const out: Gateway[] = [];
  for (const p of pieces) {
    if (p.kind !== 'gate') continue;
    const health = p.maxHp ? p.hp / p.maxHp : 1;
    const g = out.find((q) => q.along === p.along && q.pieces.some((o) => Math.abs(o.x - p.x) + Math.abs(o.y - p.y) < 1.2));
    if (!g) { out.push({ x: p.x, y: p.y, along: p.along, health, pieces: [p] }); continue; }
    g.pieces.push(p);
    g.x = g.pieces.reduce((a, o) => a + o.x, 0) / g.pieces.length;
    g.y = g.pieces.reduce((a, o) => a + o.y, 0) / g.pieces.length;
    g.health = Math.min(g.health, health);
  }
  return out;
}

const turns = new WeakMap<Ring, number[]>();
/** the order the stakes go up: round the ring, not row by row */
function raising(ring: Ring): number[] {
  let order = turns.get(ring);
  if (!order) {
    const n = ring.pieces.length, cx = ring.pieces.reduce((a, p) => a + p.x, 0) / n, cy = ring.pieces.reduce((a, p) => a + p.y, 0) / n;
    const byAngle = ring.pieces.map((p, i) => ({ i, a: Math.atan2(p.y - cy, p.x - cx) })).sort((a, b) => a.a - b.a);
    order = new Array<number>(n);
    byAngle.forEach((e, at) => { order![e.i] = at; });
    turns.set(ring, order);
  }
  return order;
}

let plan: RingPiece[] | null = null;
/** where the palisade will stand: pegs and a cord along the line, and a pair of tall posts at each gateway */
export function stakedOut(f: Frame, ok: boolean): void {
  const pieces = (plan ??= ringPieces()), g = f.g, tone = ok ? '#f3e2ae' : '#ff9a86';
  const at = new Map(pieces.map((p) => [p.x + ',' + p.y, p]));
  g.lineCap = 'round';
  for (const [dash, width, ink] of [[[], 7, 'rgba(30,18,6,0.5)'], [[14, 9], 3.5, tone]] as const) {
    g.setLineDash(dash); g.lineWidth = width; g.strokeStyle = ink;
    g.beginPath();
    for (const p of pieces) for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
      const q = at.get(p.x + dx + ',' + (p.y + dy));
      if (!q || (p.kind === 'gate' && q.kind === 'gate')) continue;
      g.moveTo(wx(p.x, p.y), wy(p.x, p.y) - 6); g.lineTo(wx(q.x, q.y), wy(q.x, q.y) - 6);
    }
    g.stroke();
  }
  g.setLineDash([]); g.lineCap = 'butt';
  for (const p of pieces) if (p.kind !== 'gate') peg(f, wx(p.x, p.y), wy(p.x, p.y));
  for (const q of gateways(pieces)) for (const side of [-GAP, GAP]) {
    const x = q.x + (q.along === 'x' ? side : 0), y = q.y + (q.along === 'y' ? side : 0), X = wx(x, y), Y = wy(x, y);
    f.items.push({ y: Y, draw: () => {
      g.fillStyle = '#4c3318'; g.fillRect(X - 4.5, Y - 46, 9, 48);
      g.fillStyle = tone; g.fillRect(X - 6, Y - 52, 12, 7);
    } });
  }
}

function peg(f: Frame, x: number, y: number): void {
  const g = f.g;
  f.items.push({ y, draw: () => { g.fillStyle = '#6b4a24'; g.fillRect(x - 2.5, y - 14, 5, 15); g.fillStyle = '#e3c48a'; g.fillRect(x - 2.5, y - 16, 5, 3); } });
}

function stake(f: Frame, x: number, y: number, seed: number, health: number, k: number): void {
  const X = wx(x, y), Y = wy(x, y) + hash(seed, 4) * 3, s = f.art.get(LOGS[Math.floor(hash(seed, 5) * 3)]!);
  const g = f.g, size = k * (0.8 + hash(seed, 6) * 0.09);
  const broken = health <= 0 || (health < 0.55 && hash(seed, 7) < 0.55 - health);
  g.fillStyle = 'rgba(12,16,6,0.22)';
  g.beginPath(); g.ellipse(X + 14, Y + 4, 20, 6, 0.3, 0, 7); g.fill();
  f.items.push({ y: Y, draw: () => {
    if (!broken) { put(g, s, X, Y, size); return; }
    // a stump of a stake, charred and leaning
    const b = box(s, 0, 0, size), keep = 0.28 + hash(seed, 8) * 0.25;
    g.save(); g.translate(X, Y); g.rotate((hash(seed, 9) - 0.5) * 0.7);
    g.drawImage(s.img, s.x, s.y + s.h * (1 - keep), s.w, s.h * keep, b.x, b.y + b.h * (1 - keep), b.w, b.h * keep);
    g.fillStyle = 'rgba(20,12,6,0.55)'; g.fillRect(b.x + 3, b.y + b.h * (1 - keep), b.w - 6, 7);
    g.restore();
  } });
}

/** how far each gate has swung: 0 shut, 1 wide open */
const swung = new Map<string, number>();

function gate(f: Frame, q: Gateway, ring: Ring): void {
  const n = ring.pieces.length, cx = ring.pieces.reduce((a, p) => a + p.x, 0) / n, cy = ring.pieces.reduce((a, p) => a + p.y, 0) / n;
  const [ux, uy] = q.along === 'x' ? [1, 0] : [0, 1];
  const inward = q.along === 'x' ? [0, Math.sign(cy - q.y)] : [Math.sign(cx - q.x), 0];
  const near = f.game.companies.some((c) => c.side === 'foe' && c.men > 0 && !atEase(c, f.game.age) && Math.hypot(c.x - q.x, c.y - q.y) < 9);
  const key = q.x + ',' + q.y, want = near ? 0 : 1;
  const open = swung.has(key) && !f.still ? clamp(swung.get(key)! + Math.sign(want - swung.get(key)!) * f.dt * 1.4, 0, 1) : want;
  swung.set(key, open);
  // posts stand a head above the wall
  for (const side of [-1, 1]) for (const [t, tall] of [[GAP + 0.02, 1.2], [GAP + 0.16, 1.1]] as const) stake(f, q.x + ux * side * t, q.y + uy * side * t, side * 31 + t * 100, 1, tall);
  if (q.health <= 0) { fallenLeaf(f, q.x + inward[0]! * 0.5, q.y + inward[1]! * 0.5, ux, uy); return; }
  for (const side of [-1, 1]) {
    const hx = q.x + ux * side * GAP, hy = q.y + uy * side * GAP;
    const angle = open * 1.75;
    const dx = -ux * side * Math.cos(angle) + inward[0]! * Math.sin(angle), dy = -uy * side * Math.cos(angle) + inward[1]! * Math.sin(angle);
    const ex = hx + dx * GAP, ey = hy + dy * GAP;
    leaf(f, wx(hx, hy), wy(hx, hy), wx(ex, ey), wy(ex, ey), q.health);
  }
  beam(f, q, ux, uy);
}

const DOOR = 52;

/** one painted plank leaf, standing on the ground line from the hinge to its free edge */
function leaf(f: Frame, x0: number, y0: number, x1: number, y1: number, health: number): void {
  const s = f.art.get('door'), g = f.g;
  // always laid left to right so that the planks are never mirrored into a back face
  const [ax, ay, bx, by] = x0 <= x1 ? [x0, y0, x1, y1] : [x1, y1, x0, y0];
  const depth = (ay + by) / 2 + 1;
  f.items.push({ y: depth, draw: () => {
    g.save();
    g.transform((bx - ax) / s.w, (by - ay) / s.w, 0, DOOR / s.h, ax, ay - DOOR);
    g.drawImage(s.img, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
    g.fillStyle = `rgba(20,10,4,${(by < ay ? 0.3 : 0.06) + (1 - health) * 0.3})`;
    g.fillRect(0, 0, s.w, s.h);
    g.restore();
  } });
}

/** a log laid from post to post above the leaves */
function beam(f: Frame, q: Gateway, ux: number, uy: number): void {
  const t = GAP + 0.14, x0 = wx(q.x - ux * t, q.y - uy * t), y0 = wy(q.x - ux * t, q.y - uy * t), x1 = wx(q.x + ux * t, q.y + uy * t), y1 = wy(q.x + ux * t, q.y + uy * t);
  const lift = DOOR + 9;
  f.items.push({ y: Math.max(y0, y1) + 2, draw: () => layLog(f.g, f.art.get('logB'), x0, y0 - lift, x1, y1 - lift, 12) });
}

function fallenLeaf(f: Frame, x: number, y: number, ux: number, uy: number): void {
  const s = f.art.get('door'), g = f.g, X = wx(x, y), Y = wy(x, y);
  f.items.push({ y: Y - 20, draw: () => {
    g.save(); g.translate(X, Y);
    g.transform(wx(ux, uy) * 0.8 / s.w, wy(ux, uy) * 0.8 / s.w, wx(uy, ux) * 0.9 / s.h, wy(uy, ux) * 0.9 / s.h, -30, -12);
    g.drawImage(s.img, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
    g.restore();
  } });
}
