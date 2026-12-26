import { put } from './atlas';
import { GATE } from './mood';
import type { Building, ViewState } from '../types';
import { atEase, type Ranks } from './companies';
import { footprint, diamond } from './buildings';
import type { Frame } from './frame';
import { RADIUS } from './places';
import { SIZES } from './sizes';
import { mid, wx, wyl as wy } from './math';

export { SIZES };

function ring(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.strokeStyle = 'rgba(20,14,6,0.6)'; g.lineWidth = 6; g.beginPath(); g.ellipse(x, y, r, r * 0.5, 0, 0, 7); g.stroke();
  g.strokeStyle = '#ffe9a8'; g.lineWidth = 2.8; g.stroke();
}

/** On the ground, under whatever is selected. */
export function selection(f: Frame, ranks: Ranks): void {
  const sel = f.ui.selected, game = f.game, g = f.g;
  // where an open chapter wants something done: a gold ring that breathes, and a small pennant
  for (const m of game.marks ?? []) {
    if (m.done) continue;
    const X = wx(m.at.x, m.at.y), Y = wy(m.at.x, m.at.y), beat = f.still ? 0 : Math.sin(f.time * 3) * 4, tone = m.kind === 'danger' ? '#d8452e' : '#f2c14e';
    // a ring round a ship has to clear its hull
    const wide = m.id.startsWith('ship') ? 150 : m.kind === 'gun' ? 62 : 40;
    g.strokeStyle = 'rgba(30,18,6,0.6)'; g.lineWidth = 8; g.beginPath(); g.ellipse(X, Y, wide + beat, (wide + beat) / 2, 0, 0, 7); g.stroke();
    g.strokeStyle = tone; g.lineWidth = 4; g.stroke();
    if (m.kind === 'hide') {
      const barn = f.art.get('barn'), kegs = f.art.get('kegs');
      f.items.push({ y: Y - 2, draw: () => { put(g, barn, X - 30, Y - 14, 0.75); put(g, kegs, X + 34, Y + 6, 0.7); } });
    }
    // a place for a gun: kegs of powder waiting beside it
    if (m.kind === 'gun') { const kegs = f.art.get('kegs'); f.items.push({ y: Y - 2, draw: () => put(g, kegs, X - 52, Y - 8, 0.6) }); }
    f.items.push({ y: Y, draw: () => {
      g.strokeStyle = '#2b1c0e'; g.lineWidth = 4; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y - 70); g.stroke();
      g.fillStyle = tone; g.beginPath(); g.moveTo(X + 1, Y - 70); g.lineTo(X + 34, Y - 60); g.lineTo(X + 1, Y - 50); g.closePath(); g.fill(); g.stroke();
    } });
  }
  if (!sel || sel.kind === 'ground') return;
  if (sel.kind === 'ring') {
    for (const p of game.ring?.pieces ?? []) ring(g, wx(p.x, p.y), wy(p.x, p.y), 14);
    return;
  }
  if (sel.kind === 'building') {
    const b = game.buildings.find((x) => x.id === sel.id);
    if (!b) return;
    const p = footprint(b);
    diamond(g, p.cx, p.cy, p.hw + 4, p.hh + 2);
    g.strokeStyle = 'rgba(20,14,6,0.6)'; g.lineWidth = 7; g.stroke();
    g.strokeStyle = '#ffe9a8'; g.lineWidth = 3; g.stroke();
  } else if (sel.kind === 'villager') {
    const v = game.villagers.find((x) => x.id === sel.id);
    if (v) { const m = f.motion.at(v.id, v.x, v.y, 0); ring(g, wx(m.x, m.y), wy(m.x, m.y), 24); }
  } else if (sel.kind === 'company') {
    for (const m of ranks.of(sel.id)) ring(g, wx(m.x, m.y), wy(m.x, m.y), 19);
  } else if (sel.kind === 'ship') {
    const s = game.ships.find((x) => x.id === sel.id);
    if (s) ring(g, wx(s.x, s.y), wy(s.x, s.y), s.kind === 'sloopofwar' || s.kind === 'frigate' ? 170 : 90);
  } else if (sel.kind === 'cart') {
    const c = game.carts.find((x) => x.id === sel.id);
    if (c) { const m = f.motion.at(c.id, c.x, c.y, 0); ring(g, wx(m.x, m.y), wy(m.x, m.y), 80); }
  } else if (sel.kind === 'place') {
    const p = game.places.find((x) => x.id === sel.id);
    if (p) ring(g, wx(p.x, p.y), wy(p.x, p.y), RADIUS[p.id] * 62 || 120);
  } else {
    const r = game.res.find((x) => x.id === sel.id);
    if (r) ring(g, wx(mid(r.x), mid(r.y)), wy(mid(r.x), mid(r.y)), 34);
  }
}

