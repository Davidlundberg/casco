// Painted sheets (art/src/iso) -> packed webp atlases (public/iso) + rects and anchors (src/rts/view/atlas.json).
// Run: node tools/iso.mjs (CHROME=/path/to/browser to use one already installed)
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

const src = new URL('../art/src/iso/', import.meta.url), out = new URL('../public/iso/', import.meta.url);
const meta = new URL('../src/rts/view/atlas.json', import.meta.url);
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) rmSync(new URL(f, out));

const TILE = 96;
// per sprite: art width (w) or height (h) at zoom 1, and anchor height above the bottom (a, share of width; of height when h)
const B = (w, a = 0.27) => ({ w, a });
const sheets = [
  { file: 'meetinghouse', cols: 1, rows: 1, d: 1.6, atlas: 'build', items: [['centre1', B(TILE * 3.8)]] },
  { file: 'civic', cols: 2, rows: 2, d: 1.6, atlas: 'build', items: [
    ['centre2', B(TILE * 3.5)], ['centre3', B(TILE * 3.75)], ['wharf', B(TILE * 3.5, 0.3)], ['shipyard', B(TILE * 3.4, 0.27)]] },
  { file: 'houses', cols: 2, rows: 2, d: 1.6, atlas: 'build', items: [
    ['cabin', B(TILE * 2.2)], ['clapboard', B(TILE * 2.2)], ['brick', B(TILE * 2.2, 0.28)], ['mill', B(TILE * 2.55)]] },
  { file: 'works', cols: 2, rows: 2, d: 1.6, atlas: 'build', items: [
    ['garrison', B(TILE * 3.05)], ['smithy', B(TILE * 2.5)], [null, B(TILE * 2.6)], ['tower', B(TILE * 1.8, 0.27)]] },
  { file: 'war', cols: 3, rows: 2, d: 1.6, atlas: 'build', items: [
    ['battery', B(TILE * 2.4, 0.25)], ['liberty', { h: 250, a: 0.1 }], ['field', B(TILE * 3.05, 0.25)],
    ['frame', B(TILE * 2.4, 0.25)], ['ruin', B(TILE * 2.2, 0.27)], ['gate', { w: 232, gate: true }]] },
  { file: 'props', cols: 4, rows: 3, d: 1.5, atlas: 'nature', items: [
    ['sloopofwar', { w: 430, a: 0.14 }], ['sloop', { w: 250, a: 0.14 }], ['fisher', { w: 140, a: 0.16 }], ['longboat', { w: 190, a: 0.18 }],
    ['cannon', { w: 92, a: 0.2 }], ['logA', { h: 82, a: 0.05 }], ['logB', { h: 76, a: 0.05 }], ['logC', { h: 86, a: 0.05 }],
    ['cart', { w: 134, a: 0.2 }], ['haystack', { w: 88, a: 0.2 }], ['barrels', { w: 62, a: 0.22 }], ['boulders', { w: 80, a: 0.2 }]] },
  { file: 'trees', cols: 4, rows: 2, d: 1.3, atlas: 'nature', items: [
    ['pine', { h: 236, trunk: true, sh: true }], ['spruce', { h: 208, a: 0.08, sh: true }], ['narrow', { h: 224, trunk: true, sh: true }], ['maple', { h: 190, trunk: true, sh: true }],
    ['stumps', { w: 74, a: 0.25 }], ['logs', { w: 96, a: 0.22 }], ['granite', { w: 120, a: 0.2 }], ['bush', { w: 76, a: 0.24 }]] },
  // 1630 and 1690 things wait in pages of their own ('early'), fetched only if an early age is played
  { file: 'early', cols: 3, rows: 2, d: 1.6, atlas: 'early', items: [
    ['cottage', B(TILE * 2.25, 0.25)], ['great', B(TILE * 3.3, 0.27)], ['workshed', { ...B(TILE * 2.5, 0.25), atlas: 'build' }],
    ['dutch', { ...B(TILE * 2.1, 0.27), atlas: 'build' }], ['post', { ...B(TILE * 2.6, 0.25), atlas: 'build' }], ['statehouse', { ...B(TILE * 3.5, 0.27), atlas: 'build' }]] },
  // everything below is fetched after the start: the city's later works and the far places
  { file: 'city', cols: 3, rows: 2, d: 1.45, atlas: 'city', strict: true, items: [
    ['market', B(TILE * 3.6, 0.27)], ['lighthouse', B(TILE * 2.7, 0.27)], ['terrace', B(TILE * 2.4, 0.27)],
    ['powdermill', B(TILE * 2.8, 0.25)], ['stalls', B(TILE * 2.4, 0.27)], ['tavern', B(TILE * 2.4, 0.27)]] },
  { file: 'native', cols: 3, rows: 2, d: 1.45, atlas: 'far', strict: true, items: [
    ['wetu', B(TILE * 1.8, 0.27)], ['longhouse', B(TILE * 3.2, 0.25)], ['council', B(TILE * 3.1, 0.25)],
    ['cookfire', B(TILE * 1.5, 0.27)], ['racks', B(TILE * 1.7, 0.27)], ['canoes', B(TILE * 1.7, 0.27)]] },
  { file: 'forts', cols: 3, rows: 2, d: 1.15, atlas: 'far', strict: true, items: [
    ['ticon', B(TILE * 6.6, 0.26)], ['frfort', B(TILE * 5.8, 0.28)], ['castle', B(TILE * 5.8, 0.26)],
    ['camp', B(TILE * 5.4, 0.26)], ['earthwork', B(TILE * 3.2, 0.24)], ['blockhouse', B(TILE * 3.4, 0.27)]] },
  { file: 'travel', cols: 4, rows: 3, d: 1.5, atlas: 'road', strict: true, items: [
    ['buck', { h: 76, a: 0.04 }], ['doe', { h: 54, a: 0.04 }], ['leap', { h: 64, a: 0.04 }], ['turkey', { h: 34, a: 0.05 }],
    ['wagon', { w: 190, a: 0.2 }], ['sledge', { w: 200, a: 0.2 }], ['canoe', { w: 160, a: 0.2 }], ['brig', { w: 330, a: 0.14 }],
    ['mortar', { w: 66, a: 0.2 }], ['pelts', { w: 80, a: 0.22 }], ['kegs', { w: 78, a: 0.22 }], ['pier', { w: 180, a: 0.27 }]] },
  // hills are drawn into the ground and scaled to the land they stand for; their glow is cut off high
  { file: 'hills', cols: 3, rows: 2, d: 1, atlas: 'city', strict: true, floor: 150, feather: 12, items: [
    ['hill_broad', { w: 520, a: 0 }], ['hill_path', { w: 520, a: 0 }], ['knoll', { w: 360, a: 0 }],
    ['ridge', { w: 500, a: 0 }], ['mountain', { w: 460, a: 0 }], ['outcrop', { w: 340, a: 0 }]] },
  { file: 'warprops', cols: 4, rows: 3, d: 1.4, atlas: 'road', strict: true, floor: 110, items: [
    ['frigate', { w: 400, a: 0.14 }], ['whaleboat', { w: 190, a: 0.18 }], ['barn', B(TILE * 2.4, 0.25)], ['felled', { w: 150, a: 0.22 }],
    ['amcamp', B(TILE * 4.4, 0.26)], ['stonegate', { w: 200, a: 0.25 }], ['brokenbridge', { w: 200, a: 0.27 }], ['haycows', { w: 170, a: 0.2 }],
    ['logwork', B(TILE * 2.8, 0.25)], ['beacon', { h: 190, a: 0.06 }], ['tea', { w: 100, a: 0.22 }], ['forge', B(TILE * 1.9, 0.27)]] },
  { file: 'town2', cols: 3, rows: 2, d: 1.5, atlas: 'build', strict: true, floor: 150, items: [
    ['well', B(TILE * 1.45, 0.27)], ['ropewalk', B(TILE * 4.3, 0.25)], ['warehouse', B(TILE * 2.5, 0.28)],
    ['printshop', B(TILE * 2.45, 0.27)], ['meetinghouse', B(TILE * 3.2, 0.27)], ['icegun', { w: 250, a: 0.27, atlas: 'road' }]] },
  { file: 'houses2', cols: 3, rows: 2, d: 1.5, atlas: 'build', strict: true, floor: 150, items: [
    ['saltbox', B(TILE * 2.2)], ['jettied', B(TILE * 2.05)], ['fisherhouse', B(TILE * 2.3)],
    ['gambrel', B(TILE * 2.1)], ['yellow', B(TILE * 2.15)], ['georgian', B(TILE * 2.3)]] },
];
const people = ['man', 'woman', 'militia', 'minuteman', 'canadian', 'wabanaki', 'regular', 'settler', 'french', 'massachusett', 'continental'];
const PAGE = { settler: 'early', french: 'folk', massachusett: 'folk', continental: 'folk' };
const PERSON = 64, PD = 2;
// Which way the weapon points in each row (S SW W NW N), checked by eye per painted sheet; the view mirrors from this.
const AIM = { militia: 'RRRRL', minuteman: 'RRLLL', canadian: 'RRLLL', wabanaki: 'RRRLL', regular: 'RRLLL', french: 'LLLLL', massachusett: 'LLLLL', continental: 'LLLLL' };
const CHARGE = { militia: 'LLLLL', minuteman: 'RRLLL', canadian: 'LLLLL', wabanaki: 'RLLLL', regular: 'RLLLL', french: 'LLLLL', massachusett: 'LLLLL', continental: 'RRLLL' };

