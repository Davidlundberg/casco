/** Companies of both sides: shooting, resolve, and everything the town's own companies do. */
import { MAP } from '../types';
import type { Can, Game, P, Side, TroopKind } from '../types';
import { rand } from './rng';
import { BUILDINGS, COMPANY, FIGHT, GUNS, TROOPS } from './balance';
import { trained } from './captains';
import { hardness } from './hard';
import { EDGE, flanked, melee, shelter } from './war';
import { goTo, grids, halt, openTile, tileRect, type Rect } from './path';
import { asG, centreOf, dist, threats, fx, has, mid, newId, note, townCompanies, working, type C, type G } from './state';

export function newCompany(g: G, side: Side, kind: TroopKind, at: P, men?: number): C {
  const t = TROOPS[kind];
  const n = men ?? t.men;
  const own = townCompanies(g).length;
  return {
    id: newId(g), side, kind, name: side === 'town' ? `${['First', 'Second', 'Third', 'Fourth'][own] ?? 'New'} company` : t.name,
    x: at.x, y: at.y, fx: 0, fy: side === 'town' ? -1 : 1, men: n, maxMen: n, resolve: 100, loaded: 1, volley: 0,
    doing: 'hold', goal: null, target: null, prey: null, path: [], sinceShot: 99,
    post: { x: at.x, y: at.y }, key: '', wait: 0, reform: 0, left: 0, burns: 0,
  };
}

/** where a company falls back to: the nearest garrison post, or the meeting house */
export function home(g: G, from: P): { rect: Rect; at: P } {
  const b = g.buildings.filter((q) => q.type === 'garrison' && working(q)).sort((a, q) => dist(from, mid(a)) - dist(from, mid(q)))[0] ?? centreOf(g);
  return { rect: { x0: b.x - 1, y0: b.y - 1, x1: b.x + b.size, y1: b.y + b.size }, at: mid(b) };
}

export function hurt(g: G, c: C, hits: number, shock = 1): void {
  if (c.men <= 0) return;
  const before = Math.ceil(c.men - 1e-9);
  c.men = Math.max(0, c.men - hits);
  let firm = 1 - (TROOPS[c.kind].firm ?? 0);
  if (c.side === 'town') {
    if (g.tech.includes('drill')) firm *= 0.8;
    // men fight steadier knowing their people are under cover
    if (g.bell) firm *= 0.7;
    if (has(g, 'liberty')) firm *= 0.75;
  }
  c.resolve = Math.max(0, c.resolve - hits * FIGHT.resolvePerHit * shock * firm);
  for (let i = Math.ceil(c.men - 1e-9); i < before; i++) {
    fx(g, { t: 'fall', x: c.x, y: c.y, kind: c.kind, fx: c.fx, fy: c.fy });
    if (c.side === 'foe') g.stats.foes++; else g.stats.fallen++;
  }
}

/** no two discharges do the same harm: it can go anywhere from a fifth of the usual to nearly double */
const luck = (g: G) => 0.2 + 1.6 * rand(g);
/** below this resolve men shoot wild */
const WAVERING = 50;

/** how good a company is today: drawn when it first needs it */
const mettle = (g: G, c: C) => (g.x.war.flags[`mettle${c.id}`] ??= 1 + (rand(g) * 2 - 1) * EDGE.mettle);

const accuracy = (g: G, c: C) =>
  TROOPS[c.kind].acc * (c.side === 'town' && g.tech.includes('locks') ? 1.25 : 1) * (c.resolve < FIGHT.shaken ? 0.4 : c.resolve < WAVERING ? 0.65 : 1)
  * (trained(c, 'marksmen') ? 1.25 : 1) * (c.side === 'foe' ? hardness(g).aim : 1);
const reloadOf = (g: G, c: C) => TROOPS[c.kind].reload * (c.side === 'town' && g.tech.includes('drill') ? 0.85 : 1) * (c.side === 'town' && g.tech.includes('cartridges') ? 0.85 : 1);

