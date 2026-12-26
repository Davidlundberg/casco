import type { Company, TroopKind } from '../types';
import { put } from './atlas';
import type { Frame } from './frame';
import { flag } from './places';
import { fighting } from './fight';
import { hash, wx, wyl as wy } from './math';
import { facing, inSight, shadow, WALK } from './people';

export const SHEET: Record<TroopKind, string> = {
  militia: 'militia', minutemen: 'minuteman', continentals: 'continental', rangers: 'canadian', allies: 'massachusett',
  canadians: 'canadian', french: 'french', warriors: 'wabanaki', regulars: 'regular', grenadiers: 'regular', marines: 'regular', gun: 'regular', robbers: 'canadian', pressgang: 'man',
};
/** grenadiers were picked for height, and stand a head taller in their caps */
const BUILD: Partial<Record<TroopKind, number>> = { grenadiers: 1.1, continentals: 1.04 };
const SIDE_TONE = { town: '#3f78c9', foe: '#c4382c' } as const;
/** soldiers who are not yet targets: at ease, and never marked as the enemy */
export const atEase = (c: Company, age: number): boolean => c.side === 'foe' && ((c as Company & { peace?: boolean }).peace === true || (age < 4 && REDCOATS.has(c.kind)));
const REDCOATS = new Set<TroopKind>(['regulars', 'grenadiers', 'marines', 'gun']);

export interface Corpse { x: number; y: number; kind: TroopKind; fx: number; fy: number; born: number; seed: number }
export interface Man { x: number; y: number }

/** Where each drawn man of a company stands, kept for picking and for volley smoke. */
export class Ranks {
  private men = new Map<number, Man[]>();
  private shot = new Map<number, number>();
  corpses: Corpse[] = [];
  of(id: number): Man[] { return this.men.get(id) ?? []; }

  draw(f: Frame): void {
    for (const c of f.game.companies) {
      // every man is drawn; the cap only guards against a nonsense number
      const n = Math.min(40, Math.max(0, Math.ceil(c.men)));
      const m = f.motion.at(c.id, c.x, c.y, f.dt);
      if (!n || (c.side === 'foe' && !inSight(f, c.x, c.y))) { this.men.delete(c.id); continue; }
      let list = this.men.get(c.id);
      if (!list) this.men.set(c.id, (list = []));
      list.length = Math.min(list.length, n);
      const before = this.shot.get(c.id);
      this.shot.set(c.id, c.sinceShot);
      const fired = before !== undefined && c.sinceShot < before && c.sinceShot < 1;
      this.company(f, c, list, n, m.x, m.y, fired);
    }
  }

