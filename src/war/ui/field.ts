/**
 * The battlefield: a painted ground, two lines of painted soldiers, and what the last round did to them.
 * Everything standing or fallen follows from the men left, so a reload shows the same field.
 */
import { h } from '../../ui/dom';
import type { Battle, Tactic } from '../types';
import type { Season } from './art';
import { loadPaint, put, shade, sheet, sprite, type Coat } from './paint';

const ROUND_MS = 2500;
/**
 * For each painted ground: x = what is kept in the middle, top = where the soldiers start (share of the field),
 * foot = the share of the picture shown, so the rocks and trees in the foreground stay below the men.
 */
const GROUND = {
  road: { x: .60, top: .46, foot: .77 }, spring: { x: .50, top: .48, foot: .80 }, summer: { x: .46, top: .44, foot: .80 },
  town: { x: .46, top: .41, foot: .79 }, hill: { x: .52, top: .49, foot: .88 }, fort: { x: .53, top: .46, foot: .82 },
};
/** each side stands in three short lines, one behind another, two men deep */
const LINES = 3;
type Ground = keyof typeof GROUND;
export const groundOf = (b: Battle, season: Season): Ground =>
  b.town === 'ticonderoga' ? 'fort'
    : /storm/i.test(b.title) ? (season === 'Winter' ? 'town' : 'summer')
      : /heights|hill/i.test(b.title) || b.town === 'charlestown' ? 'hill'
        : season === 'Spring' ? 'spring' : 'road';

const images = new Map<Ground, HTMLImageElement>();
const picture = (g: Ground) => {
  let img = images.get(g);
  if (!img) { img = new Image(); img.src = `./war/field-${g}.webp`; images.set(g, img); }
  return img;
};
const noise = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

export interface Field {
  el: HTMLElement;
  /** the state after an order, played from the one before; `tactic` null just shows it */
  update(b: Battle, tactic: Tactic | null): void;
  /** to the end of the round at once */
  finish(): void;
  dispose(): void;
}

