// Night and winter, and what only the war chapters show: lamps and fires, outlying posts.
import type { Game } from '../types';
import { canvas, context, fix, hash, tileAt, wx, wyl } from './math';
import { put, type Sprite } from './atlas';
import type { Frame } from './frame';
import { flag } from './places';

export interface Light { x: number; y: number; r: number; fire?: boolean }

export const winterNow = (game: Game): boolean => !!game.chapters?.open?.guntrain;

/** where the gate of Ticonderoga stands */
export const GATE = { x: 28, y: 22 };

function glows(game: Game): Light[] {
  const out: Light[] = [];
  const at = (x: number, y: number, r: number, fire = false, up = 20) => out.push({ x: wx(x, y), y: wyl(x, y) - up, r, fire });
  const inSight = (p: { x: number; y: number }) => (tileAt(game.seen, p.x, p.y) ?? 0) >= 2;
  for (const b of game.buildings) {
    if (b.ruin || b.built < 1 || b.type === 'field' || b.type === 'stockade' || b.type === 'well') continue;
    const x = b.x + b.size / 2, y = b.y + b.size / 2;
    if (b.type === 'lighthouse') at(x, y, 520, false, 190);
    else if (b.type === 'breastwork') at(x, y + 0.6, 170, true);
    else at(x + 0.3, y + 0.5, 80 + b.size * 14, false, 34);
  }
  for (const c of game.companies) if (c.men >= 1 && (c.side === 'town' || inSight(c))) at(c.x, c.y, 150, false, 40);
  for (const s of game.ships) if (s.side === 'town' || inSight(s)) at(s.x, s.y, s.kind === 'boat' || s.kind === 'fisher' ? 100 : 190, false, 60);
  for (const c of game.carts ?? []) at(c.x, c.y, 130, false, 40);
  for (const p of game.places ?? []) {
    if (p.holder === 'none' || !p.known) continue;
    at(p.x + 1.4, p.y + 1.8, 150, true);
    at(p.x - 2, p.y + 0.4, 110, true);
  }
  if (game.night && game.chapters?.open?.ticonderoga) { at(GATE.x - 0.9, GATE.y + 0.9, 130, true, 50); at(GATE.x + 0.9, GATE.y - 0.9, 130, true, 50); }
  for (const p of game.posts ?? []) at(p.x, p.y + 1, p.held ? 110 : 300, !p.held, 40);
  for (const m of game.marks ?? []) if (!m.done) at(m.at.x, m.at.y, 110, false, 20);
  return out;
}

const rims = new WeakMap<Sprite, Sprite>();
/** the upper left edge of a figure, in moon colour: the figure less itself moved down and right */
function rim(s: Sprite): Sprite {
  let out = rims.get(s);
  if (!out) {
    const c = canvas(s.w, s.h), g = context(c), by = Math.max(1, s.d);
    g.drawImage(s.img, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
    g.globalCompositeOperation = 'destination-out';
    g.drawImage(s.img, s.x, s.y, s.w, s.h, by, by, s.w, s.h);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = 'rgb(128,170,255)'; g.fillRect(0, 0, s.w, s.h);
    out = { ...s, img: c, x: 0, y: 0 };
    rims.set(s, out);
  }
  return out;
}

const lamps = new Map<string, CanvasImageSource>();
function lamp(tone: string): CanvasImageSource {
  let c = lamps.get(tone);
  if (!c) {
    const made = canvas(128, 128), g = context(made), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, `rgba(${tone},0.85)`); grad.addColorStop(0.25, `rgba(${tone},0.34)`); grad.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    c = made;
    lamps.set(tone, made);
    fix(made, (b) => lamps.set(tone, b));
  }
  return c;
}

/** the morning the King's ships stand in under the Heights: rose above, gold below */
export function daybreak(f: Frame): void {
  const game = f.game;
  if (game.night || !game.chapters?.open?.dorchester || !game.ships.some((s) => s.side === 'foe' && (s.kind === 'frigate' || s.kind === 'sloopofwar'))) return;
  const g = f.g, cam = f.cam, sky = g.createLinearGradient(0, 0, cam.W, cam.H);
  sky.addColorStop(0, 'rgba(255,128,120,0.2)'); sky.addColorStop(0.5, 'rgba(255,184,96,0.14)'); sky.addColorStop(1, 'rgba(92,96,170,0.18)');
  g.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
  g.fillStyle = sky;
  g.fillRect(0, 0, cam.W, cam.H);
}

