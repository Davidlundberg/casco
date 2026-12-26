import type { Game, Res } from '../types';
import { put } from './atlas';
import { herds } from './deer';
import { cleared } from './places';
import type { Field } from './field';
import type { Frame } from './frame';
import { MAP, hash, mid, smooth, wx, wy } from './math';
import { underPeak } from './hills';
import { treeName } from './paint';

interface Plant { X: number; Y: number; name: string; k: number; mirror: boolean; shade: string | null; extra: boolean }
interface Fall { X: number; Y: number; name: string; born: number; dir: number }
/** a square of tiles whose plants are planted when first looked at */
interface Patch { sig: number; built: number; plants: Plant[] }

const PATCH = 8;
/** seconds a fresh stump is seen before the ground takes it back */
const STUMP = 90;

/** Trees, stumps, berry bushes and fish shoals, kept by map square so that only what is in view is touched. */
export class Flora {
  private patches: Patch[] = [];
  private across = 0;
  private seed = NaN;
  private res = new Map<number, Res>();
  private fish_: Res[] = [];
  private deer: Res[] = [];
  private open = new Set<number>();
  private places = -1;
  private wall = new Set<number>();
  /** every tree this session has seen, to leave a stump where one is gone */
  private grew = new Set<number>();
  private falls: Fall[] = [];
  /** tiles felled a short while ago, and when */
  private felled = new Map<number, number>();

  /** one pass over the resources: which squares have changed */
  private scan(game: Game, terrainChanged: boolean): void {
    const across = Math.ceil(MAP / PATCH);
    if (this.seed !== game.seed || this.across !== across) {
      this.seed = game.seed; this.across = across; this.grew.clear();
      this.patches = Array.from({ length: across * across }, () => ({ sig: 0, built: NaN, plants: [] }));
    }
    for (const p of this.patches) p.sig = terrainChanged ? p.built + 1 : 0;
    this.res.clear(); this.fish_ = []; this.deer = [];
    if ((game.places?.length ?? 0) !== this.places) { this.places = game.places?.length ?? 0; this.open = cleared(game); for (const p of this.patches) p.built = NaN; }
    for (const r of game.res) {
      if (r.kind === 'fish') { this.fish_.push(r); continue; }
      if (r.kind === 'deer') { this.deer.push(r); continue; }
      const x = Math.floor(r.x), y = Math.floor(r.y), tile = y * MAP + x;
      this.res.set(tile, r);
      if (r.kind !== 'berries') this.grew.add(tile);
      const patch = this.patches[Math.floor(y / PATCH) * across + Math.floor(x / PATCH)];
      if (patch) patch.sig = (patch.sig + Math.imul(tile + 1, (r.left <= 0 ? 3 : r.kind === 'berries' ? 7 + Math.ceil(r.left / 20) * 2 : 5))) | 0;
    }
    this.wall.clear();
    for (const p of game.ring?.pieces ?? []) {
      const tile = Math.floor(p.y) * MAP + Math.floor(p.x);
      this.wall.add(tile);
      const patch = this.patches[Math.floor(p.y / PATCH) * across + Math.floor(p.x / PATCH)];
      if (patch) patch.sig = (patch.sig + 11) | 0;
    }
  }