  private company(f: Frame, c: Company, list: Man[], n: number, cx: number, cy: number, fired: boolean): void {
    const len = Math.hypot(c.fx, c.fy) || 1, fx = c.fx / len, fy = c.fy / len;
    const gun = c.kind === 'gun', crew = gun ? Math.min(n, 4) : n;
    const deep = n > 10 ? 3 : 2, files = Math.ceil(n / deep), loose = c.doing === 'march' || c.doing === 'charge' || c.doing === 'retreat' || c.side === 'foe' ? 0.26 : 0.07;
    let any = false;
    for (let i = 0; i < crew; i++) {
      const rank = Math.floor(i / files), file = i % files;
      let across = (file - (files - 1) / 2) * 0.36 + rank * 0.16, back = rank * 0.46 - 0.25;
      if (gun) { across = (i % 2 ? 1 : -1) * (0.55 + (i > 1 ? 0.25 : 0)); back = i > 1 ? 0.75 : 0.1; }
      const tx = cx - fy * across - fx * back + (hash(c.id, i, 1) - 0.5) * loose;
      const ty = cy + fx * across - fy * back + (hash(c.id, i, 2) - 0.5) * loose;
      let man = list[i];
      if (!man || Math.abs(man.x - tx) + Math.abs(man.y - ty) > 5) list[i] = man = { x: tx, y: ty };
      const dx = tx - man.x, dy = ty - man.y, k = 1 - Math.exp(-f.dt * (5 + hash(c.id, i, 3) * 5));
      man.x += dx * k; man.y += dy * k;
      const moving = Math.hypot(dx, dy) > 0.09;
      const X = wx(man.x, man.y), Y = wy(man.x, man.y);
      if (!f.seen(X - 80, Y - 100, X + 80, Y + 20)) continue;
      any = true;
      f.folk.push({ x: X, y: Y });
      shadow(f.g, X, Y);
      this.soldier(f, c, i, X, Y, moving, fx, fy, fired);
    }
    const X = wx(cx, cy), Y = wy(cx, cy);
    if (gun) {
      shadow(f.g, X, Y, 2.4);
      // the painted gun points to the lower left
      const flip = fx - fy > 0;
      f.items.push({ y: Y, draw: () => put(f.g, f.art.get('cannon'), X, Y, 1, flip) });
    }
    if (!any) return;
    // before the war the King's troops are the town's own government, and are not marked as the enemy
    const quiet = atEase(c, f.game.age);
    const tone = c.side === 'town' ? SIDE_TONE.town : quiet ? '#b9a77a' : SIDE_TONE.foe;
    const picked = f.ui.selected?.kind === 'company' && f.ui.selected.id === c.id;
    if (!quiet && (picked || fighting(c))) {
      f.g.strokeStyle = tone; f.g.globalAlpha = 0.5; f.g.lineWidth = 3;
      const r = 34 + Math.min(n, 14) * 5;
      f.g.beginPath(); f.g.ellipse(X, Y, r, r * 0.5, 0, 0, 7); f.g.stroke(); f.g.globalAlpha = 1;
    }
    const at = (across: number, ahead: number): [number, number] => [wx(cx - fy * across + fx * ahead, cy + fx * across + fy * ahead), wy(cx - fy * across + fx * ahead, cy + fx * across + fy * ahead)];
    if (quiet || !DRILLED.has(c.kind)) {
      const [px, py] = at(-0.2, 0);
      f.items.push({ y: py, draw: () => pennant(f, px, py, tone) });
      return;
    }
    // a drilled company: its officer out in front, the drummer at the flank, the colours in the middle
    const [ox, oy] = at(0.1, 0.55), [dx, dy] = at(files * 0.18 + 0.3, -0.05), [bx, by] = at(0, -0.2);
    const british = c.side === 'foe' && c.kind !== 'french';
    const cloth: [string, string] = c.side === 'town' ? ['#2f5f9e', '#e8e2cc'] : c.kind === 'french' ? ['#e8e2cc', '#c9a24a'] : ['#b3261e', '#e8e2cc'];
    f.items.push({ y: by, draw: () => flag(f, bx, by, 118, cloth, british) });
    for (const [k, x, y] of [[0, ox, oy], [1, dx, dy]] as const) {
      shadow(f.g, x, y);
      f.folk.push({ x, y });
      this.soldier(f, c, 90 + k, x, y, c.doing === 'march' || c.doing === 'charge' || c.doing === 'retreat', fx, fy, false);
      f.items.push({ y: y + 1, draw: () => (k ? drum(f.g, x, y) : sword(f.g, x, y, c.doing === 'charge' || c.doing === 'fight')) });
    }
  }

  private soldier(f: Frame, c: Company, i: number, X: number, Y: number, moving: boolean, fx: number, fy: number, fired: boolean): void {
    const who = sheetOf(c), dir = facing(fx, fy), since = c.sinceShot - hash(c.id, i, 4) * 0.3;
    let row = dir.row, mirror = dir.mirror, col = 0, bob = 0;
    const phase = Math.floor(f.time * 6.5 + hash(c.id, i, 5) * 4) % 4;
    const points = (table: Record<string, string>) => { if (Math.abs(dir.sx) > 0.15) mirror = (dir.sx > 0) !== (table[who]![row] === 'R'); };
    if (c.doing === 'charge' && moving) { col = 6; points(f.art.charge); bob = Math.abs(Math.sin(f.time * 11 + i)) * 4; }
    else if (moving) col = WALK[phase]!;
    else if (c.doing === 'burn') { col = hash(c.id, i, Math.floor(f.time * 2)) < 0.5 ? 6 : 0; if (col === 6) points(f.art.charge); }
    else if ((since < 0.8 && since >= -0.3) || (c.doing === 'fight' && since > 3.8 && c.kind !== 'gun')) {
      col = 4;
      // the front views aim sideways, so only the side and back-quarter pictures are used
      row = dir.sy < -0.45 * Math.abs(dir.sx) ? 3 : 2;
      mirror = (Math.abs(dir.sx) < 0.15 ? hash(c.id, i) < 0.5 : dir.sx > 0) !== (f.art.aim[who]![row] === 'R');
    } else if (since < 3.8 && c.loaded < 1 && c.kind !== 'gun') col = 5;
    const s = f.art.get(`${who}_${row}_${col}`);
    // a little larger than life, so that a line of men reads on a telephone
    const size = (BUILD[c.kind] ?? 1) * (i === 90 ? 1.22 : 1.1);
    f.items.push({ y: Y, draw: () => put(f.g, s, X, Y - bob, size, mirror) });
    if (f.game.night) f.rims.push({ s, x: X, y: Y - bob, k: size, mirror });
    if (fired && c.kind !== 'gun') {
      const d = Math.hypot(dir.sx, dir.sy) || 1;
      f.fx.muzzle(X + (dir.sx / d) * 34, Y + (dir.sy / d) * 22 - 40, dir.sx / d, dir.sy / d, hash(c.id, i, 7) * 0.4);
    }
  }

