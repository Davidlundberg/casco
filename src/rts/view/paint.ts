import type { Art, Tex } from './atlas';
import { layLog, put } from './atlas';
import type { Field } from './field';
import { HH, HW, MAP, canvas, context, hash, inMap, noise, smooth, untile, wx, wy } from './math';

/** A trodden line or patch, in tiles. */
export interface Tread { x1: number; y1: number; x2: number; y2: number; r: number; s: number; /** cobbled */ c?: number }

export const CHUNK = 512;
const STEP = 4, N = CHUNK / STEP, M = N + 2;

/** Paints one square of the ground: soft-edged textures, shore, foam, scatter and the forest beyond the map. */
export class Painter {
  private mask = canvas(M, M);
  private mg = context(this.mask);
  private data = this.mg.createImageData(M, M);
  private scratch: HTMLCanvasElement;
  private sg: CanvasRenderingContext2D;
  private patterns = new Map<string, CanvasPattern>();
  private layers = Array.from({ length: 6 }, () => new Uint8ClampedArray(M * M));
  private cobbles: CanvasPattern;
  private over = new Uint8ClampedArray(M * M * 4);
  private water = new Uint8ClampedArray(M * M * 4);
  private ice = new Uint8ClampedArray(M * M * 4);
  /** snow on the land and ice on the inland waters */
  winter = false;

  constructor(private art: Art, private field: Field, readonly res: number) {
    this.scratch = canvas(CHUNK * res, CHUNK * res);
    this.sg = context(this.scratch);
    this.cobbles = this.sg.createPattern(stonePaving(), 'repeat')!;
    this.cobbles.setTransform(new DOMMatrix([0.62, 0, 0, 0.36, 0, 0]));
  }

  private pattern(t: Tex, kx: number, ky: number, ox = 0, oy = 0): CanvasPattern {
    const key = t + kx + ':' + ox;
    let p = this.patterns.get(key);
    if (!p) {
      p = this.sg.createPattern(this.art.tex[t], 'repeat')!;
      p.setTransform(new DOMMatrix([kx, 0, 0, ky, ox, oy]));
      this.patterns.set(key, p);
    }
    return p;
  }

