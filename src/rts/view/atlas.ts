import meta from './atlas.json';
import { canvas, context } from './math';

export interface Sprite {
  img: CanvasImageSource;
  /** source rect in img */
  x: number; y: number; w: number; h: number;
  /** anchor in source pixels, and source pixels per art pixel */
  ax: number; ay: number; d: number;
}
export type Tex = 'grass' | 'dirt' | 'forest' | 'shingle' | 'water';
export interface Art {
  get(name: string): Sprite;
  tex: Record<Tex, HTMLImageElement>;
  aim: Record<string, string>;
  charge: Record<string, string>;
  /** ask for the pages of 1630 and 1690 */
  early(): void;
  /** snow lies: hand out whitened pictures of what stands on the land */
  winter: boolean;
  dispose(): void;
}

const TEX: Tex[] = ['grass', 'dirt', 'forest', 'shingle', 'water'];

type Entry = [string, number, number, number, number, number, number, number];
const sprites = meta.sprites as unknown as Record<string, Entry>;

/** The sprites needed at the start are awaited; far places arrive behind them, the early ages only if played. */
export async function loadArt(onProgress: (f: number) => void): Promise<Art> {
  const cache = new Map<string, Sprite>(), images = new Map<string, HTMLImageElement>();
  const blank: Sprite = { img: canvas(1, 1), x: 0, y: 0, w: 1, h: 1, ax: 0, ay: 0, d: 1 };
  let done = 0, gone = false, asked = false;
  const fetchPage = async (n: string) => {
    const img = new Image();
    img.src = `${import.meta.env.BASE_URL}iso/${n}.webp`;
    await img.decode();
    images.set(n, img);
  };
  // one picture per sprite: WebKit draws a scaled piece of a large sheet several times slower
  const cut = (pages: string[]) => Promise.all(Object.entries(sprites).filter(([, e]) => pages.includes(e[0])).map(async ([name, [page, x, y, w, h, ax, ay, d]]) => {
    const img = await createImageBitmap(images.get(page)!, x, y, w, h);
    if (gone) img.close(); else cache.set(name, { img, x: 0, y: 0, w, h, ax, ay, d });
  })).then(() => {
    // the pieces are cut: keeping the decoded sheet as well would hold every picture twice
    for (const page of pages) { const img = images.get(page); if (img) img.src = ''; images.delete(page); }
  });
  const behind = async (pages: string[]) => {
    for (const page of pages) {
      // a page that fails leaves its things undrawn rather than stopping the game
      try { await fetchPage(page); await cut([page]); } catch (e) { console.warn('art page not loaded', page, e); }
    }
  };
  const names = [...meta.pages, ...TEX];
  await Promise.all(names.map(async (n) => { await fetchPage(n); onProgress(++done / names.length); }));
  await cut(meta.pages);
  await Promise.all(Object.entries(TINTS).map(async ([name, tones]) => {
    await Promise.all(tones.map(async (tone, i) => cache.set(name + '~' + i, await tinted(cache.get(name)!, tone))));
  }));
  void behind(meta.later);
  const snowy = new Map<string, Sprite>();
  const art: Art = {
    winter: false,
    aim: meta.aim, charge: meta.charge,
    tex: Object.fromEntries(TEX.map((t) => [t, images.get(t)!])) as Record<Tex, HTMLImageElement>,
    get(name) {
      const s = cache.get(name);
      if (!art.winter && snowy.size) { for (const w of snowy.values()) (w.img as HTMLCanvasElement).width = 0; snowy.clear(); }
      if (s && art.winter && !NO_SNOW.test(name)) {
        let w = snowy.get(name);
        if (!w) snowy.set(name, (w = snowed(s, TREE.test(name))));
        return w;
      }
      if (s) return s;
      if (!sprites[name]) throw new Error('no sprite ' + name);
      return blank;
    },
    early() { if (!asked) { asked = true; void behind(meta.early); } },
    dispose() { gone = true; snowy.clear(); for (const s of cache.values()) if ('close' in s.img) (s.img as ImageBitmap).close(); },
  };
  return art;
}

