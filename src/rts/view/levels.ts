// Bettered buildings: each step up shows as another wing, more goods in the yard, paving, a sign, a flag.
import type { Age, Building, BuildingType } from '../types';
import { put } from './atlas';
import type { Frame } from './frame';
import { hash, tileAt, wx, wyl as wy } from './math';
import { flag } from './places';

/** sprite (or a thing drawn by hand), place in half-footprints from the middle, size */
type Part = [string, number, number, number];
/** what each level adds to the one before */
const ADDS: Partial<Record<BuildingType, Part[][]>> = {
  centre: [[['dutch', -1.05, 0.25, 0.62], ['barrels', 1.1, 0.1, 0.9]], [['terrace', 0.2, -1.15, 0.6], ['@flag', -0.15, 1.15, 1], ['@lamp', 1.15, 0.35, 1], ['@lamp', 0.35, 1.15, 1]]],
  field: [[['barn', -0.75, -0.55, 0.46]], [['haystack', 0.9, -0.75, 0.85], ['haystack', 1.05, -0.3, 0.7], ['@ditch', 0, 0, 1]]],
  mill: [[['workshed', -1.25, 0.45, 0.6], ['logs', 0.2, 1.25, 0.9]], [['barn', 0.1, -1.3, 0.62], ['logs', 1.3, 0.1, 1], ['cart', -0.3, 1.45, 0.9]]],
  wharf: [[['granite', -0.55, 1.05, 0.55], ['granite', -0.05, 1.1, 0.5], ['tea', 0.55, 0.5, 0.85]], [['@crane', -0.6, 0.55, 1], ['@crane', 0.75, -0.1, 0.9], ['kegs', 0.1, 0.8, 0.9]]],
  post: [[['clapboard', -1.15, 0.2, 0.52], ['barrels', 0.2, 1.2, 0.85]], [['barn', 0.15, -1.2, 0.7], ['kegs', 1.2, 0.2, 1], ['cart', -0.2, 1.4, 0.85]]],
  smithy: [[['forge', -1.2, 0.35, 0.85]], [['brick', 0.15, -1.25, 0.56], ['@sign', 0.5, 1.2, 1], ['cart', 1.3, 0.25, 0.85]]],
  shipyard: [[['fisher', -0.95, 0.55, 0.85], ['logs', 0.2, 1.1, 1]], [['@spars', 0.9, -0.55, 1], ['barn', -0.1, -1.15, 0.6]]],
  market: [[['stalls', -0.35, 1.2, 0.62]], [['@flag', 1.1, 0.3, 1.1], ['@lamp', -0.9, 0.9, 1], ['@lamp', 0.9, -0.9, 1]], [['stalls', 1.2, -0.3, 0.62], ['cart', -1.2, 0.3, 0.9]], [['terrace', -0.3, -1.25, 0.9], ['stalls', -1.25, 0.5, 0.55]]],
  longwharf: [[['barn', -0.6, -0.15, 0.45], ['tea', 0.2, 0.55, 0.9]], [['pier', 1.15, 0.85, 1], ['sloop', 0.15, 1.3, 0.55]], [['dutch', -0.95, -0.55, 0.55], ['brick', -0.1, -0.95, 0.52]], [['brig', 1.45, 0.25, 0.5], ['@crane', 0.55, 0.45, 1]]],
  lighthouse: [[['barrels', 1.0, 0.3, 0.8]], [['@beam', 0, 0, 1]], [['clapboard', -1.15, 0.45, 0.55]], [['granite', 0.9, 0.7, 0.7], ['granite', -0.3, 1.1, 0.6], ['@flag', 1.1, -0.1, 1]]],
  meetinghouse: [[['clapboard', -1.0, 0.1, 0.56]], [['@lamp', 0.4, 1.15, 1], ['@lamp', 1.15, 0.4, 1], ['cart', -0.5, 1.35, 0.8]]],
  tavern: [[['clapboard', 0.1, -1.05, 0.6], ['barrels', -0.3, 1.2, 0.8]], [['@sign', 0.6, 1.2, 1.15], ['@lamp', 1.2, 0.5, 1], ['cart', -1.2, 0.5, 0.8]]],
  printshop: [[['dutch', -1.05, 0.2, 0.52], ['kegs', 0.3, 1.15, 0.8]], [['@sign', 1.15, 0.4, 1], ['tea', -0.2, 1.3, 0.85], ['@lamp', 1.2, -0.3, 1]]],
  ropewalk: [[['kegs', 1.15, 0.5, 0.8], ['@ropes', 0.2, 1.15, 0.8]], [['barn', -0.55, -0.95, 0.66], ['tea', -1.0, 0.8, 0.85], ['cart', 1.2, 0.0, 0.85]]],
  warehouse: [[['tea', 0.45, 1.2, 0.9]], [['warehouse', -0.95, 0.3, 0.6], ['cart', 1.35, 0.2, 0.9], ['barrels', -0.3, 1.35, 0.9]]],
  well: [[['@pump', 1.5, 0.1, 1]], [['@trough', 0.1, 1.7, 1], ['@trough', -1.6, 0.3, 1], ['barrels', 1.4, -0.9, 0.6]]],
};