export function shoot(g: G, c: C, at: C, volley = false): void {
  const d = dist(c, at);
  const close = volley && d <= FIGHT.volleyClose;
  const side = flanked(c, at), gun = c.kind === 'gun';
  const hits = c.men * accuracy(g, c) * mettle(g, c) * shelter(g, c, at, side) * (d > 5 && !gun ? 0.7 : 1)
    * (close ? EDGE.closeVolley : volley ? EDGE.farVolley : 1) * (side ? EDGE.flank : 1) * (gun ? EDGE.gun : 1) * luck(g);
  hurt(g, at, hits, (close ? EDGE.closeShock : volley ? EDGE.volleyShock : 1) * (side ? EDGE.flankShock : 1) * (gun ? EDGE.gunShock : 1));
  c.loaded = 0; c.sinceShot = 0;
  const l = d || 1;
  c.fx = (at.x - c.x) / l; c.fy = (at.y - c.y) / l;
  fx(g, { t: 'shot', from: { x: c.x, y: c.y }, to: { x: at.x, y: at.y }, side: c.side, ...(c.kind === 'gun' ? { big: true } : {}) });
}

export function nearestEnemy(g: G, c: C, within: number): C | null {
  let best: C | null = null, bd = within;
  for (const o of g.companies) {
    // nobody shoots at a press gang, or at troops not at war
    if (o.side === c.side || o.men <= 0 || o.peace || melee(o.kind)) continue;
    // those already running are shot at only if nothing else is in reach
    const d = dist(c, o) + (o.doing === 'leave' ? 5 : 0);
    if (d <= bd) { bd = d; best = o; }
  }
  return best;
}

export function tickCompany(g: G, c: C, dt: number): void {
  c.volley = Math.max(0, c.volley - dt);
  c.sinceShot += dt;
  // a town company keeps one charge back for the order, so the volley key is lit whenever its wait is over
  c.loaded = c.side === 'town' && c.volley <= 0 ? 1 : Math.min(1, c.sinceShot / reloadOf(g, c));
  c.resolve = Math.min(100, c.resolve + dt * 1.2);
}

function fireAtWill(g: G, c: C): void {
  if (c.sinceShot < reloadOf(g, c)) return;
  const wanted = c.target !== null ? g.companies.find((o) => o.id === c.target && o.men > 0) : null;
  const at = wanted && dist(c, wanted) <= TROOPS[c.kind].range ? wanted : nearestEnemy(g, c, TROOPS[c.kind].range);
  if (at) shoot(g, c, at);
}

export function fallBack(c: C): void {
  c.doing = 'retreat'; c.target = null; c.goal = null;
  halt(c);
}

/** farther than this from a post, they make camp this far back towards home instead */
const FAR = 40, BACK = 12;
function camp(g: G, c: C): { rect: Rect; at: P } {
  const f = g.x.war.flags, x = f[`campx${c.id}`], y = f[`campy${c.id}`];
  if (x !== undefined) return { rect: tileRect(Math.floor(x), Math.floor(y), 1), at: { x, y } };
  const h = home(g, c), d = dist(c, h.at);
  if (d <= FAR) return h;
  const at = openTile(g, Math.floor(c.x + ((h.at.x - c.x) / d) * BACK), Math.floor(c.y + ((h.at.y - c.y) / d) * BACK));
  f[`campx${c.id}`] = at.x; f[`campy${c.id}`] = at.y;
  return { rect: tileRect(Math.floor(at.x), Math.floor(at.y), 1), at };
}

/** clubs and boat hooks: both sides take harm while they are at arm's length */
export function scuffle(g: G, c: C, at: C, dt: number): void {
  hurt(g, at, c.men * FIGHT.melee * dt * (g.tech.includes('drill') ? 1.2 : 1) * (trained(c, 'bayonets') ? 1.4 : 1), 1.6);
  hurt(g, c, at.men * FIGHT.melee * 0.6 * dt, 1);
}