/** Over everything, at a steady size on screen. */
export function markers(f: Frame, ranks: Ranks): void {
  const g = f.g, game = f.game, sel = f.ui.selected, cam = f.cam, s = cam.scale;
  const picked = (kind: string, id: number) => sel && sel.kind === kind && 'id' in sel && sel.id === id;
  const bar = (p: { x: number; y: number }, lift: number, w: number, share: number, tone?: string) => {
    const at = cam.toScreen(p), x = at.x - w / 2, y = at.y - lift * s;
    if (x > cam.W || x + w < 0 || y < 0 || y > cam.H) return;
    g.fillStyle = 'rgba(20,12,6,0.85)'; g.fillRect(x - 1.5, y - 1.5, w + 3, 7);
    g.fillStyle = '#4a3b2a'; g.fillRect(x, y, w, 4);
    g.fillStyle = tone ?? (share > 0.6 ? '#7ccb52' : share > 0.3 ? '#e2b13c' : '#dd4a36');
    g.fillRect(x, y, w * Math.max(0, Math.min(1, share)), 4);
  };
  for (const v of game.villagers) if (v.pose !== 'inside' && (v.hp < v.maxHp || picked('villager', v.id))) bar(v, 72, 26, v.hp / v.maxHp);
  const fort = game.places?.find((p) => p.id === 'ticonderoga');
  if (fort && fort.hp < fort.maxHp && fort.holder !== 'town') bar(GATE, 110, 90, fort.hp / fort.maxHp);
  for (const c of game.companies) {
    const men = ranks.of(c.id);
    if (!men.length || (c.men >= c.maxMen && !picked('company', c.id)) || (atEase(c, game.age) && !picked('company', c.id))) continue;
    bar(c, 112, 46, c.men / c.maxMen);
  }
  for (const b of game.buildings as Building[]) {
    const p = { x: b.x + b.size / 2, y: b.y + b.size / 2 }, lift = 60 + b.size * 62;
    if (b.built < 1 && !b.waiting && !b.ruin) bar(p, lift * 0.7, 48, b.built, '#e8c766');
    else if (b.upgrading !== undefined && !b.ruin) bar(p, lift, 52, b.upgrading, '#e8c766');
    else if (!b.ruin && (b.hp < b.maxHp || picked('building', b.id))) bar(p, lift, 52, b.hp / b.maxHp);
  }
  for (const sh of game.ships) if (sh.hp < sh.maxHp || picked('ship', sh.id)) bar(sh, sh.kind === 'sloopofwar' || sh.kind === 'frigate' ? 280 : sh.kind === 'brig' ? 230 : 90, 50, sh.hp / sh.maxHp);
  for (const p of game.places ?? []) if (p.maxHp > 0 && p.hp < p.maxHp && (p.known || p.holder === 'town')) bar(p, 260, 80, p.hp / p.maxHp);
  marks(f, f.ui.marks);
  if (f.ui.beckon) beckon(f, f.ui.beckon);
}

function marks(f: Frame, list: ViewState['marks']): void {
  const g = f.g;
  for (const m of list) {
    const at = f.cam.toScreen(m.p), t = Math.min(1, m.age / 0.9), r = 26 - t * 14;
    g.globalAlpha = 1 - t * t;
    g.strokeStyle = 'rgba(20,12,6,0.7)'; g.lineWidth = 5;
    g.beginPath(); g.ellipse(at.x, at.y, r, r * 0.5, 0, 0, 7); g.stroke();
    g.strokeStyle = m.tone === 'attack' ? '#ff6a4d' : m.tone === 'work' ? '#ffd86a' : '#f6f0da'; g.lineWidth = 2.5; g.stroke();
    g.globalAlpha = 1;
  }
}

function beckon(f: Frame, p: { x: number; y: number }): void {
  const g = f.g, at = f.cam.toScreen(p), t = f.still ? 0 : f.time + performance.now() / 1000, up = Math.abs(Math.sin(t * 3.4)) * 9, y = at.y - 34 - up;
  const r = 22 + (f.still ? 0 : (t % 1) * 12);
  g.strokeStyle = `rgba(255,222,120,${0.9 - (r - 22) / 16})`; g.lineWidth = 3;
  g.beginPath(); g.ellipse(at.x, at.y, r, r * 0.5, 0, 0, 7); g.stroke();
  g.fillStyle = '#ffd45e'; g.strokeStyle = '#3a2408'; g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(at.x, y + 18); g.lineTo(at.x - 14, y); g.lineTo(at.x - 6, y); g.lineTo(at.x - 6, y - 17);
  g.lineTo(at.x + 6, y - 17); g.lineTo(at.x + 6, y); g.lineTo(at.x + 14, y);
  g.closePath(); g.fill(); g.stroke();
}
