import type { Game, Place, PlaceId } from '../types';
import { put } from './atlas';
import type { Frame } from './frame';
import { MAP, hash, mid, tileAt, wx, wyl as wy } from './math';
import { facing, shadow, WALK } from './people';
import { flame } from './flame';
import { strips } from './strips';

/** sprite, offset in tiles from the place, size */
type Part = [string, number, number, number?];

/** tiles round a place kept clear of decorative trees, and trodden bare */
export const RADIUS: Record<PlaceId, number> = {
  saratoga: 4, ticonderoga: 4.5, frenchpost: 4, castle: 3.8, charlestown: 3.8, dorchester: 3, lexington: 4.5, springfield: 4.5, albany: 4.5,
  massachusett: 4.8, nipmuc: 4.8, mohican: 5.2, mohawk: 5.2, oneida: 5.2, banks: 0, indies: 0,
};

function parts(p: Place): Part[] {
  switch (p.id) {
    case 'ticonderoga': return [['ticon', 0, 0]];
    case 'saratoga': return p.holder === 'british' ? [['camp', 0, 0], ['earthwork', 2.8, 1.8, 0.8]] : [['amcamp', -0.6, -1.4], ['logwork', 2.2, 1], ['beacon', -2.4, 1.6], ['cannon', 0, 2]];
    case 'frenchpost': return [['frfort', 0, 0], ['canoe', 3.6, 1.4, 0.8]];
    case 'castle': return [['castle', 0, 0]];
    case 'charlestown':
      return p.holder === 'british' ? [['camp', 0, 0]] : p.holder === 'town' ? [['earthwork', 0, 0], ['cannon', 1.8, 1.4], ['amcamp', -2.6, 1.6, 0.7]]
        : [['cottage', -2, -0.5], ['clapboard', 1, -2], ['cabin', 0.5, 1.5]];
    case 'dorchester':
      return p.holder === 'town' || p.taken ? [['earthwork', 0, 0], ['earthwork', 2.6, -1.8, 0.75], ['mortar', 1.4, 1.6], ['cannon', -1.4, 1.4], ['kegs', -2, -0.6]] : [['haystack', 0, 0]];
    case 'lexington': return [['clapboard', -2.4, -0.6], ['tavern', 0.6, -2.2], ['cabin', 2.2, 0.4], ['centre1', -0.6, 2.2, 0.62], ['haystack', -3, 1.6]];
    case 'springfield': return [['clapboard', -2.2, -1.2], ['cabin', 1, -2.6], ['brick', 2.2, 0], ['blockhouse', -1, 1.8], ['barrels', 1.2, 1.4], ['cart', 2.6, 2]];
    case 'albany': return [['dutch', -2.4, -1], ['dutch', -0.2, -2.6], ['dutch', 2.4, -1.4], ['post', 1.2, 1.6], ['pelts', -1.4, 1.4], ['canoe', -3, 1.2, 0.8]];
    case 'massachusett': return [['wetu', -2.6, -1], ['wetu', 0, -2.8], ['wetu', 2.6, -1.2], ['wetu', -1.8, 2], ['cookfire', 0.2, 0.2], ['racks', 2.6, 1.4], ['canoes', 1, 3.2]];
    case 'nipmuc': return [['wetu', -2.8, -0.2], ['wetu', -0.8, -2.6], ['wetu', 1.8, -2.4], ['wetu', 3, 0.2], ['wetu', -1, 2.6], ['cookfire', 0, 0], ['racks', 2, 2.2]];
    case 'mohican': return [['longhouse', -0.6, -2.8], ['wetu', -3, 0.4], ['council', 2.8, -0.4], ['wetu', 0.4, 2.6], ['cookfire', 0, 0.2], ['racks', -2, 2.8], ['pelts', 2.4, 2.2]];
    case 'mohawk': return [['longhouse', -2, -2.6], ['longhouse', 2.4, -1.6], ['longhouse', -2.4, 1.8], ['council', 2, 2.6], ['cookfire', 0, 0], ['racks', -0.4, 3.6], ['pelts', 0.6, -3.6]];
    case 'oneida': return [['longhouse', -2.4, -2], ['longhouse', 2.2, 1.8], ['wetu', 2.6, -2], ['council', -2, 2.4], ['cookfire', 0, 0], ['racks', 0.6, -3.4]];
    default: return [];
  }
}

