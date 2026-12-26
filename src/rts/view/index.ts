import type { CreateView, Fx, Game, P, Target, Age, View, ViewState } from '../types';
import { chart } from './chart';
import { places } from './places';
import { carts } from './travel';
import { cityLife } from './town';
import { loadArt, type Art } from './atlas';
import { Buildings, ghost } from './buildings';
import { Camera } from './camera';
import { Ranks } from './companies';
import { Effects } from './effects';
import { Field } from './field';
import { Flora } from './flora';
import { Fog } from './fog';
import type { Frame, Item } from './frame';
import { Ground } from './ground';
import { MAP, canvas as makeCanvas, context, setMap, tileAt, wx, wy } from './math';
import { Minimap } from './minimap';
import { Motion } from './motion';
import { markers, selection, SIZES } from './overlay';
import { villagers } from './people';
import { pick } from './pick';
import { Quality } from './quality';
import { portrait, type Face } from './portrait';
import { ships } from './ships';
import { stakedOut, stockade } from './stockade';
import { fightAt } from './fight';
import { survey } from './hills';
import { daybreak, earthworks, nightfall, outposts, winterNow } from './mood';
import { treads, worldSig } from './world';
import { country, islands, waterfront } from './scenery';

export const createView: CreateView = (canvas) => new IsoView(canvas);

class IsoView implements View {
  private g: CanvasRenderingContext2D;
  private cam = new Camera();
  private art: Art | null = null;
  private ground: Ground | null = null;
  private field = new Field();
  private motion = new Motion();
  private effects = new Effects();
  private flora = new Flora();
  private buildings = new Buildings();
  private ranks = new Ranks();
  private fog = new Fog();
  private map = new Minimap();
  private quality = new Quality();
  private handled = new WeakSet<Fx>();
  private time = 0;
  private touched = -Infinity;
  private dawn = 0;
  private dark = NaN;
  private grade = makeCanvas(1, 1);
  private water: ImageBitmap | null = null;
  private calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private seed = NaN;

  constructor(private canvas: HTMLCanvasElement) {
    this.g = context(canvas, { alpha: false });
  }

  async load(onProgress: (f: number) => void): Promise<void> {
    this.art = await loadArt(onProgress);
    this.ground = new Ground(this.art, this.field);
    this.water = await createImageBitmap(this.art.tex.water);
  }

  resize(cssW: number, cssH: number): void {
    const dpr = Math.min(this.quality.dpr, window.devicePixelRatio || 1);
    this.cam.W = Math.max(1, cssW); this.cam.H = Math.max(1, cssH); this.cam.dpr = dpr;
    this.canvas.width = Math.round(this.cam.W * dpr); this.canvas.height = Math.round(this.cam.H * dpr);
    this.paintGrade();
  }
  insets(top: number, bottom: number): void {
    // the picture stays where it is; only what counts as its middle moves
    const before = this.cam.midY;
    this.cam.top = top; this.cam.bottom = bottom;
    this.cam.y += (this.cam.midY - before) / this.cam.scale;
  }
  look(p: P, zoom?: number, now?: boolean): void { this.cam.look(p, zoom, now || this.calm.matches); }
  pan(dx: number, dy: number): void { this.touched = performance.now(); this.cam.pan(dx, dy); }
  zoomAt(f: number, x: number, y: number): void { this.touched = performance.now(); this.cam.zoomAt(f, x, y); }
  toScreen(p: P) { return this.cam.toScreen(p); }
  toTile(x: number, y: number): P { return this.cam.toTile(x, y); }
  pick(game: Game, x: number, y: number): Target { this.touched = performance.now(); return pick(game, this.art, this.cam, this.ranks, x, y); }
  minimap(game: Game, target: HTMLCanvasElement): void { this.map.draw(game, target, this.cam); }
  chart(game: Game, target: HTMLCanvasElement) { return chart(game, target); }
  portrait(target: HTMLCanvasElement, what: Face, age: Age, level?: number): void { if (this.art) portrait(this.art, target, what, age, level); }
  frameFight(game: Game): boolean {
    // the player's touch always wins
    if (performance.now() - this.touched < 4000) return false;
    const at = fightAt(game);
    if (!at) return false;
    const p = this.cam.toScreen(at), inMiddle = Math.abs(p.x - this.cam.W / 2) < this.cam.W * 0.25 && Math.abs(p.y - this.cam.midY) < this.cam.H * 0.2;
    if (this.cam.zoom >= 1 && inMiddle) return false;
    this.cam.look(at, Math.max(this.cam.zoom, 1.1), this.calm.matches, 2.2);
    return true;
  }
  dispose(): void { this.ground?.dispose(); this.art?.dispose(); this.art = null; this.canvas.width = 0; }