/** people, beasts, boats and soft shadows stay as they are */
const NO_SNOW = /^(man|woman|militia|minuteman|canadian|wabanaki|regular|settler|french|massachusett|continental|rider)_|_sh$|^(door|frigate|sloop|sloopofwar|brig|fisher|longboat|whaleboat|canoe|cannon|mortar|wagon|sledge|buck|doe|leap|turkey|icegun)$/;
const TREE = /^(pine|spruce|narrow|maple|bush|hill|knoll|ridge|mountain|outcrop)/;

/** snow catches on every edge that faces the sky and on whatever was bright */
function snowed(s: Sprite, tree: boolean): Sprite {
  const c = canvas(s.w, s.h), g = context(c);
  g.drawImage(s.img, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
  const id = g.getImageData(0, 0, c.width, c.height), a = id.data, W = c.width, reach = Math.max(2, Math.round(7 * s.d)) * W * 4;
  const lo = tree ? 38 : 62, hi = tree ? 130 : 200, most = tree ? 0.72 : 0.62;
  // from the foot upwards, so that the pixel looked at above is still untouched
  for (let q = a.length - 4; q >= 0; q -= 4) {
    if (!a[q + 3]) continue;
    const lum = a[q]! * 0.3 + a[q + 1]! * 0.55 + a[q + 2]! * 0.15, top = q < reach || a[q - reach + 3]! < 110;
    const w = Math.min(0.92, Math.max(0, (lum - lo) / (hi - lo)) * most + (top ? 0.55 : 0.12));
    a[q] = a[q]! + (226 - a[q]!) * w; a[q + 1] = a[q + 1]! + (234 - a[q + 1]!) * w; a[q + 2] = a[q + 2]! + (246 - a[q + 2]!) * w;
  }
  g.putImageData(id, 0, 0);
  return { ...s, img: c, x: 0, y: 0 };
}

/** colours multiplied into a sprite at load: deep woodland greens for the trees, scrub without its berries, bleached drift logs */
const DEEP = ['#bcd8c2', '#9fc0b6', '#d2e2c0', '#8cae9e'];
const TINTS: Record<string, string[]> = {
  pine: DEEP, spruce: DEEP, narrow: DEEP, maple: ['#c2d8b6', '#dce6bc', '#a8c4a4', '#e8d8a8'],
  bush: ['#c8d29a', '#aebf8e'], logA: ['#c9c6bd'],
  // the shabby houses the town starts with: grey weathered boards and stained ones
  clapboard: ['#c6c1b2', '#d2c29e'], cabin: ['#d4cfbc'],
};

async function tinted(s: Sprite, tone: string): Promise<Sprite> {
  const c = canvas(s.w, s.h), g = context(c);
  g.drawImage(s.img, 0, 0);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = tone; g.fillRect(0, 0, s.w, s.h);
  // the multiply also coloured the empty surround: cut back to the shape
  g.globalCompositeOperation = 'destination-in'; g.drawImage(s.img, 0, 0);
  const img = await createImageBitmap(c);
  c.width = 0;
  return { ...s, img };
}

/** A stake's trunk turned to lie between two points: the middle of the sprite is all bark. */
export function layLog(g: CanvasRenderingContext2D, s: Sprite, x0: number, y0: number, x1: number, y1: number, thick: number): void {
  g.save();
  g.translate(x0, y0); g.rotate(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2);
  g.drawImage(s.img, s.x + s.w * 0.14, s.y + s.h * 0.3, s.w * 0.72, s.h * 0.56, -thick / 2, 0, thick, Math.hypot(x1 - x0, y1 - y0));
  g.restore();
}

/** Draw with the anchor at (x, y) in art pixels. */
export function put(g: CanvasRenderingContext2D, s: Sprite, x: number, y: number, k = 1, mirror = false): void {
  const q = k / s.d;
  if (!mirror) { g.drawImage(s.img, s.x, s.y, s.w, s.h, x - s.ax * q, y - s.ay * q, s.w * q, s.h * q); return; }
  g.save(); g.translate(x, y); g.scale(-1, 1);
  g.drawImage(s.img, s.x, s.y, s.w, s.h, -s.ax * q, -s.ay * q, s.w * q, s.h * q);
  g.restore();
}
/** The drawn box of a sprite put at (x, y). */
export function box(s: Sprite, x: number, y: number, k = 1, mirror = false) {
  const q = k / s.d, w = s.w * q, h = s.h * q;
  return { x: x - (mirror ? s.w - s.ax : s.ax) * q, y: y - s.ay * q, w, h };
}