/** the picture of the building itself at a level, and its size against the painted one */
export function bettered(type: BuildingType, age: Age, level: number, id: number): [string, number] | null {
  const h = hash(id, 11);
  switch (type) {
    // sound boards and fresh paint, then brick: chosen by id, so a street is mixed and a house keeps its face
    case 'house': return age === 1 ? null : [(level >= 2 ? ['georgian', 'brick', 'terrace', 'georgian', 'dutch'] : ['clapboard', 'gambrel', 'yellow', 'cabin'])[Math.floor(h * (level >= 2 ? 5 : 4))]!, 1];
    case 'centre': return age === 3 || age === 4 ? ['statehouse', level ? 1 : 0.88] : null;
    case 'meetinghouse': return level >= 2 ? ['centre2', 0.9] : ['meetinghouse', level ? 1 : 0.9];
    case 'printshop': return ['printshop', 1];
    case 'ropewalk': return ['ropewalk', level ? 1 : 0.9];
    case 'warehouse': return ['warehouse', [0.92, 1.02, 1.12][level] ?? 1];
    case 'well': return ['well', 1];
    case 'market': return ['market', Math.min(1.06, 0.78 + level * 0.14)];
    case 'lighthouse': return ['lighthouse', [0.74, 0.9, 0.92, 0.96, 1.12][level] ?? 1];
    default: return null;
  }
}

function drawn(f: Frame, kind: string, X: number, Y: number, k: number, id: number): void {
  const g = f.g;
  const line = (tone: string, w: number, ...p: number[]) => {
    g.strokeStyle = tone; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(X + p[0]! * k, Y + p[1]! * k);
    for (let i = 2; i < p.length; i += 2) g.lineTo(X + p[i]! * k, Y + p[i + 1]! * k);
    g.stroke();
  };
  const block = (tone: string, x: number, y: number, w: number, h: number) => { g.fillStyle = tone; g.fillRect(X + x * k, Y + y * k, w * k, h * k); };
  if (kind === '@lamp') {
    line('#2a2016', 5, 0, 0, 0, -62); block('#2a2016', -8, -78, 16, 18); block('#ffd27a', -5, -74, 10, 11); block('#2a2016', -10, -82, 20, 5);
  } else if (kind === '@sign') {
    line('#3b2814', 7, 0, 0, 0, -74); line('#3b2814', 5, -2, -70, 34, -70); line('#2a2016', 2, 8, -70, 8, -60); line('#2a2016', 2, 30, -70, 30, -60);
    block('#3b2814', 3, -61, 33, 27); block('#7c2e22', 6, -58, 27, 21);
    g.fillStyle = '#e8c45c'; g.beginPath(); g.arc(X + 19.5 * k, Y - 47.5 * k, 6 * k, 0, 7); g.fill();
  } else if (kind === '@crane') {
    line('rgba(10,14,10,0.3)', 10, 0, 2, 52, 14); line('#4a3218', 9, 0, 0, 0, -92); line('#6b4a26', 6, 0, -88, 58, -68); line('#4a3218', 5, 0, -48, 34, -76);
    line('#d8c79a', 2, 56, -68, 56, -28); block('#6e5332', 44, -30, 24, 20); line('#2a1c0c', 2, 44, -20, 68, -20);
  } else if (kind === '@spars') {
    for (const [dx, tall] of [[-26, 118], [6, 150], [34, 104]] as const) { line('rgba(10,14,10,0.28)', 8, dx, 2, dx + tall * 0.4, tall * 0.14); line('#7a5a30', 7, dx, 0, dx + 3, -tall); line('#caa56a', 2.5, dx - 1, 0, dx + 2, -tall); line('#5c4020', 4, dx - 18, -tall * 0.72, dx + 24, -tall * 0.66); }
  } else if (kind === '@pump') {
    line('#2c2a28', 9, 0, 0, 0, -44); block('#2c2a28', -7, -52, 14, 9); line('#2c2a28', 5, 2, -48, 26, -62); line('#2c2a28', 5, -2, -36, -18, -32); line('#9fc4d8', 3, -18, -30, -19, -6);
  } else if (kind === '@trough') {
    block('#4f4a40', -36, -18, 72, 20); block('#8f887a', -36, -22, 72, 7); block('#3f6f86', -29, -19, 58, 6); block('#b8b0a0', -36, -23, 72, 2);
  } else if (kind === '@ropes') {
    for (let i = 0; i < 4; i++) line('#cdb783', 2.6, -90, -26 + i * 8, 90, -26 + i * 8 + 4);
    for (const x of [-90, 0, 90]) line('#4a3218', 7, x, 8, x, -34);
  } else if (kind === '@ditch') {
    for (const dy of [-16, 30]) { line('#4a3a20', 9, -80, dy, 0, dy + 40, 80, dy); line('#5f93a8', 4, -78, dy, 0, dy + 39, 78, dy); }
  } else if (kind === '@flag') flag(f, X, Y, 128 * k, ['#2f5f9e', '#e8e2cc'], false);
  else if (kind === '@beam' && !f.still) {
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(X, Y - 215);
    g.rotate(Math.sin(f.time * 0.7 + id) * 0.5);
    g.fillStyle = 'rgba(255,222,140,0.22)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(240, -30); g.lineTo(240, 34); g.closePath(); g.fill();
    g.restore();
  }
}

