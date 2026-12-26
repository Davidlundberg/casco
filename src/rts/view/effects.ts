import type { Store } from '../types';
import { canvas, fix, context, hash } from './math';
import { storeIcon } from './stores';

type Puff = 'white' | 'grey' | 'dark' | 'dust' | 'flame' | 'spark' | 'water';
interface Bit { kind: Puff; x: number; y: number; vx: number; vy: number; wait: number; age: number; life: number; size: number; grow: number; alpha: number }
interface Word { x: number; y: number; store: Store; n: number; age: number }
interface Ball { x0: number; y0: number; x1: number; y1: number; age: number; life: number; arc: number; splash: boolean }

const TONES: Record<Puff, [number, number, number]> = {
  white: [236, 232, 220], grey: [160, 154, 142], dark: [44, 38, 34], dust: [190, 164, 118], flame: [255, 140, 30], spark: [255, 232, 150], water: [220, 236, 240],
};
/** enough for a bombardment; past this the oldest go */
const MOST = 900;

/** Smoke, flashes, dust, spray, cannon balls and the "+10" over a store. All in world art pixels. */
export class Effects {
  private bits: Bit[] = [];
  private words: Word[] = [];
  private balls: Ball[] = [];
  private sprites = new Map<Puff, HTMLCanvasElement | ImageBitmap>();
  private n = 0;
  still = false;

  private sprite(kind: Puff): HTMLCanvasElement | ImageBitmap {
    const made = this.sprites.get(kind);
    if (made) return made;
    const c = canvas(64, 64);
    const g = context(c), [r, gr, b] = TONES[kind];
    const blob = (x: number, y: number, rad: number, a: number) => {
      const fill = g.createRadialGradient(x, y, 0, x, y, rad);
      fill.addColorStop(0, `rgba(${r},${gr},${b},${a})`); fill.addColorStop(1, `rgba(${r},${gr},${b},0)`);
      g.fillStyle = fill; g.fillRect(0, 0, 64, 64);
    };
    if (kind === 'flame' || kind === 'spark') { blob(32, 32, 30, 0.95); blob(32, 36, 14, 1); }
    else {
      blob(32, 32, 30, 0.6);
      for (let i = 0; i < 7; i++) blob(18 + hash(i, 1) * 28, 18 + hash(i, 2) * 28, 9 + hash(i, 3) * 8, 0.55);
    }
    this.sprites.set(kind, c);
    fix(c, (b) => this.sprites.set(kind, b));
    return c;
  }

  add(kind: Puff, x: number, y: number, o: Partial<Bit> = {}): void {
    if (this.bits.length >= MOST) this.bits.shift();
    this.bits.push({ kind, x, y, vx: 0, vy: 0, wait: 0, age: 0, life: 1, size: 12, grow: 1, alpha: 1, ...o });
  }
  private r() { return hash(++this.n, 977); }

  muzzle(x: number, y: number, dx: number, dy: number, wait = 0, big = false): void {
    const k = big ? 2.6 : 1;
    this.add('spark', x, y, { wait, life: 0.2, size: 36 * k, grow: 1.5 });
    this.add('flame', x + dx * 12 * k, y + dy * 9 * k, { wait, life: 0.3, size: 26 * k, grow: 1.4 });
    // powder smoke hangs long after the flash: a volley leaves a bank of it that drifts down the line
    for (let i = 0; i < (big ? 11 : 3); i++) {
      this.add('white', x + dx * i * 9 * k, y + dy * i * 6 * k, {
        wait: wait + i * 0.03, life: 6 + this.r() * 5 + (big ? 3 : 0), size: (18 + this.r() * 12) * k, grow: 2.9,
        vx: dx * (34 - i * 3) * this.r() + 6, vy: dy * 18 * this.r() - 3, alpha: 0.62,
      });
    }
  }
  burst(kind: Puff, x: number, y: number, count: number, spread: number, size: number, life: number): void {
    for (let i = 0; i < count; i++) {
      const a = this.r() * Math.PI * 2, d = this.r();
      this.add(kind, x + Math.cos(a) * spread * d, y + Math.sin(a) * spread * 0.5 * d, {
        life: life * (0.6 + this.r() * 0.7), size: size * (0.6 + this.r() * 0.8), grow: 1.8, vx: Math.cos(a) * spread * 0.6, vy: Math.sin(a) * spread * 0.25 - 10, alpha: 0.8,
      });
    }
  }
  splash(x: number, y: number): void {
    for (let i = 0; i < 30; i++) this.add('water', x + (this.r() - 0.5) * 54, y - this.r() * 14, { life: 0.8 + this.r() * 0.7, size: 14 + this.r() * 18, grow: 1.4, vx: (this.r() - 0.5) * 90, vy: -90 - this.r() * 190 });
    // the ring of foam it leaves
    for (let i = 0; i < 9; i++) this.add('water', x + Math.cos(i * 0.7) * 30, y + Math.sin(i * 0.7) * 14, { wait: 0.4, life: 1.6, size: 22, grow: 2, vy: -150, vx: Math.cos(i * 0.7) * 40, alpha: 0.6 });
  }
  ball(x0: number, y0: number, x1: number, y1: number, splash: boolean): void {
    const d = Math.hypot(x1 - x0, y1 - y0);
    this.balls.push({ x0, y0, x1, y1, age: 0, life: 0.25 + d / 1500, arc: Math.min(120, d * 0.18), splash });
  }
  gain(x: number, y: number, store: Store, n: number): void { this.words.push({ x, y, store, n, age: 0 }); }

