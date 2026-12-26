import { canvas, context, fix, noise, smooth } from './math';

const W = 64, H = 112, FRAMES = 12;
let frames: (HTMLCanvasElement | ImageBitmap)[] | null = null;

/** Fire torn by rising noise: white-yellow heart, orange body, red ragged tips. Made once. */
function make(): HTMLCanvasElement[] {
  return Array.from({ length: FRAMES }, (_, n) => {
    const c = canvas(W, H), g = context(c), img = g.createImageData(W, H), d = img.data;
    const phase = n / FRAMES, rise = 60;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const h = 1 - y / H, u = (x - W / 2) / (W / 2);
      // two copies of the noise half a turn apart, cross-faded, so the loop has no jump
      const at = (p: number) => noise(x / 11, (y + p * rise) / 15, 21) * 0.7 + noise(x / 5, (y + p * rise * 1.4) / 7, 22) * 0.35;
      const q = (phase + 0.5) % 1, mix = Math.abs(1 - 2 * phase), flow = at(phase) * (1 - mix) + at(q) * mix;
      const width = 0.82 * Math.sqrt(Math.max(0, 1 - h)) * smooth(-0.02, 0.2, h);
      const body = width - Math.abs(u + flow * 0.7 * h) + flow * (0.25 + h * 0.6);
      const heat = body * (1.5 - h), i = (y * W + x) * 4;
      d[i] = 255; d[i + 1] = 40 + smooth(0.05, 0.75, heat) * 205; d[i + 2] = smooth(0.5, 0.95, heat) * 170;
      d[i + 3] = smooth(0.02, 0.3, body) * 255 * smooth(1, 0.7, h);
    }
    g.putImageData(img, 0, 0);
    return c;
  });
}

/** One clump of fire with its foot at (x, y). */
export function flame(g: CanvasRenderingContext2D, x: number, y: number, size: number, t: number): void {
  if (!frames) { const made = (frames = make() as (HTMLCanvasElement | ImageBitmap)[]); made.forEach((c, i) => fix(c as HTMLCanvasElement, (b) => { made[i] = b; })); }
  const list = frames;
  const tongue = (dx: number, dy: number, k: number, lag: number) => {
    const at = list[Math.floor((t * 1.6 + lag) % FRAMES)]!, w = size * 1.7 * k, h = size * 3 * k;
    g.drawImage(at, x + dx - w / 2, y + dy - h * 0.86, w, h);
  };
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.28;
  const glow = g.createRadialGradient(x, y - size * 0.5, 0, x, y - size * 0.5, size * 1.9);
  glow.addColorStop(0, 'rgba(255,140,30,0.8)'); glow.addColorStop(1, 'rgba(255,90,10,0)');
  g.fillStyle = glow; g.fillRect(x - size * 1.9, y - size * 2.4, size * 3.8, size * 3.8);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  tongue(-size * 0.55, size * 0.1, 0.72, 5);
  tongue(size * 0.5, size * 0.15, 0.62, 9);
  tongue(0, 0, 1, 0);
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5;
  tongue(0, size * 0.05, 0.55, 3);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