/** Paving under a bettered building and the parts its levels have added. */
export function dressing(f: Frame, b: Building): void {
  const steps = ADDS[b.type], level = b.level ?? 0;
  if (!steps || !level) return;
  const half = (b.size || 1) / 2, cx = b.x + half, cy = b.y + half, g = f.g;
  for (const part of steps.slice(0, level)) for (const [name, ux, uy, k] of part) {
    const x = cx + ux * half, y = cy + uy * half;
    const t = tileAt(f.game.terrain, x, y);
    if (name !== 'pier' && name !== 'sloop' && name !== 'brig' && name !== 'fisher' && b.type !== 'longwharf' && b.type !== 'wharf' && (t === 'water' || t === 'stream')) continue;
    const X = wx(x, y), Y = wy(x, y);
    // the flag and the beam belong to the front of the building
    const depth = name === '@beam' ? wy(cx + half, cy + half) + 4 : name === '@ditch' ? Y - 60 : Y;
    f.items.push({ y: depth, draw: () => {
      if (name[0] === '@') { drawn(f, name, X, Y, k, b.id); return; }
      const s = f.art.get(name);
      g.fillStyle = 'rgba(12,16,6,0.22)';
      if (name !== 'pier' && name !== 'sloop' && name !== 'brig') { g.beginPath(); g.ellipse(X + 12 * k, Y + 4 * k, 62 * k, 22 * k, 0.1, 0, 7); g.fill(); }
      put(g, s, X, Y, k);
    } });
  }
}

/** swept earth and then cobbles before the door */
export function forecourt(f: Frame, b: Building): void {
  const level = b.level ?? 0;
  if (!level || b.type === 'field' || b.type === 'wharf' || b.type === 'longwharf' || b.type === 'well' || b.type === 'shipyard') return;
  const g = f.g, n = b.size || 1, x = b.x + n / 2, y = b.y + n / 2, r = n / 2 + 0.3;
  g.beginPath(); g.moveTo(wx(x - r, y - r), wy(x - r, y - r)); g.lineTo(wx(x + r, y - r), wy(x + r, y - r)); g.lineTo(wx(x + r, y + r), wy(x + r, y + r)); g.lineTo(wx(x - r, y + r), wy(x - r, y + r)); g.closePath();
  g.fillStyle = level > 1 ? 'rgba(150,136,112,0.55)' : 'rgba(150,116,70,0.34)'; g.fill();
  if (level < 2) return;
  g.strokeStyle = 'rgba(60,48,30,0.55)'; g.lineWidth = 3; g.stroke();
  for (let i = 0; i < n * n * 9; i++) {
    const px = x + (hash(b.id, i, 1) - 0.5) * r * 2, py = y + (hash(b.id, i, 2) - 0.5) * r * 2;
    g.fillStyle = i % 2 ? 'rgba(206,192,160,0.6)' : 'rgba(98,84,60,0.5)';
    g.beginPath(); g.ellipse(wx(px, py), wy(px, py), 7, 4, 0, 0, 7); g.fill();
  }
}