  /** a man goes down: from somewhere in his company's ranks, not all from its middle */
  fall(x: number, y: number, kind: TroopKind, fx: number, fy: number, born: number): void {
    const seed = hash(this.corpses.length, Math.floor(born * 97), 3);
    this.corpses.push({ x: x + (hash(seed * 1e6, 1) - 0.5) * 2.2, y: y + (hash(seed * 1e6, 2) - 0.5) * 2.2, kind, fx, fy, born, seed });
    if (this.corpses.length > 120) this.corpses.shift();
  }

  drawCorpses(f: Frame): void {
    this.corpses = this.corpses.filter((c) => f.time - c.born < FALLEN);
    for (const c of this.corpses) {
      const X = wx(c.x, c.y), Y = wy(c.x, c.y), age = f.time - c.born;
      if (!f.seen(X - 80, Y - 100, X + 80, Y + 30)) continue;
      const dir = facing(c.fx, c.fy), who = SHEET[c.kind];
      f.g.globalAlpha = age > FALLEN - 5 ? (FALLEN - age) / 5 : 1;
      // first he reels and topples, then he lies (the bowmen have no painted fall, and stay as they toppled)
      if (age < 0.45 || who === 'massachusett') {
        const tilt = Math.min(1, (age / 0.45) ** 2) * (c.seed < 0.5 ? -1.45 : 1.45);
        f.g.save(); f.g.translate(X, Y); f.g.rotate(tilt); put(f.g, f.art.get(`${who}_${dir.row}_0`), 0, 0, 1.1); f.g.restore();
      } else put(f.g, f.art.get(`${who}_${dir.row}_7`), X, Y, 1.1, c.seed < 0.5);
      f.g.globalAlpha = 1;
    }
  }
}

const FALLEN = 60;
const DRILLED = new Set<TroopKind>(['militia', 'minutemen', 'continentals', 'french', 'regulars', 'grenadiers', 'marines']);
/** the Oneida of 1777 carried muskets; the town's gunners are its own men */
const sheetOf = (c: Company): string => (c.name === 'Oneida company' ? 'wabanaki' : c.kind === 'gun' && c.side === 'town' ? 'minuteman' : SHEET[c.kind]);

function drum(g: CanvasRenderingContext2D, x: number, y: number): void {
  const px = x + 9, py = y - 27;
  g.fillStyle = '#9c2f22'; g.fillRect(px - 9, py - 6, 18, 14);
  g.fillStyle = '#e9dfc4'; g.beginPath(); g.ellipse(px, py - 6, 9, 3.5, 0, 0, 7); g.fill();
  g.strokeStyle = '#2b1c0e'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(px - 9, py - 6); g.lineTo(px, py + 8); g.lineTo(px + 9, py - 6); g.moveTo(px - 4, py - 9); g.lineTo(px - 16, py - 20); g.moveTo(px + 4, py - 9); g.lineTo(px + 14, py - 22); g.stroke();
}
/** raised when the company is at it, pointed at the ground when not */
function sword(g: CanvasRenderingContext2D, x: number, y: number, raised: boolean): void {
  const hx = x + 14, hy = y - (raised ? 52 : 30);
  g.strokeStyle = '#2b1c0e'; g.lineWidth = 4.5; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + 12, raised ? hy - 26 : hy + 22); g.stroke();
  g.strokeStyle = '#e6edf2'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(hx, hy, 3.5, 0, 7); g.fill();
}

function pennant(f: Frame, x: number, y: number, tone: string): void {
  const g = f.g, top = y - 92, wave = f.still ? 0 : Math.sin(f.time * 5 + x * 0.05) * 3;
  g.strokeStyle = '#2b1c0e'; g.lineWidth = 3.5;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, top); g.stroke();
  g.fillStyle = tone; g.strokeStyle = 'rgba(20,10,5,0.8)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(x + 1, top);
  g.quadraticCurveTo(x + 16, top + 2 + wave, x + 34, top + 9 + wave * 0.6);
  g.quadraticCurveTo(x + 18, top + 12 - wave, x + 1, top + 21);
  g.closePath(); g.fill(); g.stroke();
}