const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await b.newPage();

await p.evaluate(() => {
  window.sprites = {}; window.order = [];
  window.load = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i; };
  window.canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  // Cut a grid sheet by connected shapes, so muskets and sails that cross a cell line stay whole.
  window.cut = async (u, cols, rows, strict, floor = 32) => {
    const img = await window.load(u), W = img.width, H = img.height;
    const c = window.canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const id = g.getImageData(0, 0, W, H), a = id.data;
    // the sheets carry coloured light in their faintest pixels: drop it, and give each soft edge the colour of the paint beside it
    for (let k = 3; k < a.length; k += 4) a[k] = a[k] < floor ? 0 : a[k] >= 224 ? 255 : a[k];
    const sure = new Uint8Array(W * H);
    for (let q = 0; q < W * H; q++) if (a[q * 4 + 3] === 255) sure[q] = 1;
    for (let pass = 0; pass < 3; pass++) {
      const found = [];
      for (let q = W + 1; q < W * H - W - 1; q++) {
        if (sure[q] || !a[q * 4 + 3]) continue;
        let r = 0, gr = 0, bl = 0, n = 0;
        for (const t of [q - 1, q + 1, q - W, q + W, q - W - 1, q - W + 1, q + W - 1, q + W + 1]) if (sure[t]) { r += a[t * 4]; gr += a[t * 4 + 1]; bl += a[t * 4 + 2]; n++; }
        if (n) { a[q * 4] = r / n; a[q * 4 + 1] = gr / n; a[q * 4 + 2] = bl / n; found.push(q); }
      }
      for (const q of found) sure[q] = 1;
    }
    for (let q = 0; q < W * H; q++) if (!sure[q] && a[q * 4 + 3] < 128) a[q * 4 + 3] = 0;
    const lab = new Int32Array(W * H), comps = [null], stack = new Int32Array(W * H);
    for (let s = 0; s < W * H; s++) {
      if (lab[s] || a[s * 4 + 3] < 48) continue;
      const n = comps.length; let top = 0, count = 0, sx = 0, sy = 0; stack[top++] = s; lab[s] = n;
      while (top) {
        const q = stack[--top], x = q % W, y = (q / W) | 0; count++; sx += x; sy += y;
        for (const t of [x > 0 ? q - 1 : -1, x < W - 1 ? q + 1 : -1, q - W, q + W]) if (t >= 0 && t < W * H && !lab[t] && a[t * 4 + 3] >= 48) { lab[t] = n; stack[top++] = t; }
      }
      const col = cols === 1 ? 0 : Math.min(cols - 1, Math.floor((sx / count) / (W / cols)));
      const row = rows === 1 ? 0 : Math.min(rows - 1, Math.floor((sy / count) / (H / rows)));
      comps.push({ count, cell: row * cols + col, x0: W, y0: H, x1: 0, y1: 0 });
    }
    for (let q = 0; q < W * H; q++) {
      const n = lab[q]; if (!n) continue;
      const m = comps[n], x = q % W, y = (q / W) | 0;
      if (x < m.x0) m.x0 = x; if (x > m.x1) m.x1 = x; if (y < m.y0) m.y0 = y; if (y > m.y1) m.y1 = y;
    }
    // loose bits (a dropped musket, a hat) belong to the nearest big shape, not to whichever cell their middle is in
    const main = Array.from({ length: cols * rows }, (_, i) => comps.slice(1).filter((m) => m.cell === i).sort((x, y) => y.count - x.count)[0]);
    // a camp or a rack is many loose things: those sheets keep every piece in its own square
    for (const m of strict ? [] : comps.slice(1)) {
      if (main.includes(m)) continue;
      let best = null, dist = 1e9;
      for (const big of main) if (big) {
        const d = Math.hypot(Math.max(0, big.x0 - m.x1, m.x0 - big.x1), Math.max(0, big.y0 - m.y1, m.y0 - big.y1));
        if (d < dist) { dist = d; best = big; }
      }
      if (best && m.count < best.count * 0.4) m.cell = best.cell;
    }
    // grow labels a couple of pixels to keep the soft edge
    for (let it = 0; it < 2; it++) {
      const next = lab.slice();
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const q = y * W + x; if (lab[q] || !a[q * 4 + 3]) continue;
        const n = lab[q - 1] || lab[q + 1] || lab[q - W] || lab[q + W]; if (n) next[q] = n;
      }
      lab.set(next);
    }
    const box = Array.from({ length: cols * rows }, () => ({ x0: W, y0: H, x1: 0, y1: 0 }));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const n = lab[y * W + x]; if (!n || comps[n].count < 40) continue;
      const bx = box[comps[n].cell];
      if (x < bx.x0) bx.x0 = x; if (x > bx.x1) bx.x1 = x; if (y < bx.y0) bx.y0 = y; if (y > bx.y1) bx.y1 = y;
    }
    return box.map((bx, i) => {
      const w = bx.x1 - bx.x0 + 1, h = bx.y1 - bx.y0 + 1;
      const o = window.canvas(w, h), og = o.getContext('2d'), od = og.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const q = (y + bx.y0) * W + x + bx.x0, n = lab[q];
        if (n && comps[n].cell === i && comps[n].count >= 40) od.data.set(a.subarray(q * 4, q * 4 + 4), (y * w + x) * 4);
      }
      og.putImageData(od, 0, 0);
      return { c: o, x: bx.x0, y: bx.y0, w, h };
    });
  };
  // soften the edge of a shape inwards over so many pixels, so that a hill sinks into the meadow
  window.feather = (c, n) => {
    const g = c.getContext('2d'), id = g.getImageData(0, 0, c.width, c.height), a = id.data, W = c.width, H = c.height;
    const far = new Uint8Array(W * H).fill(n);
    for (let q = 0; q < W * H; q++) if (a[q * 4 + 3] < 40) far[q] = 0;
    for (const [from, to, step] of [[0, W * H, 1], [W * H - 1, -1, -1]]) for (let q = from; q !== to; q += step) {
      const x = q % W, y = (q / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { far[q] = Math.min(far[q], 1); continue; }
      far[q] = Math.min(far[q], far[q - step] + 1, far[q - step * W] + 1);
    }
    for (let q = 0; q < W * H; q++) a[q * 4 + 3] *= Math.min(1, far[q] / n);
    g.putImageData(id, 0, 0);
  };
  /** flag corners in sheet pixels; k is output pixels per sheet pixel */
  window.ensign = (c, k, cell) => {
    const g = c.getContext('2d'), P = (x, y) => [(x - cell.x) * k, (y - cell.y) * k];
    const poly = (tone, ...pts) => { g.beginPath(); pts.forEach(([x, y]) => g.lineTo(...P(x, y))); g.closePath(); g.fillStyle = tone; g.fill(); };
    g.save(); g.globalCompositeOperation = 'source-atop';
    poly('#a52a22', [436, 204], [480, 222], [482, 290], [436, 268]);
    poly('#22345c', [437, 207], [460, 216], [460, 246], [437, 237]);
    g.strokeStyle = '#e6dfcc'; g.lineWidth = 3.4 * k; g.beginPath(); g.moveTo(...P(437, 207)); g.lineTo(...P(460, 246)); g.moveTo(...P(460, 216)); g.lineTo(...P(437, 237)); g.stroke();
    for (const [tone, w] of [['#e6dfcc', 7], ['#b3261e', 3.4]]) { g.strokeStyle = tone; g.lineWidth = w * k; g.beginPath(); g.moveTo(...P(448.5, 211)); g.lineTo(...P(448.5, 242)); g.moveTo(...P(437, 222)); g.lineTo(...P(460, 231)); g.stroke(); }
    // folds, so that it hangs like cloth
    poly('rgba(20,8,4,0.3)', [464, 214], [471, 218], [473, 284], [466, 280]);
    g.restore();
  };
  // Halve repeatedly before the last resize: a single big downscale aliases.
  window.resize = (c, w, h) => {
    let s = c;
    while (s.width > w * 2.2) { const n = window.canvas(s.width / 2, s.height / 2), g = n.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, n.width, n.height); s = n; }
    const o = window.canvas(w, h), g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, o.width, o.height); return o;
  };
  window.add = (atlas, name, c, ax, ay, d) => { window.sprites[name] = { atlas, c, ax, ay, d }; window.order.push(name); };
  // Centre of the opaque pixels in a horizontal band (shares of height).
  window.bandX = (c, from, to) => {
    const y0 = Math.floor(c.height * from), h = Math.max(1, Math.floor(c.height * to) - y0);
    const d = c.getContext('2d').getImageData(0, y0, c.width, h).data; let s = 0, n = 0;
    for (let k = 3, i = 0; k < d.length; k += 4, i++) if (d[k] > 128) { s += i % c.width; n++; }
    return n ? s / n : c.width / 2;
  };
});