  /** warm evening light from the upper left and darkened corners, made once per size */
  private paintGrade(): void {
    const w = Math.ceil(this.cam.W / 2), h = Math.ceil(this.cam.H / 2), c = (this.grade = makeCanvas(w, h)), g = context(c);
    const warm = g.createLinearGradient(0, 0, w, h);
    warm.addColorStop(0, 'rgba(255,196,96,0.16)'); warm.addColorStop(0.5, 'rgba(255,226,160,0.09)'); warm.addColorStop(1, 'rgba(255,220,170,0.04)');
    g.fillStyle = warm; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h / 2); g.scale(w / 2, h / 2);
    const dark = g.createRadialGradient(0, 0, 0.95, 0, 0, 1.5);
    dark.addColorStop(0, 'rgba(14,8,2,0)'); dark.addColorStop(1, 'rgba(14,8,2,0.2)');
    g.fillStyle = dark; g.fillRect(-1, -1, 2, 2);
  }

  /** two sheets of moving water, laid as tiles: a pattern fill of the whole screen costs Chromium 100 ms a frame */
  private sea(): void {
    const g = this.g, cam = this.cam, k = cam.scale * cam.dpr, t = this.calm.matches ? 0 : this.time, tex = this.water;
    if (!tex) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    const layer = (size: number, dx: number, dy: number, alpha: number) => {
      const w = 768 * size * k, h = w * 0.8, ox = (cam.ox * cam.dpr + dx * k) % w, oy = (cam.oy * cam.dpr + dy * k) % h;
      g.globalAlpha = alpha;
      for (let y = oy > 0 ? oy - h : oy; y < this.canvas.height; y += h) for (let x = ox > 0 ? ox - w : ox; x < this.canvas.width; x += w) {
        // whole pixels, so that no seam shows between tiles
        const left = Math.floor(x), top = Math.floor(y);
        g.drawImage(tex, left, top, Math.ceil(x + w) - left, Math.ceil(y + h) - top);
      }
    };
    layer(0.72, t * 9 % (768 * 0.72), t * 4 % (768 * 0.72 * 0.8), 1);
    if (!this.quality.level) layer(1.13, -t * 7 % (768 * 1.13) + 210, t * 6 % (768 * 1.13 * 0.8) + 90, 0.38);
    g.globalAlpha = 1;
  }

  /** what has just happened, turned into pictures; each happening once */
  private happen(game: Game): void {
    for (const e of game.fx) {
      if (this.handled.has(e)) continue;
      this.handled.add(e);
      const fx = this.effects;
      if (e.t === 'shot') {
        const x = wx(e.from.x, e.from.y), y = wy(e.from.x, e.from.y), X = wx(e.to.x, e.to.y), Y = wy(e.to.x, e.to.y), d = Math.hypot(X - x, Y - y) || 1;
        const ship = game.ships.some((s) => Math.hypot(s.x - e.from.x, s.y - e.from.y) < 2);
        if (e.big) {
          const dx = (X - x) / d, dy = (Y - y) / d, h = ship ? 45 : 30;
          fx.muzzle(x + dx * (ship ? 90 : 40), y + dy * (ship ? 45 : 20) - h, dx, dy, 0, true);
          const wet = tileAt(game.terrain, e.to.x, e.to.y) === 'water';
          fx.ball(x + dx * 90, y + dy * 45 - h, X, Y - 10, wet);
        } else if (!game.companies.some((c) => Math.hypot(c.x - e.from.x, c.y - e.from.y) < 1.5)) fx.muzzle(x, y - 90, (X - x) / d, (Y - y) / d);
      } else if (e.t === 'volley') {
        for (const m of this.ranks.of(e.id)) fx.add('white', wx(m.x, m.y), wy(m.x, m.y) - 42, { wait: 0.15, life: 7 + (m.x % 1) * 4, size: 40, grow: 2.8, vx: 7, vy: -3, alpha: 0.6 });
      } else if (e.t === 'fall') this.ranks.fall(e.x, e.y, e.kind, e.fx, e.fy, this.time);
      else if (e.t === 'treefall') this.flora.fell(e.x, e.y, e.kind, this.time);
      else if (e.t === 'gain') fx.gain(wx(e.x, e.y), wy(e.x, e.y), e.store, e.n);
      else if (e.t === 'done') fx.burst('dust', wx(e.x, e.y), wy(e.x, e.y) + 20, 22, 150, 46, 1.6);
      else if (e.t === 'burned') { fx.burst('dark', wx(e.x, e.y), wy(e.x, e.y) - 40, 18, 90, 70, 3); fx.burst('flame', wx(e.x, e.y), wy(e.x, e.y) - 30, 10, 60, 30, 0.8); }
      else if (e.t === 'born') fx.burst('dust', wx(e.x, e.y), wy(e.x, e.y), 7, 30, 20, 0.9);
      else if (e.t === 'splash') fx.splash(wx(e.x, e.y), wy(e.x, e.y));
      else if (e.t === 'age') this.dawn = 1.6;
    }
  }

  render(game: Game, dt: number, ui: ViewState): void {
    if (!this.art || !this.ground) return;
    if (game.age < 3) this.art.early();
    const side = Math.round(Math.sqrt(game.terrain.length));
    if (side !== MAP) setMap(side);
    if (this.quality.tick(performance.now())) this.resize(this.cam.W, this.cam.H);
    const g = this.g, cam = this.cam, step = ui.paused ? 0 : Math.max(0, Math.min(0.1, dt));
    cam.step(dt);
    this.time += step;
    if (game.seed !== this.seed) {
      this.seed = game.seed;
      this.motion = new Motion(); this.effects = new Effects(); this.flora = new Flora(); this.ranks = new Ranks(); this.buildings = new Buildings();
    }
    const changed = this.field.update(game.terrain);
    if (changed) survey(this.field, game);
    this.art.winter = winterNow(game);
    this.ground.winter(this.art.winter);
    this.ground.setWorld(worldSig(game) + (this.art.get('pier').w > 1 ? '+' : '') + (this.art.get('hill_broad').w > 1 ? '+' : ''), () => treads(game), changed);
    this.effects.still = this.calm.matches;
    this.happen(game);
    this.effects.step(step);
    this.motion.tick();
    this.fog.update(game, dt);

    this.sea();
    this.ground.draw(g, cam);
    const k = cam.scale * cam.dpr;
    g.setTransform(k, 0, 0, k, cam.ox * cam.dpr, cam.oy * cam.dpr);
    g.imageSmoothingQuality = 'low';

    const view = cam.view(), items: Item[] = [];
    const frame: Frame = {
      g, game, art: this.art, cam, motion: this.motion, fx: this.effects, time: this.time, dt: step, ui, still: this.calm.matches, lite: this.quality.level > 0, items, folk: [], rims: [],
      seen: (x0, y0, x1, y1) => x1 > view.x0 && x0 < view.x1 && y1 > view.y0 && y0 < view.y1,
    };
    // each of these lays its ground marks at once and queues what stands up
    this.buildings.draw(frame);
    if (game.ring) stockade(frame, game.ring);
    else if (ui.outline === 'palisade' || ui.ghost?.type === 'stockade') stakedOut(frame, ui.ghost?.type !== 'stockade' || ui.ghost.ok);
    this.ranks.drawCorpses(frame);
    this.flora.draw(frame, this.field, changed);
    places(frame);
    cityLife(frame);
    country(frame, this.field);
    islands(frame, this.field);
    waterfront(frame);
    outposts(frame);
    earthworks(frame);
    ships(frame);
    carts(frame);
    villagers(frame);
    this.ranks.draw(frame);
    selection(frame, this.ranks);
    items.sort((a, b) => a.y - b.y);
    for (const item of items) item.draw();

    this.effects.draw(g, view);
    this.fog.draw(g, cam, this.field);
    if (ui.ghost && ui.ghost.type !== 'stockade') ghost(frame, ui.ghost.type, game.age, ui.ghost.x, ui.ghost.y, SIZES[ui.ghost.type], ui.ghost.ok);

    // dusk comes on over a second or so
    const want = game.night ? 1 : 0;
    this.dark = this.calm.matches || Number.isNaN(this.dark) ? want : this.dark + Math.max(-dt, Math.min(dt, want - this.dark));
    nightfall(frame, this.dark);
    daybreak(frame);
    g.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    g.drawImage(this.grade, 0, 0, cam.W, cam.H);
    if (this.dawn > 0 && !this.calm.matches) {
      this.dawn -= dt;
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(255,190,80,${Math.max(0, Math.sin((this.dawn / 1.6) * Math.PI)) * 0.12})`;
      g.fillRect(0, 0, cam.W, cam.H);
      g.globalCompositeOperation = 'source-over';
    }
    this.effects.words_(g, (x, y) => [x * cam.scale + cam.ox, y * cam.scale + cam.oy]);
    markers(frame, this.ranks);
  }
}

export type { ViewState };