  private sample(cx: number, cy: number, treads: Tread[]): void {
    const f = this.field, x0 = cx * CHUNK, y0 = cy * CHUNK;
    const [dirtL, forestL, shingleL, cutL, patchL] = this.layers as [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray];
    const over = this.over, water = this.water, cobL = this.layers[5]!;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const X = x0 + (i - 0.5) * STEP, Y = y0 + (j - 0.5) * STEP, n = j * M + i;
      const tx = (X / HW + Y / HH) / 2, ty = (Y / HH - X / HW) / 2;
      const n1 = noise(X / 62, Y / 40, 1), n2 = noise(X / 62, Y / 40, 2), fine = noise(X / 17, Y / 12, 3);
      const u = tx + n1 * 0.36 + fine * 0.12, v = ty + n2 * 0.36 - fine * 0.12;
      const wet = f.sample(f.wet, u, v), shore = f.sample(f.shore, u, v), forest = f.sample(f.forest, u, v), dirt = f.sample(f.dirt, u, v);
      let trod = smooth(0.25, 0.85, dirt + fine * 0.3 + n1 * 0.12), worn = 0, cobble = 0;
      for (const t of treads) {
        const dx = t.x2 - t.x1, dy = t.y2 - t.y1, len = dx * dx + dy * dy;
        let k = len ? ((u - t.x1) * dx + (v - t.y1) * dy) / len : 0;
        k = k < 0 ? 0 : k > 1 ? 1 : k;
        const d = Math.hypot(u - t.x1 - dx * k, v - t.y1 - dy * k) + fine * 0.22;
        if (d < t.r && t.c) cobble = Math.max(cobble, smooth(t.r, t.r * 0.72, d + n2 * 0.3));
        else if (d < t.r) {
          const w = smooth(t.r, t.r * 0.3, d) * t.s;
          trod = Math.max(trod, w);
          if (t.r <= 0.7) worn = Math.max(worn, w);
        }
      }
      const bare = noise(X / 140, Y / 86, 5);
      if (bare > 0.35) trod = Math.max(trod, smooth(0.35, 0.8, bare + fine * 0.25) * 0.55);
      cobL[n] = cobble * (1 - smooth(0.1, 0.35, wet)) * 255;
      dirtL[n] = Math.max(trod, cobble) * 255;
      forestL[n] = smooth(0.25, 0.75, forest + fine * 0.25) * 255;
      shingleL[n] = smooth(0.28, 0.62, shore + wet + fine * 0.3 + n1 * 0.12) * 255;
      patchL[n] = smooth(-0.1, 0.55, noise(X / 210, Y / 130, 4) + fine * 0.2) * 255;
      const edge = wet + fine * 0.1 + noise(X / 30, Y / 20, 6) * 0.08;
      cutL[n] = smooth(0.46, 0.56, edge) * 255;

      // light and shade over the land, so the texture never reads as a repeat
      let r = 0, g = 0, b = 0, a = 0;
      const lay = (R: number, G: number, B: number, A: number) => {
        if (A <= 0) return;
        const na = A + a * (1 - A);
        r = (R * A + r * a * (1 - A)) / na; g = (G * A + g * a * (1 - A)) / na; b = (B * A + b * a * (1 - A)) / na; a = na;
      };
      const t = noise(X / 330, Y / 200, 7) + 0.5 * noise(X / 120, Y / 76, 8);
      if (t > 0) lay(255, 214, 112, t * 0.22); else lay(16, 44, 16, -t * 0.2);
      lay(255, 224, 140, 0.09);
      lay(214, 176, 112, worn * (0.4 + fine * 0.14));
      lay(5, 14, 6, forest * 0.34);
      // mud along every bank
      lay(92, 66, 38, smooth(0.14, 0.4, edge) * smooth(0.55, 0.42, edge) * 0.55);
      lay(22, 22, 18, smooth(0.2, 0.46, edge) * 0.4);
      const marsh = f.sample(f.marsh, u, v);
      if (marsh > 0.05) { lay(40, 62, 38, marsh * (0.56 + fine * 0.24)); lay(138, 130, 62, marsh * smooth(0, 0.5, noise(X / 48, Y / 26, 18)) * 0.4); }
      over[n * 4] = r; over[n * 4 + 1] = g; over[n * 4 + 2] = b; over[n * 4 + 3] = a * 255;

      r = g = b = a = 0;
      // standing pools in the marsh
      if (marsh > 0.5 && edge <= 0.4) {
        const pool = smooth(0.08, 0.26, noise(X / 62, Y / 30, 14) + fine * 0.16) * smooth(0.5, 0.8, marsh);
        if (pool > 0) { lay(44, 72, 70, pool * 0.85); lay(200, 220, 196, pool * smooth(0.3, 0.6, noise(X / 24, Y / 7, 15)) * 0.35); }
      }
      if (edge > 0.4) {
        const depth = f.sample(f.depth, u, v);
        const wetA = smooth(0.46, 0.56, edge);
        lay(50, 112, 104, smooth(3.4, 0.7, depth + fine * 0.6) * 0.62 * wetA);
        lay(4, 14, 30, smooth(2.8, 6, depth + n1) * 0.34);
        const swell = noise(X / 260, Y / 130, 11);
        if (depth > 2) lay(swell > 0 ? 66 : 2, swell > 0 ? 112 : 10, swell > 0 ? 128 : 26, Math.abs(swell) * 0.26 * smooth(2, 4, depth));
        const chop = 0.6 + 0.4 * noise(X / 9, Y / 6, 9);
        lay(236, 240, 228, smooth(0.46, 0.52, edge) * smooth(0.68, 0.54, edge) * chop);
        lay(220, 232, 226, smooth(0.04, 0, Math.abs(edge - 0.8 - n2 * 0.06)) * smooth(0, 0.5, noise(X / 26, Y / 16, 10)) * 0.5);
        const ford = f.sample(f.ford, u, v);
        if (ford > 0.1) { lay(168, 148, 100, ford * wetA * 0.62); lay(236, 240, 224, ford * wetA * smooth(0.1, 0.5, noise(X / 30, Y / 8, 16)) * 0.4); }
      }
      water[n * 4] = r; water[n * 4 + 1] = g; water[n * 4 + 2] = b; water[n * 4 + 3] = a * 255;

      if (this.winter) {
        // rivers and the western lake freeze; the harbour stays open
        r = g = b = a = 0;
        if (edge > 0.4 && (u < 62 || f.at(u, v) !== 'water')) {
          const wetA = smooth(0.46, 0.56, edge);
          lay(178, 201, 218, 0.96 * wetA);
          lay(232, 240, 246, smooth(-0.3, 0.7, noise(X / 74, Y / 30, 21) + fine * 0.3) * 0.8 * wetA);
          lay(96, 128, 156, smooth(0.035, 0, Math.abs(noise(X / 56, Y / 24, 22) + fine * 0.05)) * 0.6 * wetA);
          lay(244, 248, 250, smooth(0.66, 0.5, edge) * 0.85 * wetA);
        }
        this.ice[n * 4] = r; this.ice[n * 4 + 1] = g; this.ice[n * 4 + 2] = b; this.ice[n * 4 + 3] = a * 255;
      }
    }
  }

  /** a new mask for every use: WebKit draws a reused one with whatever was put into it last */
  private fresh(): void {
    // handed back at once: iOS counts canvas memory until the collector gets round to it
    this.mask.width = 0;
    this.mask = canvas(M, M);
    this.mg = context(this.mask);
  }

  private alphaMask(a: Uint8ClampedArray): boolean {
    const d = this.data.data;
    let any = 0;
    for (let n = 0; n < M * M; n++) { d[n * 4 + 3] = a[n]!; any |= a[n]!; }
    if (any < 3) return false;
    this.fresh();
    this.mg.putImageData(this.data, 0, 0);
    return true;
  }

  paint(c: HTMLCanvasElement, cx: number, cy: number, treads: Tread[]): void {
    const g = context(c), res = this.res, x0 = cx * CHUNK, y0 = cy * CHUNK;
    const near = treads.filter((t) => {
      const xs = [wx(t.x1, t.y1), wx(t.x2, t.y2)], ys = [wy(t.x1, t.y1), wy(t.x2, t.y2)], m = (t.r + 1) * 2 * HW;
      return Math.max(...xs) + m > x0 && Math.min(...xs) - m < x0 + CHUNK && Math.max(...ys) + m > y0 && Math.min(...ys) - m < y0 + CHUNK;
    });
    this.sample(cx, cy, near);
    const [dirtL, forestL, shingleL, cutL, patchL] = this.layers as [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray];
    g.setTransform(res, 0, 0, res, -x0 * res, -y0 * res);
    g.imageSmoothingQuality = 'low';
    const blit = (src: CanvasImageSource) => g.drawImage(src, x0 - STEP, y0 - STEP, M * STEP, M * STEP);
    const fill = (p: CanvasPattern, a: Uint8ClampedArray, strength = 1) => {
      if (!this.alphaMask(a)) return;
      const s = this.sg;
      s.setTransform(res, 0, 0, res, -x0 * res, -y0 * res);
      s.globalCompositeOperation = 'copy';
      s.drawImage(this.mask, x0 - STEP, y0 - STEP, M * STEP, M * STEP);
      s.globalCompositeOperation = 'source-in';
      s.fillStyle = p; s.fillRect(x0, y0, CHUNK, CHUNK);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = strength; g.drawImage(this.scratch, 0, 0); g.restore();
    };
    g.fillStyle = this.pattern('grass', 0.56, 0.44);
    g.fillRect(x0, y0, CHUNK, CHUNK);
    fill(this.pattern('grass', 0.83, 0.64, 317, 151), patchL, 0.75);
    fill(this.pattern('dirt', 0.52, 0.4), dirtL);
    fill(this.pattern('forest', 0.6, 0.46), forestL);
    fill(this.pattern('shingle', 0.34, 0.27), shingleL);
    fill(this.cobbles, this.layers[5]!, 0.94);
    const image = (src: Uint8ClampedArray) => { this.fresh(); this.data.data.set(src); this.mg.putImageData(this.data, 0, 0); this.data.data.fill(0); };
    image(this.over); blit(this.mask);
    // open water is a hole: the moving sea is drawn underneath
    if (this.alphaMask(cutL)) { g.globalCompositeOperation = 'destination-out'; blit(this.mask); g.globalCompositeOperation = 'source-over'; }
    if (this.winter) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(224,232,243,0.8)'; g.fillRect(x0, y0, CHUNK, CHUNK);
      g.globalCompositeOperation = 'source-over';
      // the trodden ways and the floor of the wood show through
      fill(this.pattern('dirt', 0.52, 0.4), dirtL, 0.34);
      fill(this.pattern('forest', 0.6, 0.46), forestL, 0.28);
    }
    image(this.water); blit(this.mask);
    if (this.winter) { image(this.ice); blit(this.mask); }
    this.scatter(g, x0, y0, near);
    hills(g, this.art, x0, y0, CHUNK);
  }

  /** Tiles whose things can reach into this square, far ones first. */
  private tiles(x0: number, y0: number, each: (x: number, y: number) => void): void {
    const pts = [untile(x0 - 100, y0 - 30), untile(x0 + CHUNK + 100, y0 - 30), untile(x0 - 100, y0 + CHUNK + 300), untile(x0 + CHUNK + 100, y0 + CHUNK + 300)];
    const ax = Math.floor(Math.min(...pts.map((p) => p.x))), bx = Math.ceil(Math.max(...pts.map((p) => p.x)));
    const ay = Math.floor(Math.min(...pts.map((p) => p.y))), by = Math.ceil(Math.max(...pts.map((p) => p.y)));
    for (let s = ax + ay; s <= bx + by; s++) for (let x = Math.max(ax, s - by); x <= Math.min(bx, s - ay); x++) {
      const y = s - x, X = wx(x + 0.5, y + 0.5), Y = wy(x + 0.5, y + 0.5);
      if (X > x0 - 120 && X < x0 + CHUNK + 120 && Y > y0 - 40 && Y < y0 + CHUNK + 290) each(x, y);
    }
  }

  private scatter(g: CanvasRenderingContext2D, x0: number, y0: number, near: Tread[]): void {
    const f = this.field, art = this.art;
    g.lineCap = 'round';
    const bridges: [number, number][] = [];
    const paved = (x: number, y: number) => near.some((t) => !!t.c && Math.hypot(t.x2 - x, t.y2 - y) < t.r * 0.9);
    this.tiles(x0, y0, (x, y) => {
      const kind = f.at(x + 0.5, y + 0.5);
      if (kind === 'bridge') { bridges.push([x, y]); return; }
      if (paved(x + 0.5, y + 0.5)) return;
      if (kind === 'ford') { for (let k = 0; k < 4; k++) if (hash(x, y, k + 30) < 0.6) pebble(g, wx(x + hash(x, y, k + 31), y + hash(x, y, k + 32)), wy(x + hash(x, y, k + 31), y + hash(x, y, k + 32)), 3 + hash(x, y, k + 33) * 4, x + k); return; }
      if (kind === 'marsh') {
        for (let k = 0; k < 5; k++) {
          const X = wx(x + hash(x, y, k + 20), y + hash(x, y, k + 21)), Y = wy(x + hash(x, y, k + 20), y + hash(x, y, k + 21));
          tuft(g, X, Y, 9 + hash(x, y, k + 22) * 12, x * 29 + y + k, ['#4a5a24', '#7a7c34', '#a39448', '#35461c']);
          if (hash(x, y, k + 23) < 0.25) { g.fillStyle = '#5c3a1c'; g.fillRect(X + 2, Y - 17, 3, 7); }
        }
        return;
      }
      for (let k = 0; k < 4; k++) {
        const px = x + hash(x, y, k * 7 + 1), py = y + hash(x, y, k * 7 + 2), X = wx(px, py), Y = wy(px, py), h = hash(x, y, k * 7 + 3);
        if (f.sample(f.wet, px, py) > 0.25) continue;
        if (kind === 'shore') { if (h < 0.5) pebble(g, X, Y, 1.5 + h * 5, x + y + k); }
        else if (kind === 'forest') { if (h < 0.4) tuft(g, X, Y, 6 + h * 14, x * 31 + y + k, ['#33491d', '#415a22', '#54672a', '#22340f']); }
        else if (h < (kind === 'dirt' ? 0.2 : 0.66)) tuft(g, X, Y, 4 + hash(x, y, k + 90) * 6, x * 31 + y + k, this.winter ? STRAW : ['#566826', '#71802f', '#94953d', '#3f521d']);
        else if (h > 0.965 && !this.winter) flowers(g, X, Y, x * 17 + y + k);
        else if (h > 0.91) pebble(g, X, Y, 2 + (h - 0.91) * 50, x + k);
      }
    });
    // rocks where land meets water
    this.tiles(x0, y0, (x, y) => {
      for (let k = 0; k < 5; k++) {
        const px = x + hash(x, y, k + 40), py = y + hash(x, y, k + 50), w = f.sample(f.wet, px, py);
        if (w < 0.24 || w > 0.62) continue;
        const h = hash(x, y, k + 60), stream = f.at(px - 1.2, py) !== 'water' && f.at(px + 1.2, py) !== 'water' && f.at(px, py + 1.2) !== 'water';
        if (h > (stream ? 0.45 : 0.8)) continue;
        const size = stream ? 0.22 + h * 0.4 : 0.36 + hash(x, y, k + 70) * 0.6;
        g.fillStyle = 'rgba(8,16,20,0.34)';
        g.beginPath(); g.ellipse(wx(px, py) + 7 * size, wy(px, py) + 4 * size, 40 * size, 15 * size, 0, 0, 7); g.fill();
        put(g, art.get(h < 0.25 && !stream ? 'granite' : 'boulders'), wx(px, py), wy(px, py), size, hash(x, y, k + 80) < 0.5);
      }
    });
    // low scrub in the meadow and by the paths, bleached timber thrown up on the shore
    this.tiles(x0, y0, (x, y) => {
      const kind = f.at(x + 0.5, y + 0.5), roll = hash(x, y, 95);
      const px = x + hash(x, y, 96), py = y + hash(x, y, 97), X = wx(px, py), Y = wy(px, py);
      if (paved(px, py) || f.sample(f.wet, px, py) > 0.2 || near.some((t) => t.r > 0.7 && Math.hypot(t.x2 - px, t.y2 - py) < t.r + 0.3)) return;
      if (kind === 'shore') {
        if (roll < 0.09) drift(g, art, X, Y, hash(x, y, 98) * Math.PI, 30 + hash(x, y, 99) * 36);
        return;
      }
      if (kind !== 'grass' || roll > 0.2) return;
      g.fillStyle = 'rgba(10,18,6,0.26)';
      g.beginPath(); g.ellipse(X + 9, Y + 2, 17, 6, 0.1, 0, 7); g.fill();
      if (roll < 0.075) put(g, art.get('bush~' + Math.floor(hash(x, y, 98) * 2)), X, Y, 0.26 + hash(x, y, 99) * 0.3, roll < 0.04);
      else if (roll < 0.1) put(g, art.get('boulders'), X, Y, 0.16 + hash(x, y, 99) * 0.16, roll < 0.09);
      else for (let i = 0; i < 4; i++) tuft(g, X + (hash(x, y, i + 100) - 0.5) * 26, Y + (hash(x, y, i + 104) - 0.5) * 9, 8 + hash(x, y, i + 108) * 9, x * 13 + y + i, this.winter ? STRAW : ['#3b5220', '#56702a', '#788a34', '#2c3e16']);
    });
    if (bridges.length) spans(g, art, f, bridges);
    if (!this.winter) meadows(g, f, x0, y0, CHUNK, (x, y) => near.some((t) => Math.hypot(t.x2 - x, t.y2 - y) < t.r + 1.5));
    // the forest past the edge of the map never changes, so it is part of the ground
    const trees: { x: number; y: number; k: number }[] = [];
    this.tiles(x0, y0, (x, y) => {
      const beyond = x < -0 || y < 0 || x >= MAP || y >= MAP;
      if (!beyond || inMap(x, y) || f.at(x + 0.5, y + 0.5) !== 'forest') return;
      trees.push({ x: x + hash(x, y, 5), y: y + hash(x, y, 6), k: hash(x, y, 7) });
    });
    trees.sort((a, b) => a.x + a.y - b.x - b.y);
    for (const t of trees) {
      const kind = treeName('pine', t.k), name = kind + '~' + Math.floor(hash(t.k * 1e6, 4) * 4), k = 0.66 + hash(t.k * 1e6, 3) * 0.55;
      g.globalAlpha = 0.34; put(g, art.get(kind + '_sh'), wx(t.x, t.y), wy(t.x, t.y), k); g.globalAlpha = 1;
      put(g, art.get(name), wx(t.x, t.y), wy(t.x, t.y), k, t.k * 97 % 1 < 0.5);
    }
  }
}