const url = (f) => 'data:image/png;base64,' + readFileSync(new URL(f + '.png', src)).toString('base64');

for (const s of sheets) {
  await p.evaluate(async ({ u, s }) => {
    const cells = await window.cut(u, s.cols, s.rows, s.strict, s.floor);
    cells.forEach((cell, i) => {
      const [name, o] = s.items[i];
      if (!name) return;
      const k = o.h ? o.h / cell.h : o.w / cell.w; // art px per source px
      const c = window.resize(cell.c, cell.w * k * s.d, cell.h * k * s.d);
      if (s.feather) window.feather(c, s.feather);
      // the painted frigate flies the Union flag of 1801: she gets the red ensign of the time
      if (name === 'frigate') window.ensign(c, k * s.d, cell);
      let ax = c.width / 2, ay = c.height - (o.a ?? 0.2) * c.width;
      if (o.h) ay = c.height - (o.a ?? 0.04) * c.height;
      if (o.trunk) { ax = window.bandX(c, 0.93, 1); ay = c.height * 0.96; }
      if (name === 'liberty') ax = window.bandX(c, 0.6, 0.8);
      if (o.gate) {
        // the gate runs down to the right: anchor on the ground halfway between its two ends
        const g = c.getContext('2d');
        const low = (from, to) => { const w = Math.floor(c.width * (to - from)), d = g.getImageData(Math.floor(c.width * from), 0, w, c.height).data; for (let y = c.height - 1; y > 0; y--) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 200) return y; return c.height; };
        ay = (low(0.01, 0.07) + low(0.93, 0.99)) / 2 - 3;
      }
      window.add(o.atlas ?? s.atlas, name, c, ax, ay, s.d);
      if (o.sh) {
        // the tree's own silhouette laid on the ground toward the lower right
        const lean = 0.55, sq = 0.2, pad = 12;
        const sc = window.canvas(c.width + ay * lean + pad * 2, ay * sq + 40 + pad * 2), g = sc.getContext('2d');
        const bx = c.width / 2 + pad, by = pad + 14;
        g.filter = 'blur(3px)';
        // x' = x + height*lean, y' = base + height*sq
        g.setTransform(1, 0, -lean, -sq, bx - ax + lean * ay, by + sq * ay);
        g.drawImage(c, 0, 0);
        g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none';
        g.globalCompositeOperation = 'source-in'; g.fillStyle = '#0a1206'; g.fillRect(0, 0, sc.width, sc.height);
        const small = window.resize(sc, sc.width / 2, sc.height / 2);
        window.add(s.atlas, name + '_sh', small, bx / 2, by / 2, s.d / 2);
      }
    });
  }, { u: url(s.file), s });
  console.log('sheet', s.file);
}

