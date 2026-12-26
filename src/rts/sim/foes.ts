/** The trouble that comes to town by land. Privateers, press gangs, landings and places to take come with the war rules. */
import type { Building, P } from '../types';
import { rand } from './rng';
import { FIGHT, LOOT, TROOPS, type RaidPlan } from './balance';
import { LATE, melee, RAIDS } from './war';
import { hurt, nearestEnemy, newCompany, shoot, tickCompany } from './companies';
import { goTo, halt, openTile, reshape, type Rect } from './path';
import { breakthrough } from './battle';
import { hardness } from './hard';
import { centreOf, dist, fx, has, mid, note, townCompanies, type C, type G, threats } from './state';
import { APPROACHES, HOME, insideRing, RING } from './world';

/** pick a way in, never the last one again */
function approach(g: G): number {
  // in the war they come where the town is weakest
  if (g.age === 4) {
    const guard = (p: P) => Math.min(99, ...townCompanies(g).map((c) => dist(c, p)));
    const i = APPROACHES.map((a, k) => ({ k, d: k === g.x.lastFrom ? -1 : guard(a.at) })).sort((a, b) => b.d - a.d)[0].k;
    g.x.lastFrom = i;
    return i;
  }
  let i = Math.floor(rand(g) * (APPROACHES.length - 1));
  if (g.x.lastFrom >= 0 && i >= g.x.lastFrom) i++;
  g.x.lastFrom = i;
  return i;
}

/** the least warning of an attack, in seconds */
const WARNING = 45;
/**
 * What a finished stockade is worth: earlier warning, gates that hold, sentries who shoot at whoever comes near the wall,
 * and a town watch that is half as strong again behind it.
 */
const STOCKADE = { warn: 30, gate: 0.4, reach: 6, every: 4, hits: 0.45, watch: 1.5 };
export const fenced = (g: G) => !!g.ring && g.ring.built >= 1 && g.ring.pieces.every((p) => p.hp > 0);

function sentries(g: G, dt: number): void {
  if (!g.ring || g.ring.built < 1) return;
  g.x.war.flags.sentry = (g.x.war.flags.sentry ?? 0) + dt;
  if (g.x.war.flags.sentry < STOCKADE.every) return;
  g.x.war.flags.sentry = 0;
  for (const c of g.companies) {
    if (c.side !== 'foe' || c.band || c.doing === 'leave' || c.men <= 0 || melee(c.kind)) continue;
    const post = g.ring.pieces.find((p) => p.hp > 0 && dist(p, c) <= STOCKADE.reach);
    if (!post) continue;
    fx(g, { t: 'shot', from: { x: post.x, y: post.y }, to: { x: c.x, y: c.y }, side: 'town' });
    hurt(g, c, STOCKADE.hits * (0.7 + 0.6 * rand(g)), 1.5);
  }
}

/**
 * Since when a raid has been close enough for the goal line to keep a company back: due within a minute, or raiders
 * about the town. Kept here so that the hint can be given up after a while and can never stand in a chapter's way.
 */
export function stepRaidClock(g: G): void {
  const close = (g.attack?.warned && g.attack.at <= 60) || threats(g).some((c) => !c.band && c.men > 0 && c.doing !== 'leave' && dist(c, HOME) < 25);
  if (close) g.x.war.flags.raidSince ??= g.time;
  else delete g.x.war.flags.raidSince;
}

