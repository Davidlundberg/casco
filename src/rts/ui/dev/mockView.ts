/** Dev only: flat diamonds and boxes, the same camera sums as a real picture. */
import { chart } from '../../view/chart';
import { MAP, type CreateView, type Game, type P, type Target, type ViewState } from '../../types';

export const createView: CreateView = (canvas) => {
  const c = canvas.getContext('2d')!;
  let w = 1, h = 1, zoom = 1, top = 0, bottom = 0;
  const cam = { x: 112, y: 92 };
  const toScreen = (p: P) => ({ x: w / 2 + ((p.x - p.y) - (cam.x - cam.y)) * 24 * zoom, y: (h + top - bottom) / 2 + ((p.x + p.y) - (cam.x + cam.y)) * 12 * zoom });
  const toTile = (sx: number, sy: number) => {
    const a = (sx - w / 2) / (24 * zoom) + (cam.x - cam.y), b = (sy - (h + top - bottom) / 2) / (12 * zoom) + (cam.x + cam.y);
    return { x: (a + b) / 2, y: (b - a) / 2 };
  };
  const diamond = (x: number, y: number, s: number, fill: string) => {
    const pts = [[x, y], [x + s, y], [x + s, y + s], [x, y + s]].map(([a, b]) => toScreen({ x: a, y: b }));
    c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); c.fillStyle = fill; c.fill();
  };
  const dot = (p: P, r: number, fill: string) => { const s = toScreen(p); c.beginPath(); c.arc(s.x, s.y, r * zoom, 0, 7); c.fillStyle = fill; c.fill(); };
  return {
    async load(onProgress) { onProgress(1); },
    resize(cw, ch) { w = cw; h = ch; const d = Math.min(2, devicePixelRatio); canvas.width = cw * d; canvas.height = ch * d; c.setTransform(d, 0, 0, d, 0, 0); },
    insets(t, b) { top = t; bottom = b; },
    render(g: Game, _dt: number, ui: ViewState) {
      c.fillStyle = '#2b3c4a'; c.fillRect(0, 0, w, h);
      diamond(0, 0, MAP, '#5d7337');
      const hq = g.home;
      for (const b of g.buildings) diamond(b.x, b.y, b.size, b.built < 1 ? '#a08a5c' : '#8a5a34');
      if (g.ring) { c.strokeStyle = '#3a2410'; c.lineWidth = 5; const p = [[hq.x - 5, hq.y - 5], [hq.x + 5, hq.y - 5], [hq.x + 5, hq.y + 5], [hq.x - 5, hq.y + 5]].map(([x, y]) => toScreen({ x, y })); c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath(); c.stroke(); }
      for (const r of g.res) dot(r, 9, r.kind === 'berries' ? '#a3364a' : '#24421f');
      for (const v of g.villagers) dot(v, 7, '#f0d9a8');
      for (const k of g.companies) dot(k, 12, k.side === 'town' ? '#31508c' : '#b0301c');
      if (ui.ghost) diamond(ui.ghost.type === 'stockade' ? hq.x - 5 : ui.ghost.x, ui.ghost.type === 'stockade' ? hq.y - 5 : ui.ghost.y, ui.ghost.type === 'stockade' ? 10 : 3, ui.ghost.ok ? 'rgba(120,255,120,.45)' : 'rgba(255,80,60,.55)');
      for (const m of ui.marks) dot(m.p, 6 + m.age * 10, 'rgba(255,235,150,.5)');
      if (ui.beckon) dot(ui.beckon, 30, 'rgba(255,220,90,.35)');
      const s = ui.selected;
      if (s && s.kind !== 'ground' && s.kind !== 'ring' && s.kind !== 'place') {
        const t = s.kind === 'building' ? g.buildings.find((x) => x.id === s.id) : s.kind === 'villager' ? g.villagers.find((x) => x.id === s.id) : g.companies.find((x) => x.id === s.id);
        if (t) dot(s.kind === 'building' ? { x: t.x + 1, y: t.y + 1 } : t, 16, 'rgba(255,255,255,.35)');
      }
    },
    look(p, z) { cam.x = p.x; cam.y = p.y; if (z) zoom = z; },
    pan(dx, dy) { const a = dx / (24 * zoom), b = dy / (12 * zoom); cam.x -= (a + b) / 2; cam.y -= (b - a) / 2; },
    zoomAt(f) { zoom = Math.min(2.4, Math.max(0.55, zoom * f)); },
    toScreen, toTile,
    pick(g, x, y): Target {
      const near = <T extends { id: number; x: number; y: number }>(list: T[]) => list.map((t) => ({ t, d: Math.hypot(toScreen(t).x - x, toScreen(t).y - y) })).filter((o) => o.d < 28).sort((a, b) => a.d - b.d)[0]?.t;
      const k = near(g.companies); if (k) return { kind: 'company', id: k.id };
      const v = near(g.villagers); if (v) return { kind: 'villager', id: v.id };
      const t = toTile(x, y);
      const b = g.buildings.find((b) => t.x >= b.x && t.x <= b.x + b.size && t.y >= b.y && t.y <= b.y + b.size); if (b) return { kind: 'building', id: b.id };
      const place = g.places.find((q) => Math.hypot(toScreen(q).x - x, toScreen(q).y - y) < 40); if (place) return { kind: 'place', id: place.id };
      const r = near(g.res); if (r) return { kind: 'res', id: r.id };
      return { kind: 'ground', ...t };
    },
    minimap(g, mc) {
      const m = mc.getContext('2d')!;
      const at = (p: P) => [((p.x - p.y) / (2 * MAP) + 0.5) * mc.width, ((p.x + p.y) / (2 * MAP)) * mc.height] as const;
      m.fillStyle = '#31452a'; m.fillRect(0, 0, mc.width, mc.height);
      for (const b of g.buildings) { m.fillStyle = '#e0b35a'; m.fillRect(...at(b), 8, 8); }
      for (const v of g.villagers) { m.fillStyle = '#fff'; m.fillRect(...at(v), 4, 4); }
    },
    // the real parchment, so that the chart looks here as it will
    chart,
    portrait(cv, what) {
      const x = cv.getContext('2d')!;
      x.clearRect(0, 0, cv.width, cv.height);
      x.fillStyle = '#d9b77e'; x.fillRect(cv.width * 0.2, cv.height * 0.4, cv.width * 0.6, cv.height * 0.42);
      x.fillStyle = '#7b4a28'; x.beginPath(); x.moveTo(cv.width * 0.12, cv.height * 0.42); x.lineTo(cv.width / 2, cv.height * 0.12); x.lineTo(cv.width * 0.88, cv.height * 0.42); x.fill();
      x.fillStyle = '#1c1105'; x.font = `${cv.width / 5}px serif`; x.textAlign = 'center'; x.fillText(what.slice(0, 5), cv.width / 2, cv.height * 0.66);
    },
    dispose() { /* nothing held */ },
  };
};