/** Turn the finished picture to night: everything sinks into blue, then each flame gives its own light back. */
export function nightfall(f: Frame, dark: number): void {
  if (dark < 0.02) return;
  const g = f.g, cam = f.cam;
  g.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = dark;
  g.fillStyle = 'rgb(124,150,214)';
  g.fillRect(0, 0, cam.W, cam.H);
  // moonlight: a thin blue over all, so that the darkest places are blue and not black
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = dark * 0.1;
  g.fillStyle = 'rgb(60,100,190)';
  g.fillRect(0, 0, cam.W, cam.H);
  g.globalCompositeOperation = 'lighter';
  // moonlight catches the edge of every man, so a line of them reads in the dark
  g.globalAlpha = dark * 0.3;
  g.setTransform(cam.scale * cam.dpr, 0, 0, cam.scale * cam.dpr, cam.ox * cam.dpr, cam.oy * cam.dpr);
  for (const r of f.rims) put(g, rim(r.s), r.x, r.y, r.k, r.mirror);
  g.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
  for (const [i, l] of glows(f.game).entries()) {
    const x = l.x * cam.scale + cam.ox, y = l.y * cam.scale + cam.oy, flick = f.still ? 1 : 1 + Math.sin(f.time * (l.fire ? 11 : 4) + i * 7) * (l.fire ? 0.09 : 0.03), r = l.r * cam.scale * flick * 1.6;
    if (x + r < 0 || x - r > cam.W || y + r < 0 || y - r > cam.H) continue;
    g.globalAlpha = dark * (l.fire ? 0.66 : 0.48);
    g.drawImage(lamp(l.fire ? '255,134,44' : '255,180,84'), x - r, y - r * 0.8, r * 2, r * 1.6);
    g.globalAlpha = dark;
    const core = Math.max(5, 21 * cam.scale) * flick;
    g.drawImage(lamp('255,226,150'), x - core, y - core, core * 2, core * 2);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}

/** where each of the King's redoubts was thrown up: it stands after its company has broken */
const redoubts = new WeakMap<Game, Map<number, { x: number; y: number }>>();
export function earthworks(f: Frame): void {
  let list = redoubts.get(f.game);
  if (!list) redoubts.set(f.game, (list = new Map()));
  for (const c of f.game.companies) if (c.name === 'Redoubt' && !list.has(c.id)) list.set(c.id, { x: c.x, y: c.y });
  if (!f.game.chapters?.open?.saratoga) { list.clear(); return; }
  for (const p of list.values()) {
    // the work lies just before the men, towards the town's lines
    for (const [dx, dy] of [[-0.6, 1.4], [1.4, 0.9]] as const) {
      const X = wx(p.x + dx, p.y + dy), Y = wyl(p.x + dx, p.y + dy), s = f.art.get('logwork');
      if (f.seen(X - 220, Y - 160, X + 220, Y + 80)) f.items.push({ y: Y, draw: () => put(f.g, s, X, Y, 0.82) });
    }
  }
}

/** Farms and road posts in the war: a flag over those held, fire where one is lost. */
export function outposts(f: Frame): void {
  const g = f.g;
  for (const p of f.game.posts ?? []) {
    const X = wx(p.x, p.y), Y = wyl(p.x, p.y);
    if (!f.seen(X - 220, Y - 260, X + 220, Y + 90)) continue;
    const name = !p.held ? 'ruin' : p.kind === 'farm' ? 'barn' : 'logwork', s = f.art.get(name);
    f.items.push({ y: Y, draw: () => {
      put(g, s, X, Y, 0.85);
      if (p.held && p.kind === 'farm') put(g, f.art.get('haycows'), X + 110, Y + 34, 0.7);
      flag(f, X - 84, Y + 8, 104, p.held ? ['#2f5f9e', '#e8e2cc'] : ['#b3261e', '#e8e2cc'], !p.held);
    } });
    if (p.held || f.dt <= 0) continue;
    if (Math.random() < f.dt * 7) f.fx.add('flame', X + (hash(Math.floor(f.time * 20), 1) - 0.5) * 90, Y - 30 - Math.random() * 30, { life: 0.8, size: 26, grow: 1.6, vy: -40, alpha: 0.9 });
    if (Math.random() < f.dt * 5) f.fx.add('dark', X + (Math.random() - 0.5) * 60, Y - 80, { life: 3.4, size: 30, grow: 3, vy: -34, vx: 9, alpha: 0.55 });
  }
}