/** put an attack on the calendar; `plan` is a chapter's own, else the age's next */
export function schedule(g: G, plan?: RaidPlan, after?: number): void {
  if (g.attack || g.x.fight || g.phase !== 'play') return;
  // the army left Boston in March 1776
  const r = g.chapters.done.dorchester !== undefined ? LATE : RAIDS[g.age];
  const use = plan ?? (r.plans.length ? r.plans[Math.min(g.x.raidsDone, r.plans.length - 1)] : null);
  if (!use) return;
  // there is always time to march home
  const at = Math.max(WARNING, after ?? (g.x.raidsDone === 0 ? r.first : r.gap[0] + rand(g) * (r.gap[1] - r.gap[0])));
  g.x.plan = { kind: use.kind, sizes: [...use.sizes], burnLimit: use.burnLimit, title: use.title };
  // sentries on a standing stockade see them sooner
  g.attack = { at, warn: Math.min(at, Math.max(WARNING, r.warn * hardness(g).warn) + (fenced(g) ? STOCKADE.warn : 0)), kind: 'raid', n: g.x.raidsDone + 1, target: 'home', from: { ...APPROACHES[approach(g)].at }, title: use.title, warned: false };
}

function appear(g: G): void {
  const a = g.attack!, plan = g.x.plan!;
  g.attack = null;
  g.met++;
  g.x.fight = { n: a.n, t: 0, burned: 0, looted: false, burnLimit: plan.burnLimit + hardness(g).spare };
  // a town that has fallen once is pressed less hard
  const smaller = (has(g, 'post') ? 2 / 3 : 1) * hardness(g).men * (g.x.war.flags.falls ? 0.75 : 1);
  plan.sizes.forEach((size, i) => {
    const at = openTile(g, Math.floor(a.from.x) + i * 2, Math.floor(a.from.y));
    g.companies.push(newCompany(g, 'foe', plan.kind, at, Math.max(3, Math.round(size * smaller))));
  });
  g.x.raidsDone++;
  g.stats.raids++;
  turnOut(g);
  note(g, `${plan.title}.`, 'bad', a.from);
}

/** no company near the town: its own men take up arms, and go home when the thing is over */
function turnOut(g: G): void {
  const n = Math.round(hardness(g).watch * (fenced(g) ? STOCKADE.watch : 1));
  if (!n || townCompanies(g).some((c) => c.kind !== 'gun' && c.men >= 1 && c.reform <= 0 && dist(c, HOME) <= 15)) return;
  const c = newCompany(g, 'town', 'minutemen', openTile(g, Math.floor(HOME.x), Math.floor(HOME.y) + 2), n);
  c.name = 'Town watch';
  g.x.war.flags.watch = c.id;
  g.companies.push(c);
  note(g, 'The town watch turns out.', 'plain', HOME);
}

function standDown(g: G): void {
  g.companies = g.companies.filter((c) => c.id !== g.x.war.flags.watch);
  delete g.x.war.flags.watch;
}

export function raze(g: G, b: Building): void {
  const m = mid(b);
  b.ruin = true; b.built = 0; b.hp = 0; b.fire = 0.7; b.queue = [];
  g.stats.burned++;
  if (g.x.fight) g.x.fight.burned++;
  g.rev++;
  fx(g, { t: 'burned', x: m.x, y: m.y, type: b.type });
  note(g, b.type === 'centre' ? 'The town house burns. The town is lost.' : `A ${b.type === 'field' ? 'field' : 'building'} is burned out.`, 'bad', m);
  if (b.type === 'centre') g.phase = 'lost';
}

// after two falls they have learned to leave the meeting house be
const storming = (g: G) => hardness(g).storm && (g.x.war.flags.falls ?? 0) < 2 && g.age === 4 && !!g.x.fight && g.x.fight.burned >= 2;

/** the unbroken gate in the way, if the palisade keeps a foe from his mark */
function barred(g: G, c: C, mark: P): { rect: Rect; at: P; leaf: (p: P) => boolean } | null {
  const r = g.ring;
  if (!r || r.built < 1 || insideRing(c) === insideRing(mark)) return null;
  if (r.pieces.some((p) => p.hp <= 0)) return null;
  const gate = r.pieces.filter((p) => p.kind === 'gate').sort((a, b) => dist(c, a) - dist(c, b))[0];
  const x = Math.floor(gate.x), y = Math.floor(gate.y);
  const ox = x === RING.x0 ? x - 1 : x === RING.x1 ? x + 1 : x;
  const oy = y === RING.y0 ? y - 1 : y === RING.y1 ? y + 1 : y;
  // the two leaves of one gate fall together
  return { rect: { x0: ox - 1, y0: oy - 1, x1: ox + 1, y1: oy + 1 }, at: gate, leaf: (p) => dist(p, gate) < 1.5 };
}