  step(dt: number): void {
    let k = 0;
    for (const b of this.bits) {
      if (b.wait > 0) { b.wait -= dt; this.bits[k++] = b; continue; }
      b.age += dt;
      if (b.age >= b.life) continue;
      b.x += b.vx * dt; b.y += b.vy * dt;
      const drag = Math.exp(-dt * 1.3);
      if (b.kind === 'water') b.vy += 300 * dt;
      else if (b.kind === 'dust') { b.vx *= drag; b.vy *= drag; }
      // smoke slows as it drifts but keeps climbing
      else { b.vx *= Math.exp(-dt * 0.22); b.vy *= Math.exp(-dt * 0.35); }
      this.bits[k++] = b;
    }
    this.bits.length = k;
    this.balls = this.balls.filter((b) => {
      b.age += dt;
      if (b.age < b.life) return true;
      if (b.splash) this.splash(b.x1, b.y1);
      else { this.burst('dust', b.x1, b.y1, 8, 40, 30, 1.2); this.burst('dark', b.x1, b.y1 - 10, 4, 20, 34, 1.8); this.add('spark', b.x1, b.y1 - 8, { life: 0.18, size: 60, grow: 1.5 }); }
      return false;
    });
    this.words = this.words.filter((w) => (w.age += dt) < 1.5);
  }

  draw(g: CanvasRenderingContext2D, view: { x0: number; y0: number; x1: number; y1: number }): void {
    for (const b of this.balls) {
      const t = b.age / b.life, x = b.x0 + (b.x1 - b.x0) * t, y = b.y0 + (b.y1 - b.y0) * t - Math.sin(t * Math.PI) * b.arc;
      g.fillStyle = '#15120f'; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill();
    }
    for (const b of this.bits) {
      if (b.wait > 0 || b.x < view.x0 - 80 || b.x > view.x1 + 80 || b.y < view.y0 - 80 || b.y > view.y1 + 80) continue;
      const t = b.age / b.life, s = b.size * (1 + (b.grow - 1) * t);
      g.globalAlpha = b.alpha * Math.min(1, t * 8 + 0.3) * (1 - t * t);
      if (b.kind === 'flame' || b.kind === 'spark') g.globalCompositeOperation = 'lighter';
      g.drawImage(this.sprite(b.kind), b.x - s / 2, b.y - s / 2, s, s);
      g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = 1;
  }

  /** drawn after the fog, at a steady size on screen */
  words_(g: CanvasRenderingContext2D, toCss: (x: number, y: number) => [number, number]): void {
    g.font = '700 15px "Libre Caslon Text", serif';
    g.textBaseline = 'middle';
    for (const w of this.words) {
      const [x, y0] = toCss(w.x, w.y), y = y0 - 30 - (this.still ? 0 : w.age * 22);
      g.globalAlpha = Math.min(1, (1.5 - w.age) * 2.5);
      g.lineWidth = 3.5; g.strokeStyle = 'rgba(24,14,6,0.85)'; g.fillStyle = '#ffeebd';
      const text = '+' + Math.round(w.n);
      g.strokeText(text, x - 6, y); g.fillText(text, x - 6, y);
      const icon = storeIcon(w.store);
      if (icon.complete) g.drawImage(icon, x - 3 + g.measureText(text).width, y - 11, 20, 20);
    }
    g.globalAlpha = 1;
  }
}