export function stepTown(g: G, c: C, dt: number): void {
  tickCompany(g, c, dt);
  const base = TROOPS[c.kind];
  const t = trained(c, 'lightmen') ? { ...base, speed: base.speed * 1.25 } : base;
  if (c.men < 1 && c.reform <= 0) {
    // wiped out: the men left gather again at home, never lost for good
    c.men = 0; c.reform = COMPANY.reform; c.doing = 'refill'; c.target = null; c.goal = null;
    const h = camp(g, c), at = openTile(g, Math.floor(h.at.x), Math.floor(h.at.y) + 2);
    c.x = at.x; c.y = at.y;
    halt(c);
    note(g, `${c.name} is scattered. It will form again.`, 'bad', h.at);
    return;
  }
  if (c.reform > 0) {
    c.reform -= dt;
    if (c.reform <= 0) { c.men = 4; c.resolve = 60; }
    return;
  }
  if (c.kind !== 'gun' && c.doing !== 'retreat' && c.doing !== 'refill' && (c.men <= c.maxMen / 3 || c.resolve <= 0)) {
    fallBack(c);
    note(g, `${c.name} falls back to refill.`, 'bad', c);
  }
  const target = c.target !== null ? g.companies.find((o) => o.id === c.target && o.side === 'foe') : undefined;
  if ((c.doing === 'fight' || c.doing === 'charge') && (!target || target.men <= 0 || target.doing === 'leave')) {
    c.doing = 'hold'; c.target = null; c.goal = null;
    halt(c);
  }
  const club = g.companies.find((o) => o.side === 'foe' && melee(o.kind) && o.men > 0 && o.doing !== 'leave' && dist(c, o) <= 1.6);
  if (club && c.doing !== 'retreat' && c.doing !== 'refill') { scuffle(g, c, club, dt); c.sinceShot = 99; return; }
  switch (c.doing) {
    case 'dig':
      c.wait += dt * (trained(c, 'pioneers') ? 2 : 1);
      fireAtWill(g, c);
      if (c.wait >= DIG_TIME) throwUp(g, c);
      break;
    case 'march':
      if (goTo(g, c, tileRect(Math.floor(c.post.x), Math.floor(c.post.y)), t.speed, dt) || (c.wait > 0 && !c.path.length)) { c.doing = 'hold'; c.goal = null; }
      else fireAtWill(g, c);
      break;
    case 'fight':
      c.goal = { x: target!.x, y: target!.y };
      if (melee(target!.kind)) goTo(g, c, tileRect(Math.floor(target!.x), Math.floor(target!.y)), t.speed, dt);
      else {
        if (dist(c, target!) > t.range - 1.5) goTo(g, c, tileRect(Math.floor(target!.x), Math.floor(target!.y), 2), t.speed, dt);
        fireAtWill(g, c);
      }
      break;
    case 'charge':
      c.goal = { x: target!.x, y: target!.y };
      if (dist(c, target!) > 1.4) goTo(g, c, tileRect(Math.floor(target!.x), Math.floor(target!.y), 1), FIGHT.chargeSpeed, dt);
      else {
        hurt(g, target!, c.men * FIGHT.melee * dt * (target!.resolve < 40 ? 2 : 1) * (trained(c, 'bayonets') ? 1.4 : 1), 1.6);
        hurt(g, c, target!.men * FIGHT.melee * 0.8 * dt, 1);
      }
      break;
    case 'retreat':
      if (goTo(g, c, camp(g, c).rect, t.speed * 1.2, dt) || (c.wait > 0 && !c.path.length)) { c.doing = 'refill'; halt(c); }
      break;
    case 'refill': {
      // short of food they still recover, only slowly
      const fed = g.stores.food >= COMPANY.refillFood * COMPANY.refillRate * dt;
      if (c.men < c.maxMen) {
        const add = Math.min(c.maxMen - c.men, COMPANY.refillRate * dt * (fed ? 1 : 0.25));
        c.men += add;
        if (fed) g.stores.food = Math.max(0, g.stores.food - add * COMPANY.refillFood);
      }
      c.resolve = Math.min(100, c.resolve + 5 * dt);
      if (c.men >= c.maxMen - 1e-9 && c.resolve >= 60) {
        delete g.x.war.flags[`campx${c.id}`]; delete g.x.war.flags[`campy${c.id}`];
        // rested men are not the men who were beaten
        delete g.x.war.flags[`mettle${c.id}`];
        c.doing = dist(c, c.post) > 1.5 ? 'march' : 'hold';
      }
      else fireAtWill(g, c);
      break;
    }
    default:
      c.doing = 'hold';
      fireAtWill(g, c);
  }
}

const DIG_TIME = 14;
const breastworkAt = (g: G, p: P, r: number) => g.buildings.find((b) => b.type === 'breastwork' && !b.ruin && dist(mid(b), p) <= r);

function throwUp(g: G, c: C): void {
  const d = BUILDINGS.breastwork;
  const old = g.buildings.filter((b) => b.type === 'breastwork');
  // the oldest works are left to fall in
  if (old.length >= 12) g.buildings.splice(g.buildings.indexOf(old[0]), 1);
  g.buildings.push({ id: newId(g), type: 'breastwork', x: Math.floor(c.x), y: Math.floor(c.y), size: d.size, hp: d.hp, maxHp: d.hp, built: 1, waiting: false, fire: 0, ruin: false, queue: [], inside: 0, reload: 0 });
  g.rev++;
  fx(g, { t: 'done', x: c.x, y: c.y, type: 'breastwork' });
  c.doing = 'hold'; c.wait = 0;
}