const PREY = new Set(['house', 'field', 'mill', 'wharf', 'post', 'smithy', 'shipyard', 'market', 'longwharf', 'powdermill']);

function pickPrey(g: G, c: C): Building {
  let best: Building | null = null, bd = 1e9;
  for (const b of g.buildings) {
    if (b.ruin || b.built <= 0 || !PREY.has(b.type)) continue;
    const d = dist(c, mid(b));
    if (d < bd) { bd = d; best = b; }
  }
  // with nothing else left they go for the town house
  return best ?? centreOf(g);
}

function leave(c: C): void {
  c.doing = 'leave'; c.prey = null; c.target = null; c.goal = { ...c.post }; c.left = 0;
  halt(c);
}

/** a chapter's men going somewhere: they stop to fight whoever bars the way */
function marching(g: G, c: C, dt: number): void {
  const t = TROOPS[c.kind];
  const to = c.march!;
  if (c.peace && g.x.war.flags[`back${c.id}`] !== 1) {
    // a company standing in the way holds them up
    if (townCompanies(g).some((q) => q.men >= 1 && dist(q, c) <= 3)) { c.doing = 'hold'; return; }
  } else {
    const soldier = melee(c.kind) ? null : nearestEnemy(g, c, t.range);
    if (soldier && c.sinceShot >= t.reload) shoot(g, c, soldier);
    const close = townCompanies(g).find((q) => q.men >= 1 && dist(q, c) <= (melee(c.kind) ? 1.6 : 4));
    if (close) { c.doing = 'fight'; c.target = close.id; c.goal = { x: close.x, y: close.y }; return; }
  }
  c.doing = 'march'; c.target = null; c.goal = { ...to };
  const x = Math.floor(to.x), y = Math.floor(to.y);
  // having got where they were going, a scene's men are off the map
  if (goTo(g, c, { x0: x, y0: y, x1: x, y1: y }, t.speed, dt, true) || dist(c, to) < 1) {
    if (!c.peace && !melee(c.kind)) breakthrough(g, c);
    g.companies.splice(g.companies.indexOf(c), 1);
  }
}