// Flat pieces lifted out of the war sheet: a gate leaf, a fence rail and a fence post (corners in sheet pixels: top left, top right, bottom left).
for (const [name, w, h, tl, tr, bl] of [
  ['door', 96, 128, [1710, 998], [1795, 944], [1710, 1166]],
  ['rail', 128, 22, [1404, 381], [1452, 410], [1404, 393]],
  ['fpost', 22, 72, [1669, 521], [1694, 521], [1669, 598]],
]) {
  await p.evaluate(async ({ u, name, w, h, tl, tr, bl }) => {
    const img = await window.load(u), c = window.canvas(w, h), g = c.getContext('2d');
    // the affine map that lays those three corners onto the rectangle
    const ax = tr[0] - tl[0], ay = tr[1] - tl[1], bx = bl[0] - tl[0], by = bl[1] - tl[1], det = ax * by - ay * bx;
    g.setTransform((w * by) / det, (-h * ay) / det, (-w * bx) / det, (h * ax) / det, (w * (bx * tl[1] - by * tl[0])) / det, (h * (ay * tl[0] - ax * tl[1])) / det);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0);
    window.add('nature', name, c, w / 2, h, 1);
  }, { u: url('war'), name, w, h, tl, tr, bl });
}

for (const who of people) {
  let file = 'u-' + who;
  if (!existsSync(new URL(file + '.png', src))) { file = who === 'woman' ? 'u-man' : 'u-regular'; console.log('missing u-' + who + ', using ' + file); }
  const soldier = who !== 'man' && who !== 'woman' && who !== 'settler';
  const atlas = PAGE[who] ?? 'people';
  await p.evaluate(async ({ u, who, soldier, atlas, PERSON, PD }) => {
    const cells = await window.cut(u, 8, 5);
    const img = await window.load(u), ch = img.height / 5;
    const stand = [0, 8, 16, 24, 32].map((i) => cells[i].h).sort((a, b) => a - b)[2];
    const size = who === 'woman' ? PERSON * 0.95 : PERSON;
    // muskets and hats differ: soldiers' boxes include the musket above the head
    const armed = soldier && who !== 'massachusett';
    const k = (size * (armed ? 1.07 : 1)) / stand;
    for (let row = 0; row < 5; row++) {
      // feet height within the cell, from the four walking frames
      const base = [0, 1, 2, 3].map((col) => { const c = cells[row * 8 + col]; return c.y + c.h - row * ch; }).sort((a, b) => a - b)[2];
      for (let col = 0; col < 8; col++) {
        const cell = cells[row * 8 + col], c = window.resize(cell.c, cell.w * k * PD, cell.h * k * PD);
        const f = c.height / cell.h;
        const fallen = armed && col === 7;
        const reaching = !soldier && (col === 5 || col === 6);
        let ax = window.bandX(c, 0.86, 1), ay = c.height - 2;
        if (reaching) { ax = window.bandX(c, 0, 1); ay = (row * ch + base - cell.y) * f - 2; }
        if (armed && col === 6) ax = window.bandX(c, 0.7, 1);
        if (fallen) { ax = c.width / 2; ay = c.height * 0.62; }
        window.add(atlas, who + '_' + row + '_' + col, c, ax, ay, PD);
      }
    }
  }, { u: url(file), who, soldier, atlas, PERSON, PD });
  console.log('people', who);
}