const FLAG: Record<Place['holder'], [string, string] | null> = {
  town: ['#2f5f9e', '#e8e2cc'], british: ['#b3261e', '#e8e2cc'], french: ['#ece6d2', '#b8913a'], nation: ['#b07a34', '#3a2a18'], none: null,
};
const GARRISON: Record<Place['holder'], string | null> = { town: 'militia', british: 'regular', french: 'french', nation: 'massachusett', none: null };

export function flag(f: Frame, x: number, y: number, tall: number, tones: [string, string], british: boolean): void {
  const g = f.g, top = y - tall, wave = f.still ? 0 : Math.sin(f.time * 4 + x * 0.05) * 4;
  g.strokeStyle = '#2b1c0e'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, top); g.stroke();
  g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(x, top - 3, 4, 0, 7); g.fill();
  const cloth = () => {
    g.beginPath(); g.moveTo(x + 2, top + 2);
    g.quadraticCurveTo(x + 24, top - 4 + wave, x + 52, top + 6 + wave * 0.7); g.lineTo(x + 50, top + 34 + wave * 0.7);
    g.quadraticCurveTo(x + 24, top + 26 + wave, x + 2, top + 32);
    g.closePath();
  };
  cloth(); g.fillStyle = tones[0]; g.fill();
  g.save(); cloth(); g.clip();
  g.fillStyle = tones[1];
  if (british) { g.fillStyle = '#23365f'; g.fillRect(x, top - 8, 25, 24); g.fillStyle = tones[1]; g.fillRect(x + 10, top - 8, 4, 24); g.fillRect(x, top + 5, 25, 4); }
  else { g.beginPath(); g.arc(x + 25, top + 16 + wave * 0.5, 7, 0, 7); g.fill(); }
  // folds catch the light
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x + 28 + wave, top - 8, 9, 48);
  g.restore();
  cloth(); g.strokeStyle = 'rgba(20,10,5,0.8)'; g.lineWidth = 1.5; g.stroke();
}

function building(f: Frame, name: string, x: number, y: number, k: number): void {
  const s = f.art.get(name), X = wx(x, y), Y = wy(x, y), w = (s.w / s.d) * k;
  if (!f.seen(X - w, Y - s.h / s.d - 60, X + w, Y + w * 0.4)) return;
  // the front half of a wide work stands before whoever walks behind it
  const hw = w / 2;
  if (w > 130) strips(f, s, X, Y, k, false, (col) => Y + hw * 0.45 - Math.min(hw, Math.abs(col - X)) * 0.5 - 12);
  else f.items.push({ y: Y, draw: () => put(f.g, s, X, Y, k) });
}

/** Whoever stands about a place: a few of the holder's men before the walls. */
function garrison(f: Frame, p: Place): void {
  const who = GARRISON[p.holder], n = Math.min(8, Math.ceil(p.men / 4));
  if (!who || n <= 0) return;
  const r = RADIUS[p.id] * 0.82;
  for (let i = 0; i < n; i++) {
    const x = p.x + r - (i % 4) * 0.55 + Math.floor(i / 4) * 0.5, y = p.y + r * 0.45 + (i % 4) * 0.55 + Math.floor(i / 4) * 0.5;
    const X = wx(x, y), Y = wy(x, y), t = tileAt(f.game.terrain, x, y);
    if (t === 'water' || t === 'stream' || !f.seen(X - 60, Y - 90, X + 60, Y + 20)) continue;
    shadow(f.g, X, Y);
    f.folk.push({ x: X, y: Y });
    const s = f.art.get(`${who}_${hash(i, p.x) < 0.5 ? 0 : 1}_0`);
    f.items.push({ y: Y, draw: () => put(f.g, s, X, Y, 1, hash(i, p.y) < 0.5) });
  }
}