export function dig(game: Game, id: number): Can {
  const g = asG(game);
  const c = g.companies.find((q) => q.id === id && q.side === 'town');
  if (!c || c.men < 1 || c.reform > 0) return { ok: false, why: 'No company.' };
  if (c.doing === 'retreat' || c.doing === 'refill') return { ok: false, why: 'They must refill first.' };
  if (c.doing === 'dig') return { ok: false, why: 'They are digging.' };
  if (breastworkAt(g, c, 1.6)) return { ok: false, why: 'There is a breastwork here.' };
  c.doing = 'dig'; c.wait = 0; c.target = null; c.goal = null; c.post = { x: c.x, y: c.y };
  halt(c);
  c.wait = 0;
  return { ok: true, why: '' };
}

/** companies give way to one another softly */
export function pushApart(g: G, dt: number): void {
  const list = g.companies;
  if (list.length < 2) return;
  const gr = grids(g);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const d = dist(a, b);
      if (d >= 1.3) continue;
      const ux = d > 0.01 ? (b.x - a.x) / d : 1, uy = d > 0.01 ? (b.y - a.y) / d : 0;
      const k = Math.min(0.5 * dt, (1.3 - d) / 2);
      for (const [c, s] of [[a, -1], [b, 1]] as const) {
        // whoever is on the move is let through: the shove is stronger than a gun's pace in woods, and held two for ever
        if (c.path.length) continue;
        const nx = c.x + ux * k * s, ny = c.y + uy * k * s;
        const grid = c.side === 'foe' ? gr.foe : gr.town;
        if (nx > 0 && ny > 0 && nx < MAP && ny < MAP && grid.weight[Math.floor(ny) * MAP + Math.floor(nx)]) { c.x = nx; c.y = ny; }
      }
    }
  }
}

export function stepDefences(g: G, dt: number): void {
  for (const b of g.buildings) {
    const gun = GUNS[b.type];
    if (!gun || !working(b) || (b.type === 'centre' && b.inside < 6)) continue;
    if (!threats(g).some((c) => !melee(c.kind))) continue;
    b.reload = Math.max(0, b.reload - dt);
    if (b.reload > 0) continue;
    const from = mid(b);
    const foe = threats(g).find((c) => c.men > 0 && !melee(c.kind) && dist(from, c) <= gun.range);
    if (foe) {
      fx(g, { t: 'shot', from, to: { x: foe.x, y: foe.y }, side: 'town', ...(b.type === 'battery' ? { big: true } : {}) });
      hurt(g, foe, gun.hits * (1 + Math.min(10, b.inside) * 0.08) * (0.7 + 0.6 * rand(g)));
      b.reload = gun.reload;
    }
  }
}

export function volley(game: Game, id: number): Can {
  const g = asG(game);
  const c = g.companies.find((q) => q.id === id && q.side === 'town');
  if (!c || c.men < 1) return { ok: false, why: 'No company.' };
  if (c.volley > 0) return { ok: false, why: 'Not ready yet.' };
  const at = nearestEnemy(g, c, TROOPS[c.kind].range);
  if (!at) return { ok: false, why: 'No enemy in range.' };
  shoot(g, c, at, true);
  c.volley = FIGHT.volleyCooldown;
  fx(g, { t: 'volley', id: c.id });
  return { ok: true, why: '' };
}

export function charge(game: Game, id: number): Can {
  const g = asG(game);
  const c = g.companies.find((q) => q.id === id && q.side === 'town');
  if (!c || c.men < 1) return { ok: false, why: 'No company.' };
  if (c.doing === 'refill' || c.doing === 'retreat') return { ok: false, why: 'They must refill first.' };
  const at = nearestEnemy(g, c, FIGHT.chargeRange);
  if (!at) return { ok: false, why: 'No enemy near enough.' };
  c.doing = 'charge'; c.target = at.id; c.goal = { x: at.x, y: at.y };
  halt(c);
  return { ok: true, why: '' };
}

export function retreat(game: Game, id: number): void {
  const c = asG(game).companies.find((q) => q.id === id && q.side === 'town');
  if (c && c.reform <= 0) fallBack(c);
}