// the post rider: four gaits in five facings
await p.evaluate(async ({ u, PERSON, PD }) => {
  const cells = await window.cut(u, 4, 5);
  const k = (PERSON * 1.55) / [0, 4, 8, 12, 16].map((i) => cells[i].h).sort((a, b) => a - b)[2];
  cells.forEach((cell, i) => {
    const c = window.resize(cell.c, cell.w * k * PD, cell.h * k * PD);
    window.add('road', 'rider_' + Math.floor(i / 4) + '_' + (i % 4), c, window.bandX(c, 0.6, 1), c.height - 3, PD);
  });
}, { u: url('u-rider'), PERSON, PD });

const packed = await p.evaluate(() => {
  const MAX = 2048, atlases = [], rects = {};
  const groups = {};
  for (const n of window.order) (groups[window.sprites[n].atlas] ??= []).push(n);
  for (const [group, names] of Object.entries(groups)) {
    names.sort((a, b) => window.sprites[b].c.height - window.sprites[a].c.height);
    const pages = [];
    // skyline packer: lowest free place wins
    const newPage = () => { const c = window.canvas(MAX, MAX); const pg = { c, g: c.getContext('2d'), sky: new Int32Array(MAX), used: 0 }; pages.push(pg); return pg; };
    const place = (pg, w, h) => {
      let best = null;
      for (let x = 0; x + w <= MAX; x += 4) {
        let y = 0; for (let i = x; i < x + w; i += 2) if (pg.sky[i] > y) y = pg.sky[i];
        if (y + h <= MAX && (!best || y < best.y)) best = { x, y };
      }
      if (best) { for (let i = best.x; i < Math.min(MAX, best.x + w + 3); i++) pg.sky[i] = best.y + h + 3; pg.used = Math.max(pg.used, best.y + h); }
      return best;
    };
    for (const n of names) {
      const s = window.sprites[n]; let at = null, i = 0;
      for (; i < pages.length; i++) if ((at = place(pages[i], s.c.width, s.c.height))) break;
      if (!at) { at = place(newPage(), s.c.width, s.c.height); i = pages.length - 1; }
      pages[i].g.drawImage(s.c, at.x, at.y);
      rects[n] = [group + i, at.x, at.y, s.c.width, s.c.height, Math.round(s.ax * 10) / 10, Math.round(s.ay * 10) / 10, s.d];
    }
    pages.forEach((pg, i) => {
      const cut = window.canvas(MAX, pg.used + 2); cut.getContext('2d').drawImage(pg.c, 0, 0);
      atlases.push({ name: group + i, data: cut.toDataURL('image/webp', 0.86) });
    });
  }
  return { atlases, rects };
});