  private plant(game: Game, field: Field, px0: number, py0: number): Plant[] {
    const out: Plant[] = [];
    const at = (x: number, y: number, name: string, k: number, h: number, shade: string | null, extra = false) =>
      out.push({ X: wx(x, y), Y: wy(x, y), name, k, mirror: h < 0.5, shade, extra });
    const tree = (x: number, y: number, kind: 'pine' | 'spruce' | 'maple', pick: number, tone: number, k: number, h: number, extra = false) => {
      const name = treeName(kind, pick);
      at(x, y, name + '~' + Math.floor(tone * 4), k, h, name + '_sh', extra);
    };
    /** ground that was cleared: a fresh cut shows its stump, old clearings only a scattering of things, all unlike */
    const regrown = (x: number, y: number, tile: number) => {
      const h = hash(tile, 71), px = x + 0.2 + hash(tile, 72) * 0.6, py = y + 0.2 + hash(tile, 73) * 0.6, k = hash(tile, 74), flip = hash(tile, 75);
      if (this.felled.has(tile) || h < 0.07) at(px, py, 'stumps', 0.5 + k * 0.35, flip, null);
      else if (h < 0.19) at(px, py, (k < 0.5 ? 'pine' : 'maple') + '~' + Math.floor(flip * 4), 0.18 + k * 0.16, flip, null, true);
      else if (h < 0.34) at(px, py, 'bush~' + Math.floor(flip * 2), 0.26 + k * 0.34, flip, null, true);
    };
    const bare = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP && y < MAP && game.terrain[y * MAP + x] === 'forest' && !this.res.has(y * MAP + x) && !this.grew.has(y * MAP + x);
    for (let y = py0; y < Math.min(MAP, py0 + PATCH); y++) for (let x = px0; x < Math.min(MAP, px0 + PATCH); x++) {
      const tile = y * MAP + x, r = this.res.get(tile), id = tile + 1;
      // a peak stands bare above the wood round it
      if (underPeak(x + 0.5, y + 0.5)) continue;
      if (r) {
        const h = hash(id, 3);
        if (r.kind === 'berries') { if (r.left > 0) at(mid(r.x), mid(r.y), 'bush', 0.82 + 0.4 * (r.left / r.full), h, null); continue; }
        const tx = mid(r.x) + (hash(id, 4) - 0.5) * 0.66, ty = mid(r.y) + (hash(id, 5) - 0.5) * 0.66;
        if (r.left <= 0 || r.kind === 'fish' || r.kind === 'deer') { regrown(x, y, tile); continue; }
        tree(tx, ty, r.kind, hash(id, 6), hash(id, 18), 0.72 + hash(id, 7) * 0.5, h);
        // a smaller neighbour makes the wood dense without adding anything to chop
        const sx = tx + 0.3 + hash(id, 19) * 0.36, sy = ty - 0.2 - hash(id, 20) * 0.36;
        if (hash(id, 8) < 0.62 && field.at(sx, sy) === 'forest') tree(sx, sy, r.kind, hash(id, 9), hash(id, 21), 0.42 + hash(id, 10) * 0.34, hash(id, 11), true);
        continue;
      }
      if (this.wall.has(tile) || this.open.has(tile)) continue;
      if (this.grew.has(tile)) { regrown(x, y, tile); continue; }
      if (game.terrain[tile] !== 'forest') continue;
      // a forest tile without a tree is a natural gap, unless many lie together: then it was cleared
      let around = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && bare(x + dx, y + dy)) around++;
      const h = hash(x, y, 12), px = x + hash(x, y, 13), py = y + hash(x, y, 14);
      if (around >= 3) { regrown(x, y, tile); continue; }
      tree(px, py, h < 0.06 ? 'maple' : 'pine', hash(x, y, 15), hash(x, y, 22), 0.56 + hash(x, y, 16) * 0.56, hash(x, y, 17), h > 0.5);
    }
    return out;
  }

  /** the plants of every square that reaches into the view */
  private gather(game: Game, field: Field, v: { x0: number; y0: number; x1: number; y1: number }): Plant[] {
    const out: Plant[] = [];
    for (let j = 0; j < this.across; j++) for (let i = 0; i < this.across; i++) {
      const x = i * PATCH, y = j * PATCH;
      if (wx(x + PATCH, y) < v.x0 - 180 || wx(x, y + PATCH) > v.x1 + 180 || wy(x + PATCH, y + PATCH) < v.y0 - 40 || wy(x, y) > v.y1 + 330) continue;
      const patch = this.patches[j * this.across + i]!;
      if (patch.sig !== patch.built) { patch.plants = this.plant(game, field, x, y); patch.built = patch.sig; }
      for (const p of patch.plants) if (p.X > v.x0 - 130 && p.X < v.x1 + 130 && p.Y > v.y0 - 20 && p.Y < v.y1 + 290) out.push(p);
    }
    return out;
  }

  fell(x: number, y: number, kind: Res['kind'], time: number): void {
    if (kind === 'fish' || kind === 'berries' || kind === 'deer') return;
    this.felled.set(Math.floor(y) * MAP + Math.floor(x), time);
    this.falls.push({ X: wx(mid(x), mid(y)), Y: wy(mid(x), mid(y)), name: treeName(kind, hash(Math.floor(x * 7), Math.floor(y * 7))), born: time, dir: hash(Math.floor(x), Math.floor(y)) < 0.5 ? -1 : 1 });
  }

  draw(f: Frame, field: Field, terrainChanged: boolean): void {
    this.scan(f.game, terrainChanged);
    for (const [tile, when] of this.felled) if (f.time - when > STUMP) {
      this.felled.delete(tile);
      const patch = this.patches[Math.floor(Math.floor(tile / MAP) / PATCH) * this.across + Math.floor((tile % MAP) / PATCH)];
      if (patch) patch.built = NaN;
    }
    // zoomed far out, or on a slow device, the undergrowth is not worth its cost
    const thin = f.lite || f.cam.scale < 0.3;
    const g = f.g;
    let visible = this.gather(f.game, field, f.cam.view());
    if (thin) visible = visible.filter((p) => !p.extra);
    if (!f.lite) {
      g.globalAlpha = 0.34;
      for (const p of visible) if (p.shade) put(g, f.art.get(p.shade), p.X, p.Y, p.k);
      g.globalAlpha = 1;
    }
    this.fish(f);
    herds(f, this.deer);
    // what must stay in sight: buildings by their middle, and the gates
    const view = f.cam.view();
    const walls = f.game.buildings.filter((b) => b.type !== 'field' && b.type !== 'stockade')
      .map((b) => ({ x: wx(b.x + b.size / 2, b.y + b.size / 2), y: wy(b.x + b.size / 2, b.y + b.size / 2), half: b.size * 30 }))
      .filter((w) => w.x > view.x0 - 200 && w.x < view.x1 + 200 && w.y > view.y0 - 200 && w.y < view.y1 + 200);
    for (const p of f.game.ring?.pieces ?? []) if (p.kind === 'gate') walls.push({ x: wx(p.x, p.y), y: wy(p.x, p.y), half: 40 });
    const hidden = (p: Plant, tall: number, wide: number) =>
      f.folk.some((q) => q.y < p.Y - 4 && q.y > p.Y - tall * 0.8 && Math.abs(q.x - p.X) < wide) ||
      walls.some((w) => w.y < p.Y - 4 && w.y > p.Y - tall * 0.85 && Math.abs(w.x - p.X) < wide + w.half);
    for (const p of visible) {
      const s = f.art.get(p.name);
      f.items.push({ y: p.Y, draw: () => {
        const tall = (s.h / s.d) * p.k;
        if (tall > 90 && hidden(p, tall, (s.w / s.d) * p.k * 0.42)) g.globalAlpha = 0.36;
        put(g, s, p.X, p.Y, p.k, p.mirror);
        g.globalAlpha = 1;
      } });
    }
    this.falls = this.falls.filter((t) => f.time - t.born < 2.2);
    for (const t of this.falls) {
      const age = f.time - t.born, a = Math.min(1, age / 1.1);
      f.items.push({ y: t.Y + 1, draw: () => {
        g.save(); g.translate(t.X, t.Y); g.rotate(t.dir * a * a * 1.45);
        g.globalAlpha = 1 - smooth(1.4, 2.2, age);
        put(g, f.art.get(t.name), 0, 0);
        g.restore();
      } });
      if (age > 1.05 && age - f.dt <= 1.05) f.fx.burst('dust', t.X + t.dir * 120, t.Y - 8, 14, 90, 34, 1.3);
    }
  }

  private fish(f: Frame): void {
    const g = f.g;
    for (const r of this.fish_) {
      if (r.left <= 0) continue;
      const X = wx(mid(r.x), mid(r.y)), Y = wy(mid(r.x), mid(r.y));
      if (!f.seen(X - 90, Y - 60, X + 90, Y + 50)) continue;
      g.fillStyle = 'rgba(14,34,40,0.55)';
      for (let i = 0; i < 6; i++) {
        const a = f.time * (f.still ? 0 : 0.7) + i * 1.05, x = X + Math.cos(a) * (20 + i * 4), y = Y + Math.sin(a) * (9 + i * 2);
        g.beginPath(); g.ellipse(x, y, 9, 3.2, Math.atan2(Math.cos(a) * 0.5, -Math.sin(a)), 0, 7); g.fill();
      }
      for (let i = 0; i < 3; i++) {
        const t = (f.time * 0.6 + i / 3 + hash(r.id, i)) % 1;
        g.strokeStyle = `rgba(220,240,240,${0.55 * (1 - t)})`; g.lineWidth = 1.8;
        g.beginPath(); g.ellipse(X + (hash(r.id, i, 2) - 0.5) * 50, Y + (hash(r.id, i, 3) - 0.5) * 24, 4 + t * 22, 2 + t * 10, 0, 0, 7); g.stroke();
      }
      const jump = (f.time * 0.45 + hash(r.id, 9)) % 1;
      if (jump < 0.22) {
        const t = jump / 0.22, x = X - 18 + t * 36, y = Y - Math.sin(t * Math.PI) * 24;
        g.fillStyle = '#c8d6d8'; g.beginPath(); g.ellipse(x, y, 9, 3, (t - 0.5) * 1.6, 0, 7); g.fill();
      }
    }
  }
}