export function stepFoe(g: G, c: C, dt: number): void {
  tickCompany(g, c, dt);
  const t = TROOPS[c.kind];
  const f = g.x.fight;
  if (c.doing !== 'leave') {
    const broke = c.men <= c.maxMen * 0.5 || c.resolve <= 0;
    // a scene's band stays until it is broken, or has arrived where it was going
    const spent = !c.band && (!f || (storming(g) ? f.t > 300 : f.looted || f.t > 200));
    if (broke || spent) leave(c);
  }
  if (c.doing === 'leave') {
    c.left += dt;
    goTo(g, c, { x0: Math.floor(c.post.x), y0: Math.floor(c.post.y), x1: Math.floor(c.post.x), y1: Math.floor(c.post.y) }, t.speed * 1.3, dt, true);
    if (dist(c, c.post) < 1.6 || c.left > 45 || c.men < 1) g.companies.splice(g.companies.indexOf(c), 1);
    return;
  }
  if (c.march) { marching(g, c, dt); return; }
  if (c.band) {
    // standing where the chapter put them
    const near = c.peace || melee(c.kind) ? null : nearestEnemy(g, c, t.range);
    if (near && c.sinceShot >= t.reload) shoot(g, c, near);
    return;
  }
  const soldier = nearestEnemy(g, c, t.range);
  if (soldier && c.sinceShot >= t.reload) shoot(g, c, soldier);
  // a company close by must be dealt with first
  if (soldier && dist(c, soldier) <= 4.5) {
    c.doing = 'fight'; c.target = soldier.id; c.goal = { x: soldier.x, y: soldier.y };
    return;
  }
  c.target = null;
  let prey = c.prey !== null ? g.buildings.find((b) => b.id === c.prey && !b.ruin && b.built > 0) ?? null : null;
  if (storming(g) && !c.band) prey = centreOf(g);
  if (!prey) prey = pickPrey(g, c);
  c.prey = prey.id;
  c.goal = mid(prey);
  const gate = barred(g, c, c.goal);
  if (gate) {
    if (!goTo(g, c, gate.rect, t.speed, dt, true)) { c.doing = 'march'; return; }
    c.doing = 'burn';
    const leaves = g.ring!.pieces.filter((p) => p.kind === 'gate' && gate.leaf(p));
    let broke = false;
    for (const p of leaves) {
      p.hp = Math.max(0, p.hp - c.men * FIGHT.gateDamage * STOCKADE.gate * dt);
      if (p.hp <= 0) broke = true;
    }
    if (broke) {
      for (const p of leaves) p.hp = 0;
      reshape(g);
      note(g, 'A gate is broken.', 'bad', gate.at);
    }
    g.ring!.hp = g.ring!.pieces.reduce((a, p) => a + p.hp, 0);
    return;
  }
  const rect = { x0: prey.x - 1, y0: prey.y - 1, x1: prey.x + prey.size, y1: prey.y + prey.size };
  if (!goTo(g, c, rect, t.speed, dt, true)) { c.doing = 'march'; return; }
  c.doing = 'burn';
  const seconds = prey.type === 'centre' ? FIGHT.centreBurnSeconds : prey.type === 'garrison' ? FIGHT.burnSeconds * 2 : FIGHT.burnSeconds;
  prey.fire = 1;
  // those sheltering in the town house beat out the flames
  const doused = prey.type === 'centre' ? 1 + Math.min(18, prey.inside) / 12 : 1;
  prey.hp -= (prey.maxHp / seconds / doused / (prey.type === 'centre' ? 1 : hardness(g).burn)) * dt;
  if (prey.hp <= 0) {
    raze(g, prey);
    c.burns++;
    c.prey = null;
    if (f && f.burned >= f.burnLimit) f.looted = true;
  }
}

export function stepAttack(g: G, dt: number): void {
  const a = g.attack;
  if (a) {
    a.at -= dt;
    if (!a.warned && a.at <= a.warn) {
      a.warned = true;
      note(g, `${a.title}. They will be here in ${Math.round(a.at)} seconds.`, 'bad', a.from);
    }
    if (a.at <= 0) appear(g);
  }
  const f = g.x.fight;
  if (!f) return;
  f.t += dt;
  sentries(g, dt);
  const watch = g.companies.find((c) => c.id === g.x.war.flags.watch);
  if (watch && watch.doing === 'hold') {
    const foe = g.companies.filter((c) => c.side === 'foe' && !c.band && c.doing !== 'leave').sort((a, b) => dist(a, watch) - dist(b, watch))[0];
    if (foe) { watch.doing = 'fight'; watch.target = foe.id; watch.goal = { x: foe.x, y: foe.y }; halt(watch); }
  }
  if (!g.companies.some((c) => c.side === 'foe' && !c.band)) {
    const won = !f.looted && f.burned <= 1 + hardness(g).spare;
    g.x.raidLog.push({ n: f.n, won });
    if (!won) for (const s of ['food', 'timber', 'coin', 'powder'] as const) g.stores[s] *= 1 - LOOT;
    note(g, won ? 'The attack is driven off.' : 'They make off with stores. Mend what they burned.', won ? 'good' : 'bad', HOME);
    g.x.fight = null;
    standDown(g);
    schedule(g);
  }
}
