import type { Game, P, Terrain } from '../types';
import { MAP, canvas as make, context, hash } from './math';
import { above, contour, mask, soften, tracks } from './survey';

const WASH: Partial<Record<Terrain, string>> = {
  water: 'rgba(92,128,132,0.5)', stream: 'rgba(92,128,132,0.6)', forest: 'rgba(96,104,52,0.32)', marsh: 'rgba(96,120,86,0.3)', hill: 'rgba(150,108,56,0.3)', shore: 'rgba(196,168,104,0.25)',
};
const INK = '58,36,14';
const wet = (t: Terrain | undefined) => t === 'water' || t === 'stream' || t === 'bridge' || t === 'ford';

interface Kept { sig: string; c: HTMLCanvasElement }
let kept: Kept | null = null;

/** The whole map as an old chart, north up (x to the east, y to the south). */
export function chart(game: Game, target: HTMLCanvasElement): { toCanvas(p: P): P; toTile(x: number, y: number): P } {
  const W = target.width, H = target.height, k = Math.min(W, H) / MAP, ox = (W - MAP * k) / 2, oy = (H - MAP * k) / 2;
  let seen = 0;
  for (let i = 0; i < game.seen.length; i += 7) seen += game.seen[i]! > 0 ? 1 : 0;
  const sig = `${game.seed}|${W}x${H}|${MAP}|${seen >> 3}|${game.buildings.length}`;
  if (kept?.sig !== sig) kept = { sig, c: draw(game, W, H, k, ox, oy) };
  const g = context(target);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, H);
  g.drawImage(kept.c, 0, 0);
  return {
    toCanvas: (p) => ({ x: ox + p.x * k, y: oy + p.y * k }),
    toTile: (x, y) => ({ x: (x - ox) / k, y: (y - oy) / k }),
  };
}