/** the people of a native town, going about */
function townsfolk(f: Frame, p: Place): void {
  for (let i = 0; i < 6; i++) {
    const r = 1 + hash(i, p.x, 3) * 2.4, speed = (0.12 + hash(i, p.y, 4) * 0.12) * (i % 2 ? 1 : -1);
    const still = i > 3 || f.still, a = hash(i, p.x, 5) * 6.3 + (still ? 0 : f.time * speed);
    const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r * 0.8, X = wx(x, y), Y = wy(x, y);
    if (!f.seen(X - 60, Y - 90, X + 60, Y + 20)) continue;
    const dir = facing(-Math.sin(a) * speed, Math.cos(a) * speed), col = still ? (i === 5 ? 7 : 0) : WALK[Math.floor(f.time * 5 + i) % 4]!;
    shadow(f.g, X, Y);
    f.folk.push({ x: X, y: Y });
    const s = f.art.get(`massachusett_${dir.row}_${col}`);
    f.items.push({ y: Y, draw: () => put(f.g, s, X, Y, 1, dir.mirror) });
  }
}

export function places(f: Frame): void {
  for (const p of f.game.places ?? []) {
    if (!p.known && !(tileAt(f.game.seen, p.x, p.y) ?? 0)) continue;
    const r = RADIUS[p.id], cx = wx(p.x, p.y), cy = wy(p.x, p.y);
    if (p.kind === 'sea') { sea(f, p); continue; }
    if (!f.seen(cx - r * 120, cy - r * 60 - 420, cx + r * 120, cy + r * 60 + 100)) continue;
    for (const [i, [name, dx, dy, k]] of parts(p).entries()) {
      const x = p.x + dx, y = p.y + dy, t = tileAt(f.game.terrain, x, y);
      // the chief work stands wherever the rules put the place; the lesser things keep their feet dry
      if (i > 0 && (t === 'water' || t === 'stream')) continue;
      building(f, name, x, y, k ?? 1);
    }
    if (p.kind === 'nation') townsfolk(f, p);
    garrison(f, p);
    const tones = FLAG[p.holder];
    if (tones) {
      const fort = p.kind === 'fort' || (p.kind === 'camp' && p.holder === 'british');
      const X = fort ? cx : wx(p.x - 0.4, p.y + 1.2), Y = fort ? cy - 10 : wy(p.x - 0.4, p.y + 1.2);
      f.items.push({ y: cy + (fort ? r * 40 : 20), draw: () => flag(f, X, Y, fort ? 210 : 150, tones, p.holder === 'british') });
    }
    // battered walls smoke, and burn when nearly gone
    if (p.maxHp > 0 && p.hp < p.maxHp * 0.65) {
      const n = p.hp < p.maxHp * 0.3 ? 5 : 2;
      for (let i = 0; i < n; i++) {
        const x = cx + (hash(i, p.x, 8) - 0.5) * r * 80, y = cy - 20 + (hash(i, p.y, 9) - 0.5) * r * 34;
        f.items.push({ y: cy + r * 48, draw: () => flame(f.g, x, y, 14 + hash(i, p.x) * 10, f.time * 9 + i * 2) });
        if (f.dt > 0 && hash(i, Math.floor(f.time * 30), p.x) < f.dt * 3) f.fx.add('dark', x, y - 30, { life: 4, size: 28, grow: 3.4, vx: 18, vy: -48, alpha: 0.32 });
      }
    }
  }
}

/** fishing boats on the banks, a trader standing off for the islands */
function sea(f: Frame, p: Place): void {
  const fleet: [string, number, number][] = p.id === 'banks' ? [['fisher', 0, 0], ['fisher', 2.4, -1.2], ['fisher', -1.4, 2]] : [['brig', 0, 0]];
  for (const [name, dx, dy] of fleet) {
    const x = Math.min(MAP - 1, p.x + dx), y = Math.min(MAP - 1, p.y + dy), X = wx(mid(x), mid(y)), Y = wy(mid(x), mid(y));
    if (!f.seen(X - 220, Y - 340, X + 220, Y + 60)) continue;
    const s = f.art.get(name), bob = f.still ? 0 : Math.sin(f.time * 1.5 + x) * 3;
    f.items.push({ y: Y, draw: () => put(f.g, s, X, Y + bob) });
  }
}

/** ids of the tiles under places, for the woods to leave clear */
export function cleared(game: Game): Set<number> {
  const out = new Set<number>();
  for (const p of game.places ?? []) {
    const r = RADIUS[p.id];
    for (let y = Math.floor(p.y - r); y <= p.y + r; y++) for (let x = Math.floor(p.x - r); x <= p.x + r; x++) {
      if (x >= 0 && y >= 0 && x < MAP && y < MAP && Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < r) out.add(y * MAP + x);
    }
  }
  return out;
}

