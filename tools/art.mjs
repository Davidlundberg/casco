// art/src/*.png -> public/art/*.webp at 960x540. Run: node tools/art.mjs (CHROME=/path/to/browser to use one already installed)
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
const src = new URL('../art/src/', import.meta.url), out = new URL('../public/art/', import.meta.url);
mkdirSync(out, { recursive: true });
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); const p = await b.newPage();
for (const f of readdirSync(src).filter((n) => n.endsWith('.png'))) {
  const url = 'data:image/png;base64,' + readFileSync(new URL(f, src)).toString('base64');
  const data = await p.evaluate(async (u) => {
    const i = new Image(); i.src = u; await i.decode();
    const c = document.createElement('canvas'); c.width = 960; c.height = 540;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, 960, 540);
    return c.toDataURL('image/webp', 0.82);
  }, url);
  const buf = Buffer.from(data.split(',')[1], 'base64');
  writeFileSync(new URL(f.replace('.png', '.webp'), out), buf);
  console.log(f, Math.round(buf.length / 1024) + ' KB');
}
await b.close();
