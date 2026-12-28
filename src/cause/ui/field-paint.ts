/** The painted field: the ground, both lines of men wing by wing, the fallen, the smoke and the walls. */
import { put, shade, sprite, type Coat } from '../../war/ui/paint';
import type { Battle, Game, Tactic, Wing } from '../types';

export type Side = 'us' | 'them';
type N = 0 | 1 | 2;
export const WINGS: N[] = [0, 1, 2];
const ROUND_MS = 2000;
/** soldiers drawn for the strongest wing at the start */
const MOST = 21;
/** which painting suits the ground in this season: the only winter painting is Boston in snow */
const painted = (ground: Battle['ground'], season: Game['season']): Battle['ground'] => {
  if (season === 'winter') return ground === 'town' || ground === 'summer' ? 'town' : ground;
  if (ground === 'town') return 'summer';
  return ground === 'road' && season !== 'autumn' ? 'spring' : ground;
};
/** the part of each painting that is kept in the middle of a narrow screen */
const MIDDLE: Record<Battle['ground'], number> = { road: .56, spring: .5, summer: .46, town: .46, hill: .52, fort: .4 };

/** what the screen is showing: the battle now, as it was while a round plays, and how far through it */
export interface Scene { s: Battle; season: Game['season']; was: Battle | null; t: number; clock: number; fleeing: boolean; still: boolean; el: HTMLElement; lanes: HTMLElement[] }

const images = new Map<Battle['ground'], HTMLImageElement>();
export function picture(ground: Battle['ground'], season: Game['season']) {
  const g = painted(ground, season);
  let img = images.get(g);
  if (!img) { img = new Image(); img.src = `${import.meta.env.BASE_URL}war/field-${g}.webp`; images.set(g, img); }
  return img;
}
const noise = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const total = (b: Battle, k: 'ours' | 'theirs' | 'oursAtFirst' | 'theirsAtFirst') => b.wings.reduce((n, w) => n + w[k], 0);
/** men down in one wing: the rules move a wing's starting count with the men, so this stays true after a shift */
const downIn = (b: Battle, i: N, side: Side) => {
  const w = b.wings[i]!;
  return Math.max(0, side === 'us' ? w.oursAtFirst - w.ours : w.theirsAtFirst - w.theirs);
};