function draw(game: Game, W: number, H: number, k: number, ox: number, oy: number): HTMLCanvasElement {
  const c = make(W, H), g = context(c), T = game.terrain;
  // the sheet: warm paper, mottled, foxed, browned at the edges
  g.fillStyle = '#d6bf90'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {
    const x = hash(i, 71) * W, y = hash(i, 72) * H, r = (0.02 + hash(i, 73) * 0.09) * W;
    g.fillStyle = hash(i, 74) < 0.5 ? 'rgba(120,84,40,0.05)' : 'rgba(255,240,205,0.07)';
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(96,62,28,${0.05 + hash(i, 75) * 0.12})`;
    g.fillRect(hash(i, 76) * W, hash(i, 77) * H, 1 + hash(i, 78) * 1.6, 1);
  }
  const edge = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  edge.addColorStop(0, 'rgba(90,56,22,0)'); edge.addColorStop(1, 'rgba(90,56,22,0.42)');
  g.fillStyle = edge; g.fillRect(0, 0, W, H);
  g.save(); g.translate(ox, oy); g.scale(k, k);
  g.beginPath(); g.rect(0, 0, MAP, MAP); g.clip();
  const known = (x: number, y: number) => (game.seen[y * MAP + x] ?? 0) > 0;
  // colour washes where someone has been
  for (const [kind, tone] of Object.entries(WASH)) {
    g.beginPath(); above(g, soften(mask((i) => T[i] === kind && game.seen[i]! > 0), 1), 0.45);
    g.fillStyle = tone; g.fill();
  }
  g.lineCap = 'round'; g.lineJoin = 'round';

  // the water, its bank in heavy ink and two fine lines following the shore
  const sea = soften(mask((i) => wet(T[i])), 1);
  g.beginPath(); above(g, sea, 0.45); g.fillStyle = '#a9b4a0'; g.fill();
  const stroke = (field: Float32Array, level: number, width: number, alpha: number) => {
    g.beginPath(); contour(g, field, level); g.strokeStyle = `rgba(${INK},${alpha})`; g.lineWidth = width; g.stroke();
  };
  const open = soften(sea, 3);
  stroke(open, 0.72, 0.09, 0.45); stroke(open, 0.9, 0.07, 0.3); stroke(open, 0.985, 0.06, 0.2);
  stroke(sea, 0.45, 0.3, 0.9);

  // hills hatched down their slopes, heavy on the side away from the light
  const high = soften(mask((i) => T[i] === 'hill'), 2);
  for (const shaded of [true, false]) {
    g.beginPath();
    for (let y = 1; y < MAP - 1; y++) for (let x = 1; x < MAP - 1; x++) {
      const i = y * MAP + x, dx = high[i + 1]! - high[i - 1]!, dy = high[i + MAP]! - high[i - MAP]!, steep = Math.hypot(dx, dy);
      if (steep < 0.1 || dx + dy < 0 !== shaded) continue;
      for (let n = 0; n < (shaded ? 3 : 2); n++) {
        const px = x + hash(x, y, 90 + n), py = y + hash(x, y, 93 + n), len = Math.min(0.8, steep * 1.8);
        g.moveTo(px, py); g.lineTo(px - (dx / steep) * len, py - (dy / steep) * len);
      }
    }
    g.strokeStyle = `rgba(${INK},${shaded ? 0.72 : 0.34})`; g.lineWidth = shaded ? 0.15 : 0.09; g.stroke();
  }

  // tiny trees, marsh tufts and wave marks
  for (let y = 0; y < MAP; y += 2) for (let x = 0; x < MAP; x += 2) {
    const px = x + hash(x, y, 82) * 1.4, py = y + hash(x, y, 83) * 1.4, i = Math.floor(py) * MAP + Math.floor(px), t = T[i];
    if (t === 'forest' && sea[i]! < 0.3) {
      const h = 1.25 + hash(x, y, 84) * 0.6, a = known(i % MAP, Math.floor(i / MAP)) ? 0.85 : 0.55;
      g.beginPath(); g.moveTo(px - h * 0.34, py + h * 0.3); g.lineTo(px, py - h * 0.6); g.lineTo(px + h * 0.34, py + h * 0.3); g.closePath();
      g.fillStyle = `rgba(92,88,40,${a * 0.42})`; g.fill();
      g.moveTo(px, py + h * 0.3); g.lineTo(px, py + h * 0.55);
      // the shaded flank
      g.moveTo(px + h * 0.05, py - h * 0.3); g.lineTo(px + h * 0.2, py + h * 0.22);
      g.strokeStyle = `rgba(${INK},${a})`; g.lineWidth = 0.11; g.stroke();
    } else if (t === 'marsh') {
      g.beginPath(); g.moveTo(px - 0.8, py); g.lineTo(px + 0.8, py); g.moveTo(px - 0.3, py); g.lineTo(px - 0.45, py - 0.7); g.moveTo(px, py); g.lineTo(px, py - 0.85); g.moveTo(px + 0.3, py); g.lineTo(px + 0.5, py - 0.65);
      g.strokeStyle = 'rgba(52,66,40,0.75)'; g.lineWidth = 0.1; g.stroke();
    } else if (t === 'water' && open[i]! > 0.99 && hash(x, y, 85) < 0.035) {
      g.beginPath(); g.arc(px - 0.7, py, 0.7, Math.PI * 1.15, Math.PI * 1.85); g.arc(px + 0.6, py, 0.7, Math.PI * 1.15, Math.PI * 1.85);
      g.strokeStyle = `rgba(${INK},0.4)`; g.lineWidth = 0.11; g.stroke();
    }
  }

  // roads as dashed lines
  g.setLineDash([1.2, 0.8]);
  g.beginPath(); tracks(g, mask((i) => T[i] === 'dirt' || T[i] === 'ford' || T[i] === 'bridge'));
  g.strokeStyle = 'rgba(122,48,24,0.9)'; g.lineWidth = 0.36; g.stroke();
  g.setLineDash([]);

  // the town, as a surveyor blocks it in
  for (const b of game.buildings) {
    if (b.type === 'field' || b.type === 'stockade' || b.ruin) continue;
    const s = Math.max(1.2, b.size * 0.6);
    g.fillStyle = 'rgba(146,52,30,0.9)'; g.fillRect(b.x, b.y, s, s);
    g.strokeStyle = `rgba(${INK},0.95)`; g.lineWidth = 0.16; g.strokeRect(b.x, b.y, s, s);
  }
  g.restore();
  // a ruled frame and a compass rose
  g.strokeStyle = 'rgba(58,36,14,0.75)';
  g.lineWidth = Math.max(1.5, W / 300); g.strokeRect(ox + 4, oy + 4, MAP * k - 8, MAP * k - 8);
  g.lineWidth = 1; g.strokeRect(ox + 9, oy + 9, MAP * k - 18, MAP * k - 18);
  const rx = ox + MAP * k * 0.9, ry = oy + MAP * k * 0.86, r = MAP * k * 0.055;
  g.fillStyle = 'rgba(58,36,14,0.85)';
  for (let i = 0; i < 4; i++) {
    g.save(); g.translate(rx, ry); g.rotate((i * Math.PI) / 2);
    g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.17, -r * 0.17); g.lineTo(0, 0); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(0, -r); g.lineTo(-r * 0.17, -r * 0.17); g.lineTo(0, 0); g.closePath(); g.stroke();
    g.restore();
  }
  g.font = `600 ${Math.max(9, r * 0.6)}px Georgia, serif`; g.textAlign = 'center'; g.fillText('N', rx, ry - r - 3);
  return c;
}