export function createField(first: Battle, coat: Coat, season: Season): Field {
  const gr = groundOf(first, season), ground = GROUND[gr];
  const el = h('div', { class: 'w-field', role: 'img', 'data-ground': gr });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let b = structuredClone(first);
  let tactic: Tactic | null = null;
  let before = { us: first.us.men, them: first.them.men, dug: first.us.dug };
  let t = ROUND_MS, clock = 0, last = 0, raf = 0, W = 0, H = 0;
  let cv: HTMLCanvasElement | null = null;
  let g: CanvasRenderingContext2D;
  /** kept from the start of the battle, so that the lines only ever thin */
  const biggest = Math.max(first.us.start, first.them.start);
  const full = (side: 'us' | 'them') => Math.round(Math.min(60, Math.max(30, (60 * b[side].start) / biggest)));

  function size() {
    const w = el.clientWidth, hh = el.clientHeight;
    if (!w || !hh || (w === W && hh === H && cv)) return;
    W = w; H = hh;
    const s = sheet(W, H);
    cv = s.c; g = s.g;
    el.replaceChildren(cv);
  }

  /** where line `p` of a side runs: from nearer the enemy at the back to further off at the front, no two alike */
  function line(side: 'us' | 'them', p: number) {
    const k = side === 'us' ? 3 : 8;
    const top = H * ground.top, band = (H - 6 - top) / LINES;
    return {
      y0: top + p * band + 8 + noise(p, k) * band * .16, y1: top + (p + .86) * band + noise(p, k + 1) * band * .1,
      x0: W * (.105 + noise(p, k + 2) * .07), x1: W * (.33 + noise(p, k + 3) * .08),
    };
  }
  const depthAt = (y: number) => .84 + .3 * ((y - H * ground.top) / (H * (1 - ground.top)));
  /** where man `i` of a side stands */
  function place(side: 'us' | 'them', i: number) {
    const k = side === 'us' ? 1 : 2;
    const p = i % LINES, j = Math.floor(i / LINES), rank = j % 2, files = Math.ceil(Math.ceil(full(side) / LINES) / 2);
    let t = (Math.floor(j / 2) + rank * .5 + (noise(i, k + 20) - .5) * .5) / Math.max(1, files - .5);
    // a gap where one company ends and the next begins
    if (t > .35 + noise(p, k + 30) * .3) t += .07;
    const l = line(side, p);
    const y = l.y0 + Math.min(1, t) * (l.y1 - l.y0) + (noise(i, k) - .5) * 9;
    const out = l.x0 + t * (l.x1 - l.x0) + rank * W * .08 + (noise(i, k + 10) - .5) * W * .035;
    return { x: side === 'us' ? W * .5 - out : W * .5 + out, y, depth: depthAt(y) };
  }
  /** men down for so many lost: any loss at all shows */
  const fallen = (side: 'us' | 'them', men: number) => {
    const lost = b[side].start - men;
    return lost > 0 ? Math.min(full(side) - (men > 0 ? 1 : 0), Math.max(2, Math.ceil((full(side) * lost) / b[side].start))) : 0;
  };

  function draw() {
    size();
    if (!cv) return;
    const img = picture(gr);
    if (img.complete && img.naturalWidth) {
      const k = Math.max(W / img.naturalWidth, H / (img.naturalHeight * ground.foot)), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
      g.drawImage(img, Math.min(0, Math.max(W - iw, W / 2 - iw * ground.x)), H - ih * ground.foot, iw, ih);
    } else { g.fillStyle = '#6f7040'; g.fillRect(0, 0, W, H); }
    const p = Math.min(1, t / ROUND_MS);
    const scale = Math.max(.56, Math.min(.82, H / 640));
    const things: { y: number; draw(): void }[] = [];
    const smoke: [number, number, number, number][] = [];
    const flashes: [number, number][] = [];
    for (const side of ['us', 'them'] as const) {
      const who: Coat = side === 'us' ? coat : 'regular';
      const dir = side === 'us' ? 1 : -1;
      const was = fallen(side, before[side]), now = fallen(side, b[side].men);
      // those who fall do so from all along the line, always in the same order
      const order = Array.from({ length: full(side) }, (_, i) => i).sort((a, c) => noise(a, side === 'us' ? 7 : 9) - noise(c, side === 'us' ? 7 : 9));
      const gone = new Set(order.slice(0, now));
      const dying = new Set(order.slice(was, now));
      const charging = tactic === 'charge' && side === 'us';
      const leaving = tactic === 'back' && side === 'us';
      for (let i = 0; i < full(side); i++) {
        const at = place(side, i);
        const fallsAt = charging || tactic === 'charge' ? .4 + noise(i, 3) * .2 : .42 + noise(i, 3) * .3;
        const down = gone.has(i) && (!dying.has(i) || p >= fallsAt);
        let x = at.x, frame = 0, row = 2, moving = false, back = false;
        if (!down && charging) {
          // over and back again
          const run = p < .45 ? p / .45 : p < .55 ? 1 : Math.max(0, 1 - (p - .55) / .4);
          x += dir * W * .4 * run;
          moving = p < .95 && (p < .45 || p >= .55);
          back = p >= .55;
          if (p < .55) frame = 6;
        }
        if (!down && leaving) {
          const go = Math.max(0, Math.min(1, (p - noise(i, 4) * .2) / .7));
          x -= dir * W * .62 * go;
          moving = go > 0 && go < 1; back = go > 0;
        }
        if (moving && frame !== 6) frame = [1, 2, 3, 2][(Math.floor(t / 120) + i) % 4];
        if (moving && frame === 6 && back) frame = [1, 2, 3, 2][(Math.floor(t / 120) + i) % 4];
        // the volley ripples down the line
        const fireAt = (side === 'us' ? .06 : .14) + (at.y / H) * .22 + noise(i, 5) * .05;
        const firing = !down && !moving && !back && tactic !== null && tactic !== 'back' && !charging && p > fireAt - .06 && p < fireAt + .2;
        if (firing) frame = 4;
        // nobody stands quite still
        const idle = !down && !moving && frame === 0 && !reduced.matches;
        if (idle) x += Math.sin(clock / 700 + i * 2.4) * .9;
        const lift = idle && Math.sin(clock / 430 + i * 5.1) > .93 ? 1.5 : 0;
        const k = scale * at.depth;
        // the sheets' side pictures look left, but for the militia taking aim
        const toRight = back ? dir < 0 : dir > 0;
        const mirror = frame === 4 && who === 'militia' ? !toRight : toRight;
        if (down) {
          // forward of the line, in the open, where the eye finds him
          const fx = at.x + dir * (16 + noise(i, 6) * 26) * k, fy = at.y + 4 + noise(i, 8) * 7;
          things.push({ y: at.y - 14, draw: () => {
            const s = sprite(`${who}_${row}_7`);
            if (!s) return;
            g.fillStyle = 'rgba(14,6,2,.5)'; g.beginPath(); g.ellipse(fx, fy + 2, 30 * k, 10 * k, 0, 0, 7); g.fill();
            put(g, s, fx, fy, k * 1.18, side === 'us');
          } });
        } else {
          if (leaving && (x < -20 || x > W + 20)) continue;
          things.push({ y: at.y, draw: () => {
            const s = sprite(`${who}_${row}_${frame}`);
            if (!s) return;
            shade(g, x, at.y, 11 * k, 4 * k);
            put(g, s, x, at.y - lift, k, mirror);
            if (!firing) return;
            // at the muzzle: the far end of the picture, a little under its top
            const mx = x + dir * (Math.max(s.ax, s.w - s.ax) / s.d) * k, my = at.y - ((s.ay - s.h * .18) / s.d) * k;
            if (p > fireAt && p < fireAt + .06) flashes.push([mx + dir * 3, my]);
            if (p > fireAt && i % 2 === 0) smoke.push([mx + dir * (5 + (p - fireAt) * 34) * scale, my - (p - fireAt) * 14, 5 + (p - fireAt) * 30, .75 * (1 - (p - fireAt))]);
          } });
        }
      }
      // the smoke of a volley hangs between the lines, drifting and thinning
      if (tactic !== null && tactic !== 'back' && (side === 'them' || tactic === 'volley') && t > ROUND_MS * .3) {
        const age = t - ROUND_MS * .3, a = .48 * Math.min(1, age / 500) * Math.max(0, 1 - age / 11000);
        for (let n = 0; n < LINES && a > 0; n++) {
          const l = line(side, n);
          for (let j = 0; j < 6; j++) {
            const q = (j + noise(j, n + 40)) / 6, out = l.x0 + q * (l.x1 - l.x0) - W * .075 - noise(n, j) * W * .03;
            smoke.push([W * .5 - dir * out + dir * (age / 400) + Math.sin(age / 900 + j) * 3, l.y0 + q * (l.y1 - l.y0) - 34 * scale - age / 500, (16 + noise(j, n) * 12 + age / 450) * scale, a]);
          }
        }
      }
      // our officer rides behind the line
      if (side === 'us') {
        const flee = leaving ? Math.max(0, Math.min(1, (p - .25) / .7)) : 0;
        const rx = W * .075 - flee * W * .4, ry = H * ground.top + (H * (1 - ground.top)) * .36, k = scale * depthAt(ry);
        things.push({ y: ry, draw: () => {
          const s = sprite(`rider_2_${flee > 0 && flee < 1 ? [1, 2, 3, 2][Math.floor(t / 120) % 4] : 0}`);
          if (!s) return;
          shade(g, rx, ry, 24 * k, 7 * k);
          put(g, s, rx, ry - (reduced.matches ? 0 : Math.abs(Math.sin(clock / 640)) * 1.2), k * .92, !flee);
        } });
      }
      if (b[side].dug) {
        const rise = tactic === 'dig' && side === 'us' && !before.dug ? Math.min(1, p / .35) : 1;
        for (let n = 0; n < LINES; n++) {
          const l = line(side, n);
          things.push({ y: l.y1 + 2, draw: () => bank(W * .5 - dir * (l.x0 - W * .045), l.y0 + 4, W * .5 - dir * (l.x1 - W * .05), l.y1 + 6, 11 * rise, n + (dir > 0 ? 0 : 5)) });
        }
      }
    }
    things.sort((m, n) => m.y - n.y);
    for (const thing of things) thing.draw();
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
    el.dataset.playing = String(t < ROUND_MS);
  }
  /** fresh earth thrown up in front of a line: clods heaped unevenly, lit from above */
  function bank(x0: number, y0: number, x1: number, y1: number, r: number, seed: number) {
    if (r <= 0) return;
    const n = 30;
    for (let i = 0; i < n; i++) {
      const t = (i + noise(seed, i) * .8) / n, big = r * (.45 + noise(i, seed) * .55) * Math.min(1, 4 * Math.min(t, 1 - t) + .35);
      const x = x0 + (x1 - x0) * t + (noise(i, seed + 2) - .5) * r * .7, y = y0 + (y1 - y0) * t + (noise(seed + 3, i) - .5) * r * .5;
      g.fillStyle = 'rgba(20,12,4,.4)';
      g.beginPath(); g.ellipse(x + big * .3, y + big * .25, big * 1.05, big * .42, 0, 0, 7); g.fill();
      const clod = g.createLinearGradient(x, y - big * .8, x, y + big * .3);
      clod.addColorStop(0, i % 3 ? '#8a6a41' : '#9d7f55'); clod.addColorStop(1, '#3b2814');
      g.fillStyle = clod;
      g.beginPath(); g.moveTo(x - big, y + big * .2);
      g.quadraticCurveTo(x - big * .7, y - big * (.4 + noise(i, 13) * .5), x - big * .1, y - big * (.45 + noise(i, 17) * .45));
      g.quadraticCurveTo(x + big * .8, y - big * .5, x + big, y + big * .2);
      g.closePath(); g.fill();
    }
  }

  /** the round runs at full speed; after it the men and the smoke only stir */
  function tick(now: number) {
    raf = 0;
    if (!el.isConnected) return;
    const dt = Math.min(100, last ? now - last : 16);
    const busy = t < ROUND_MS;
    const img = picture(gr);
    const ready = !!cv && img.complete && !!sprite('regular_2_0') && !!sprite(`${coat}_2_0`) && !!sprite('rider_2_0');
    if (busy || !ready || dt >= 90 || !last) {
      last = now;
      t += dt;
      clock += dt;
      try { draw(); } catch (e) { console.error(e); t = ROUND_MS; }
    }
    if (t < ROUND_MS || !ready || !reduced.matches) raf = requestAnimationFrame(tick);
  }
  const run = () => { last = 0; if (!raf) raf = requestAnimationFrame(tick); };
  void loadPaint();
  const watch = new ResizeObserver(() => run());
  watch.observe(el);
  el.addEventListener('click', () => { if (t < ROUND_MS) t = ROUND_MS; run(); });
  run();

  return {
    el,
    update(next, order) {
      if (next === b && order === null) { run(); return; }
      before = { us: b.us.men, them: b.them.men, dug: b.us.dug };
      // the rules change the battle in place, so keep our own copy of what we have shown
      b = structuredClone(next);
      tactic = order;
      t = order && !reduced.matches ? 0 : ROUND_MS;
      el.setAttribute('aria-label', `${b.us.men} of yours against ${b.them.men}`);
      run();
    },
    finish() { t = Math.max(t, ROUND_MS); run(); },
    dispose() { watch.disconnect(); cancelAnimationFrame(raf); },
  };
}