export function draw(g: CanvasRenderingContext2D, W: number, H: number, { s, season, was, t, clock, fleeing, still, el, lanes }: Scene) {
  const img = picture(s.ground, season);
  const ground = painted(s.ground, season);
  if (img.complete && img.naturalWidth) {
    const k = Math.max(W / img.naturalWidth, H / img.naturalHeight), iw = img.naturalWidth * k;
    g.drawImage(img, Math.min(0, Math.max(W - iw, W / 2 - iw * MIDDLE[ground])), 0, iw, img.naturalHeight * k);
  } else { g.fillStyle = '#6f7040'; g.fillRect(0, 0, W, H); }
  if (season === 'winter' && ground !== 'town') {
    // no painting of this ground in snow: drain the green and lay a pale snow over it
    g.save();
    g.globalCompositeOperation = 'saturation'; g.fillStyle = 'rgba(128,128,128,.85)'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(170,188,210,.55)'; g.fillRect(0, 0, W, H);
    g.restore();
  }
  const root = el.getBoundingClientRect();
  const p = was ? clamp(t / ROUND_MS) : 1;
  // a third of the larger army: it does not change when men move between wings
  const biggest = Math.max(1, total(s, 'oursAtFirst'), total(s, 'theirsAtFirst')) / 3;
  const count = (men: number) => (men > 0 ? Math.max(3, Math.min(MOST + 6, Math.round((MOST * men) / biggest))) : 0);
  const smoke: [number, number, number, number][] = [], flashes: [number, number][] = [];

  for (const i of WINGS) {
    const body = lanes[i]!.lastElementChild;
    if (!body) continue;
    const box = body.getBoundingClientRect();
    const top = box.top - root.top, foot = box.bottom - root.top;
    const tall = Math.max(30, Math.min(56, (foot - top) * .36));
    const now = s.wings[i], then = (was ?? s).wings[i];
    const things: { y: number; draw(): void }[] = [];

    for (const side of ['us', 'them'] as const) {
      const coat: Coat = side === 'us' ? 'militia' : 'regular';
      const dir = side === 'us' ? 1 : -1;
      const men = (w: Wing) => (side === 'us' ? w.ours : w.theirs);
      const broke = now.broken === side;
      const gaveUp = fleeing && side === 'us';
      const flee = broke && then.broken !== side ? clamp((p - .62) / .38) : broke ? 1 : gaveUp ? (was ? clamp(p / .8) : 1) : 0;
      const before = count(men(then)), after = count(men(now));
      const falls = was !== null && s.round !== was.round && now.fell[side === 'us' ? 0 : 1] > 0;
      const moment = (j: number) => .48 + noise(j, i + dir) * .26;
      // the line as it was, until the round has thinned or swelled it
      const n = was && p < .75 ? Math.max(before, after) : after;
      const order: Tactic = was ? (side === 'us' ? now.order : then.plan) : 'hold';
      const acts = was !== null && !fleeing && then.broken === null && men(then) > 0;
      const charging = acts && order === 'charge';
      const bothCharge = now.order === 'charge' && then.plan === 'charge';

      const gone = downIn(s, i, side), goneBefore = was ? downIn(was, i, side) : gone;
      const bodies = gone > 0 ? Math.min(MOST, Math.max(1, Math.round((MOST * gone) / biggest))) : 0;
      const bodiesBefore = goneBefore > 0 ? Math.min(bodies, Math.max(1, Math.round((MOST * goneBefore) / biggest))) : 0;
      for (let j = 0; j < bodies; j++) {
        if (j >= bodiesBefore && p < moment(j)) continue;
        const bx = W / 2 - dir * W * (.085 + noise(j, i * 7 + dir + 3) * .26), by = foot - 3 - noise(i * 5 + dir + 2, j) * tall * .8;
        things.push({ y: top, draw: () => {
          const sp = sprite(`${coat}_2_7`);
          if (!sp) return;
          const k = (tall * .9) / (sprite(`${coat}_2_0`)!.h / sprite(`${coat}_2_0`)!.d);
          shade(g, bx, by, 15 * k, 5 * k);
          put(g, sp, bx, by, k, side === 'us');
        } });
      }

      if (flee >= 1) continue;
      const files = Math.max(6, Math.ceil(n / 3));
      for (let j = 0; j < n; j++) {
        // the first are those who stay; the rest of a thinned line drop out of it
        const leaving = was !== null && j >= after;
        if (leaving && falls && p >= moment(j)) continue;
        const rank = j % 3, file = Math.floor(j / 3);
        const depth = .9 + (2 - rank) * .06;
        let x = W / 2 - dir * (W * .125 + ((file + rank * .34) / files) * W * .33 + (noise(j, i) - .5) * 4);
        let y = foot - 4 - (2 - rank) * tall * .24 - (noise(i, j) - .5) * 4;
        let frame = 0, back = false;
        if (charging) {
          const go = p < .62 ? clamp((p - .08) / .34) : 1 - clamp((p - .72) / .26);
          x += dir * go * W * (bothCharge ? .1 : .15);
          back = p >= .72;
          if (go > 0) frame = back || p < .42 ? [1, 2, 3, 2][(Math.floor(t / 110) + j) % 4]! : 6;
        }
        if (flee > 0) {
          const go = clamp(flee * 1.3 - noise(j, 4) * .3);
          x -= dir * go * W * .62;
          y += (noise(j, 9) - .5) * go * 14;
          back = go > 0;
          if (go > 0) frame = [1, 2, 3, 2][(Math.floor(t / 100) + j) % 4]!;
        }
        const fireAt = (side === 'us' ? .08 : .18) + (file / files) * .2 + noise(j, 5) * .06;
        const firing = acts && order === 'volley' && flee === 0 && p > fireAt - .05 && p < fireAt + .16;
        if (firing) frame = 4;
        const idle = frame === 0 && !still;
        if (idle) x += Math.sin(clock / 700 + j * 2.4 + i) * .7;
        // those who hold level their muskets at a charge
        const charged = side === 'us' ? then.plan === 'charge' : now.order === 'charge';
        if (acts && order === 'hold' && charged && rank === 0 && p > .3 && p < .7) frame = 4;
        const fx = x, fy = y, f = frame, turned = back;
        things.push({ y: fy, draw: () => {
          const sp = sprite(`${coat}_2_${f}`), stood = sprite(`${coat}_2_0`);
          if (!sp || !stood) return;
          const k = (tall * depth) / (stood.h / stood.d);
          const right = turned ? dir < 0 : dir > 0;
          shade(g, fx, fy, 10 * k, 3.6 * k);
          put(g, sp, fx, fy, k, f === 4 && coat === 'militia' ? !right : right);
          if (!firing || p < fireAt) return;
          const mx = fx + dir * (Math.max(sp.ax, sp.w - sp.ax) / sp.d) * k, my = fy - ((sp.ay - sp.h * .18) / sp.d) * k;
          if (p < fireAt + .06) flashes.push([mx + dir * 3, my]);
          if (j % 2 === 0) smoke.push([mx + dir * (4 + (p - fireAt) * 50), my - (p - fireAt) * 20, 6 + (p - fireAt) * 34, .75 * (1 - (p - fireAt))]);
        } });
      }

      // a wall shelters whoever defends
      if (now.cover >= .08 && (s.attacker === 'us') === (side === 'them') && !broke) {
        things.push({ y: foot, draw: () => wall(g, W / 2 - dir * W * .11, foot - tall * .8, W / 2 - dir * W * .08, foot - 2, 3.5 + now.cover * 6, i + dir * 3) });
      }
    }
    things.sort((m, n) => m.y - n.y);
    for (const thing of things) thing.draw();
  }
  for (const [x, y, r, a] of smoke) {
    if (a <= 0) continue;
    const puff = g.createRadialGradient(x, y, 0, x, y, r);
    puff.addColorStop(0, `rgba(242,238,228,${a})`); puff.addColorStop(1, 'rgba(242,238,228,0)');
    g.fillStyle = puff; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  for (const [x, y] of flashes) {
    const glow = g.createRadialGradient(x, y, 0, x, y, 9);
    glow.addColorStop(0, '#fff6d0'); glow.addColorStop(.35, 'rgba(255,170,60,.85)'); glow.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = glow; g.beginPath(); g.ellipse(x, y, 9, 5, 0, 0, 7); g.fill();
  }
}
/** a low field wall of weathered stones in front of a line, the lower course first */
function wall(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, r: number, seed: number) {
  for (const [course, count] of [[0, 9], [1, 8]] as const) {
    for (let j = 0; j < count; j++) {
      const q = (j + course * .5) / 8.5, big = r * (.75 + noise(j, seed + course) * .5);
      const x = x0 + (x1 - x0) * q + (noise(j, seed) - .5) * 2, y = y0 + (y1 - y0) * q - course * r * .85;
      if (!course) { g.fillStyle = 'rgba(18,12,6,.45)'; g.beginPath(); g.ellipse(x + 3, y + 2, big * 1.2, big * .6, 0, 0, 7); g.fill(); }
      const stone = g.createLinearGradient(x - big, y - big, x + big, y + big);
      stone.addColorStop(0, noise(seed, j) > .5 ? '#978d78' : '#786f5c'); stone.addColorStop(1, '#2e291f');
      g.fillStyle = stone;
      g.beginPath(); g.ellipse(x, y - big * .35, big, big * .7, (noise(j, seed + 5) - .5) * .7, 0, 7); g.fill();
    }
  }
}
