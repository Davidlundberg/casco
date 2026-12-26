/** The painted sheets in public/iso, cut into single pictures. tools/iso.mjs packs them and writes atlas.json. */
import meta from './atlas.json';

export interface Sprite {
  img: CanvasImageSource;
  /** source rect in img */
  x: number; y: number; w: number; h: number;
  /** anchor in source pixels, and source pixels per art pixel */
  ax: number; ay: number; d: number;
}
export interface Art { get(name: string): Sprite }

type Entry = [string, number, number, number, number, number, number, number];
const sprites = meta.sprites as unknown as Record<string, Entry>;

/** The first sheets are awaited; the rest arrive behind them. A sprite not yet in is a blank one pixel wide. */
export async function loadArt(): Promise<Art> {
  const cache = new Map<string, Sprite>();
  const one = document.createElement('canvas');
  one.width = one.height = 1;
  const blank: Sprite = { img: one, x: 0, y: 0, w: 1, h: 1, ax: 0, ay: 0, d: 1 };
  // one picture per sprite: WebKit draws a scaled piece of a large sheet several times slower
  const page = async (n: string) => {
    const img = new Image();
    img.src = `${import.meta.env.BASE_URL}iso/${n}.webp`;
    await img.decode();
    await Promise.all(Object.entries(sprites).filter(([, e]) => e[0] === n).map(async ([name, [, x, y, w, h, ax, ay, d]]) => {
      cache.set(name, { img: await createImageBitmap(img, x, y, w, h), x: 0, y: 0, w, h, ax, ay, d });
    }));
    img.src = '';
  };
  await Promise.all(meta.pages.map(page));
  void (async () => {
    // a sheet that fails leaves its things undrawn rather than stopping the game
    for (const n of meta.later) { try { await page(n); } catch (e) { console.warn('art page not loaded', n, e); } }
  })();
  return {
    get(name) {
      const s = cache.get(name);
      if (s) return s;
      if (!sprites[name]) throw new Error('no sprite ' + name);
      return blank;
    },
  };
}

/** Draw with the anchor at (x, y) in art pixels. */
export function put(g: CanvasRenderingContext2D, s: Sprite, x: number, y: number, k = 1, mirror = false): void {
  const q = k / s.d;
  if (!mirror) { g.drawImage(s.img, s.x, s.y, s.w, s.h, x - s.ax * q, y - s.ay * q, s.w * q, s.h * q); return; }
  g.save(); g.translate(x, y); g.scale(-1, 1);
  g.drawImage(s.img, s.x, s.y, s.w, s.h, -s.ax * q, -s.ay * q, s.w * q, s.h * q);
  g.restore();
}