const save = (name, data) => { const buf = Buffer.from(data.split(',')[1], 'base64'); writeFileSync(new URL(name, out), buf); console.log(name, Math.round(buf.length / 1024) + ' KB'); return buf.length; };
let total = 0;
for (const a of packed.atlases) total += save(a.name + '.webp', a.data);
for (const [name, size, q] of [['grass', 1024, 0.78], ['dirt', 1024, 0.76], ['forest', 1024, 0.72], ['shingle', 1024, 0.72], ['water', 768, 0.8]]) {
  const data = await p.evaluate(async ({ u, size, q }) => window.resize(await window.load(u), size, size).toDataURL('image/webp', q), { u: url(name), size, q });
  total += save(name + '.webp', data);
}
const names = packed.atlases.map((a) => a.name), kind = (n) => (/^(build|nature|people)\d/.test(n) ? 'pages' : /^early/.test(n) ? 'early' : 'later');
writeFileSync(meta, JSON.stringify({ pages: names.filter((n) => kind(n) === 'pages'), later: names.filter((n) => kind(n) === 'later'), early: names.filter((n) => kind(n) === 'early'), sprites: packed.rects, aim: AIM, charge: CHARGE }));
console.log('total', (total / 1048576).toFixed(2), 'MB');
await b.close();