const STRAW = ['#8a7a52', '#a8946a', '#6d5f40', '#c2b186'];

export function treeName(kind: 'pine' | 'spruce' | 'maple', h: number): 'pine' | 'spruce' | 'narrow' | 'maple' {
  if (kind === 'maple') return 'maple';
  if (kind === 'spruce') return h < 0.75 ? 'spruce' : 'narrow';
  return h < 0.4 ? 'pine' : h < 0.68 ? 'narrow' : 'spruce';
}

function tuft(g: CanvasRenderingContext2D, x: number, y: number, size: number, seed: number, tones: string[]): void {
  g.fillStyle = 'rgba(18,28,8,0.22)';
  g.beginPath(); g.ellipse(x + size * 0.3, y + 1, size * 0.8, size * 0.3, 0, 0, 7); g.fill();
  g.lineWidth = 1.5;
  for (let i = 0; i < 7; i++) {
    const a = (hash(seed, i, 1) - 0.5) * 2.2, len = size * (0.5 + hash(seed, i, 2) * 0.7), bx = x + (i - 3) * size * 0.13;
    g.strokeStyle = tones[i % tones.length]!;
    g.beginPath(); g.moveTo(bx, y); g.quadraticCurveTo(bx + a * len * 0.3, y - len * 0.7, bx + a * len * 0.75, y - len * 0.8); g.stroke();
  }
}
function pebble(g: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number): void {
  g.fillStyle = 'rgba(20,18,12,0.35)';
  g.beginPath(); g.ellipse(x + r * 0.4, y + r * 0.3, r * 1.1, r * 0.6, 0, 0, 7); g.fill();
  g.fillStyle = ['#8d8a7c', '#a39d8b', '#77746a', '#b0a48c'][Math.abs(seed) % 4]!;
  g.beginPath(); g.ellipse(x, y, r, r * 0.62, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,240,205,0.35)';
  g.beginPath(); g.ellipse(x - r * 0.25, y - r * 0.22, r * 0.5, r * 0.25, 0, 0, 7); g.fill();
}
function flowers(g: CanvasRenderingContext2D, x: number, y: number, seed: number): void {
  const tone = ['#e9e4cf', '#e6c552', '#b9a6d4'][Math.abs(seed) % 3]!;
  tuft(g, x, y, 6, seed, ['#566826', '#71802f']);
  g.fillStyle = tone;
  for (let i = 0; i < 6; i++) g.fillRect(x + (hash(seed, i) - 0.5) * 16, y - hash(seed, i, 4) * 8, 2.2, 2.2);
}
/** rounded stones bedded in earth, one repeating square */
function stonePaving(): HTMLCanvasElement {
  const S = 256, c = canvas(S, S), g = context(c);
  g.fillStyle = '#5d503c'; g.fillRect(0, 0, S, S);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 13; i++) {
    const x = i * (S / 13) + (j % 2) * 9 + (hash(i, j, 91) - 0.5) * 6, y = j * (S / 16) + (hash(i, j, 92) - 0.5) * 5;
    const rx = 8 + hash(i, j, 93) * 3, ry = 6 + hash(i, j, 94) * 2.5;
    const tone = ['#8f8570', '#a09278', '#7d735f', '#968468', '#877f6e'][Math.floor(hash(i, j, 95) * 5)]!;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      g.fillStyle = 'rgba(26,18,8,0.5)'; g.beginPath(); g.ellipse(x + dx + 1.5, y + dy + 2, rx, ry, 0, 0, 7); g.fill();
      g.fillStyle = tone; g.beginPath(); g.ellipse(x + dx, y + dy, rx, ry, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,236,196,0.22)'; g.beginPath(); g.ellipse(x + dx - rx * 0.2, y + dy - ry * 0.3, rx * 0.6, ry * 0.4, 0, 0, 7); g.fill();
    }
  }
  return c;
}

import { hills } from './hills';
import { spans } from './spans';
import { meadows } from './meadow';

function drift(g: CanvasRenderingContext2D, art: Art, x: number, y: number, turn: number, len: number): void {
  const dx = Math.cos(turn) * len / 2, dy = Math.sin(turn) * len * 0.28;
  layLog(g, art.get('logA~0'), x - dx, y - dy, x + dx, y + dy, 8);
}
