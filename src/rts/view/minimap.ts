import { atEase } from './companies';
import type { Game, Terrain } from '../types';
import type { Camera } from './camera';
import { MAP, canvas, context, tileAt } from './math';

const TONE: Record<Terrain, [number, number, number]> = {
  hill: [150, 128, 74], marsh: [84, 104, 70], ford: [134, 150, 122],
  grass: [124, 134, 62], dirt: [168, 136, 86], forest: [46, 70, 36], shore: [146, 132, 104], water: [34, 62, 88], stream: [66, 112, 136], bridge: [130, 98, 62],
};

/** The corner map: the same diamond as the big one. Kept as a picture and remade a few times a second. */
export class Minimap {
  private land = canvas(1, 1);
  private kept = canvas(1, 1);
  private made = -Infinity;
  private seed = NaN;

  private redraw(game: Game, W: number, H: number): void {
    if (this.land.width !== MAP) { this.land.width = MAP; this.land.height = MAP; }
    const gl = context(this.land), img = gl.createImageData(MAP, MAP), d = img.data;
    for (let i = 0; i < MAP * MAP; i++) {
      const seen = game.seen[i] ?? 0;
      // unexplored ground is the colour of the chart
      const c = seen === 0 ? [150, 128, 90] : TONE[game.terrain[i]!], k = seen === 1 ? 0.78 : 1;
      d[i * 4] = c[0]! * k; d[i * 4 + 1] = c[1]! * k; d[i * 4 + 2] = c[2]! * k; d[i * 4 + 3] = 255;
    }
    gl.putImageData(img, 0, 0);
    this.kept.width = W; this.kept.height = H;
    const g = context(this.kept);
    this.project(g, W, H);
    g.imageSmoothingEnabled = false;
    g.drawImage(this.land, 0, 0);
    // marks keep their size on screen however large the map
    const u = MAP / 48;
    const dot = (x: number, y: number, r: number, fill: string) => { g.fillStyle = fill; g.fillRect(x - r * u, y - r * u, r * 2 * u, r * 2 * u); };
    for (const p of game.ring?.pieces ?? []) dot(p.x, p.y, 0.45, '#6e4a22');
    for (const b of game.buildings) {
      g.fillStyle = b.ruin ? '#3a3430' : b.fire > 0 ? '#ff7a2a' : '#e8e0c8';
      const grow = (b.size * (u - 1)) / 4;
      g.fillRect(b.x + 0.15 - grow, b.y + 0.15 - grow, b.size - 0.3 + grow * 2, b.size - 0.3 + grow * 2);
    }
    const HOLD = { town: '#3f8cff', british: '#ff3b2a', french: '#f0ead2', nation: '#d99a3c', none: '#8a7a5a' };
    for (const p of game.places ?? []) if (p.known) { dot(p.x, p.y, 1.7, '#1a120a'); dot(p.x, p.y, 1.2, HOLD[p.holder]); }
    for (const c of game.carts ?? []) if (c.side === 'town') dot(c.x, c.y, 0.7, '#ffe9a8');
    for (const v of game.villagers) if (v.pose !== 'inside') dot(v.x, v.y, 0.55, '#6fb6ff');
    for (const c of game.companies) if (c.men > 0 && (c.side === 'town' || tileAt(game.seen, c.x, c.y) === 2)) {
      dot(c.x, c.y, 1.3, '#1a120a'); dot(c.x, c.y, 0.95, c.side === 'town' ? '#3f8cff' : atEase(c, game.age) ? '#c8b98a' : '#ff3b2a');
    }
    for (const s of game.ships) dot(s.x, s.y, s.kind === 'sloopofwar' || s.kind === 'frigate' ? 1.4 : 0.8, s.side === 'town' ? '#d8d2bc' : '#ff3b2a');
  }

  /** tiles to the picture: x runs to the lower right, y to the lower left */
  private project(g: CanvasRenderingContext2D, W: number, H: number): void {
    const k = 2 * MAP;
    g.setTransform(W / k, H / k, -W / k, H / k, W / 2, 0);
  }

  draw(game: Game, target: HTMLCanvasElement, cam: Camera): void {
    const now = performance.now(), W = target.width, H = target.height;
    if (now - this.made > 250 || this.kept.width !== W || this.kept.height !== H || this.seed !== game.seed) {
      this.made = now; this.seed = game.seed;
      this.redraw(game, W, H);
    }
    const g = context(target);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.drawImage(this.kept, 0, 0);
    this.project(g, W, H);
    const a = game.attack, u = MAP / 48;
    if (a && a.at <= a.warn) {
      g.fillStyle = Math.floor(now / 400) % 2 ? '#ff3b2a' : '#ffd45e';
      g.beginPath(); g.arc(Math.max(2, Math.min(MAP - 2, a.from.x)), Math.max(2, Math.min(MAP - 2, a.from.y)), 2 * u, 0, 7); g.fill();
    }
    const corners = [cam.toTile(0, cam.top), cam.toTile(cam.W, cam.top), cam.toTile(cam.W, cam.H - cam.bottom), cam.toTile(0, cam.H - cam.bottom)];
    g.strokeStyle = '#fff3d0'; g.lineWidth = 0.8 * u;
    g.beginPath(); corners.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.stroke();
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
}
