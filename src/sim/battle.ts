import type { Band, BandKind, BattleState, Company, Lane, Order, Placement, Post, TownState } from '../types';
import { COVER, POSTS, STOCKADE } from '../layout';
import { BANDS, BATTLE, MODS, RAID } from './balance';
import { rand } from './rng';
import { battleMods, companyMen } from './town';

interface Unit extends Company { vet: number; quiet: number; target: string | null }
interface Raider extends Band {
  wave: number; spawnAt: number; cover: number; timer: number; off: number; stall: number; breach: number;
}
interface Battle extends BattleState {
  companies: Unit[]; bands: Raider[];
  acc: number; burnable: string[]; menTotal: number; swivelTimer: number; nextWaveAt: number;
}

const LANES: Lane[] = ['road', 'wall', 'woods'];
const WAVE_TEXT = [
  'Men are moving in the trees to the north.',
  'A second party is coming down.',
  'Marines of France, and the last of the raid.',
];

const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

export function newBattle(s: TownState, placement: Placement): BattleState {
  const mods = battleMods(s);
  const perLane: Record<Lane, number> = { wall: 0, road: 0, woods: 0 };
  const lanes = s.companies.map((c, i) => {
    const l = placement[c.id];
    return l && LANES.includes(l) ? l : LANES[i % 3]!;
  });
  const companies: Unit[] = s.companies.map((c, i) => {
    const lane = lanes[i]!;
    const off = lanes.filter((l) => l === lane).length > 1 ? (perLane[lane]++ ? 2.2 : -2.2) : 0;
    const men = companyMen(s, c.id);
    return {
      id: c.id, name: c.name, lane, post: 'forward', men, maxMen: men, resolve: 100, loaded: 1,
      holding: false, status: 'line', x: POSTS[lane].forward.x + off, z: POSTS[lane].forward.z,
      vet: c.veteran, quiet: 99, target: null,
    };
  });

  const b: Battle = {
    time: 0, seed: s.seed, rng: (s.seed ^ Math.imul(Math.floor(s.time) + 1, 0x2545f491) ^ (s.raidsLost * 7919)) | 0,
    companies, bands: [], raidWill: 100, burned: [], wave: 0, waves: 3, over: null, events: [], mods,
    acc: 0, menTotal: 0, swivelTimer: BATTLE.swivelPeriod, nextWaveAt: BATTLE.waveTimes[0]!,
    burnable: s.plots.filter((p) => p.building && !p.building.damaged).map((p) => p.id),
  };

  const counts = RAID.waves(mods.raidScale);
  const inLane: Record<Lane, number> = { wall: 0, road: 0, woods: 0 };
  // bands favour the lanes that are defended, with an occasional try at an open one
  const held = [...new Set(lanes)];
  let n = 0;
  let prev: Lane | null = null;
  counts.forEach((count, w) => {
    const used: Lane[] = [];
    for (let k = 0; k < count; k++) {
      const pool = (held.length && rand(b) < 0.8 ? held : LANES).filter((l) => !used.includes(l));
      const choices = pool.length > 1 ? pool.filter((l) => l !== prev) : pool.length ? pool : LANES;
      const lane: Lane = choices[Math.floor(rand(b) * choices.length)]!;
      used.push(lane);
      prev = lane;
      const kind: BandKind = w === 2 && k === 0 ? 'marine' : rand(b) < 0.55 ? 'wabanaki' : 'canadian';
      const men = Math.max(6, Math.round(BANDS[kind].men * (0.45 + 0.55 * mods.raidScale)));
      const off = [0, 2.6, -2.6, 4][inLane[lane]++ % 4]!;
      const start = COVER[lane][0]!;
      b.bands.push({
        id: `b${++n}`, kind, lane, men, maxMen: men, resolve: 100, loaded: 1, status: 'waiting',
        x: start.x + off, z: start.z - 7, wave: w, spawnAt: k * 4, cover: 0, timer: 0, off, stall: 0, breach: 0,
      });
      b.menTotal += men;
    }
  });
  s.phase = 'raid';
  return b;
}

// ---------- shooting ----------
const onField = (u: Company) => u.status !== 'broken';
const present = (r: Band) => r.status !== 'waiting' && r.status !== 'gone' && r.status !== 'withdrawing';

function bandTarget(b: Battle, u: Unit): Raider | null {
  let best: Raider | null = null, score = Infinity;
  for (const r of b.bands) {
    if (!present(r)) continue;
    const d = dist(u.x, u.z, r.x, r.z) + (r.lane === u.lane ? 0 : 100);
    if (d < score) { score = d; best = r; }
  }
  return best;
}
function companyTarget(b: Battle, r: Raider): Unit | null {
  let best: Unit | null = null, score = Infinity;
  for (const u of b.companies) {
    if (!onField(u)) continue;
    const d = dist(u.x, u.z, r.x, r.z) + (r.lane === u.lane ? 0 : 14);
    if (d < score) { score = d; best = u; }
  }
  return best;
}
const rangeFactor = (d: number) => Math.exp(-Math.max(0, d - BATTLE.near) / BATTLE.falloff);

function hitChance(b: Battle, u: Unit, r: Raider): number {
  let p = BATTLE.peak * b.mods.accuracy * (1 + MODS.vetAcc * u.vet) * rangeFactor(dist(u.x, u.z, r.x, r.z));
  if (r.status === 'cover') p *= 1 - BATTLE.bandCover;
  if (r.lane !== u.lane) p *= BATTLE.crossLane;
  return Math.min(0.9, Math.max(0, p));
}
function raidHitChance(b: Battle, r: Raider, u: Unit): number {
  let p = BATTLE.peak * BANDS[r.kind].acc * rangeFactor(dist(u.x, u.z, r.x, r.z));
  if (u.status === 'line') p *= 1 - (u.post === 'rear' ? b.mods.rearCover : BATTLE.companyCover[u.lane]);
  if (r.lane !== u.lane) p *= BATTLE.crossLane;
  return Math.min(0.9, Math.max(0, p));
}

function roll(b: Battle, shots: number, p: number): number {
  let h = 0;
  for (let i = 0; i < shots; i++) if (rand(b) < p) h++;
  return h;
}

function hurtCompany(b: Battle, u: Unit, men: number, resolve: number): void {
  if (u.status === 'broken') return;
  const fell = Math.min(men, u.men);
  if (fell > 0) { u.men -= fell; b.events.push({ t: 'fall', unit: u.id, count: fell }); }
  u.resolve = Math.max(0, u.resolve - resolve / (b.mods.resolve * (1 + MODS.vetResolve * u.vet)));
  u.quiet = 0;
  if (u.resolve <= 0 || u.men <= Math.floor(u.maxMen * BATTLE.breakMen)) {
    u.resolve = 0;
    u.status = 'broken';
    u.holding = false;
    u.target = null;
    u.loaded = 0;
    b.events.push({ t: 'break', unit: u.id });
  }
}

function withdraw(b: Battle, r: Raider): void {
  if (r.status === 'withdrawing' || r.status === 'gone') return;
  r.status = 'withdrawing';
  b.events.push({ t: 'withdraw', unit: r.id });
}

function hurtBand(b: Battle, r: Raider, men: number, resolve: number): void {
  const fell = Math.min(men, r.men);
  if (fell > 0) { r.men -= fell; b.events.push({ t: 'fall', unit: r.id, count: fell }); }
  r.resolve = Math.max(0, r.resolve - resolve / BANDS[r.kind].steady);
  if (present(r) && (r.resolve <= BATTLE.withdrawResolve || r.men <= r.maxMen * BATTLE.withdrawMen)) withdraw(b, r);
}

function companyFire(b: Battle, u: Unit, r: Raider, shock: number, volley: boolean): void {
  const p = hitChance(b, u, r) * (volley ? 1 : BATTLE.raggedAcc);
  const shots = u.men;
  b.events.push({ t: 'fire', side: 'town', from: u.id, to: r.id, shots, volley });
  u.loaded = 0;
  const hits = roll(b, shots, p);
  const close = dist(u.x, u.z, r.x, r.z) < 12 && volley ? BATTLE.nearShock : 1;
  if (hits) hurtBand(b, r, hits, (hits / r.maxMen) * BATTLE.shockPerLoss * shock + (volley ? close * 2 : 0));
}

function bandFire(b: Battle, r: Raider, u: Unit): void {
  const p = raidHitChance(b, r, u);
  b.events.push({ t: 'fire', side: 'raid', from: r.id, to: u.id, shots: r.men, volley: false });
  r.loaded = 0;
  const hits = roll(b, r.men, p);
  if (hits) hurtCompany(b, u, hits, (hits / u.maxMen) * BATTLE.companyShock);
}

// ---------- movement and melee ----------
function move(u: { x: number; z: number }, tx: number, tz: number, step: number): boolean {
  const d = dist(u.x, u.z, tx, tz);
  if (d <= step) { u.x = tx; u.z = tz; return true; }
  u.x += ((tx - u.x) / d) * step;
  u.z += ((tz - u.z) / d) * step;
  return false;
}
function postOf(b: Battle, u: Unit): { x: number; z: number } {
  const sharing = b.companies.filter((c) => c.lane === u.lane);
  const off = sharing.length > 1 ? (sharing.indexOf(u) ? 2.2 : -2.2) : 0;
  const p = POSTS[u.lane][u.post];
  return { x: p.x + off, z: p.z };
}

function resolveCharge(b: Battle, u: Unit, r: Raider): void {
  b.events.push({ t: 'melee', a: u.id, b: r.id });
  const steady = r.resolve >= BATTLE.steadyResolve && r.loaded >= BATTLE.steadyLoaded;
  if (steady) {
    bandFire(b, r, u);
    hurtCompany(b, u, Math.ceil(u.men * 0.2), 45);
    hurtBand(b, r, 1, 5);
  } else {
    hurtCompany(b, u, rand(b) < 0.5 ? 1 : 0, 6);
    const reloading = r.resolve >= BATTLE.steadyResolve;
    const force = (reloading ? 0.7 : 1.3) * b.mods.melee * Math.min(1.3, u.men / Math.max(1, r.men));
    hurtBand(b, r, Math.round(r.men * 0.25 * force), 55 * force);
  }
}

function assaultMelee(b: Battle, r: Raider, u: Unit): void {
  b.events.push({ t: 'charge', unit: r.id }, { t: 'melee', a: r.id, b: u.id });
  const own = u.men * b.mods.melee * (0.4 + u.resolve / 160) * (0.8 + 0.4 * rand(b));
  const theirs = r.men * BANDS[r.kind].melee * (0.4 + r.resolve / 160) * (0.8 + 0.4 * rand(b));
  if (own >= theirs) {
    hurtCompany(b, u, 1, 10);
    hurtBand(b, r, Math.ceil(r.men * 0.3), 100);
    withdraw(b, r);
  } else {
    hurtCompany(b, u, Math.ceil(u.men * 0.25), 55);
    hurtBand(b, r, 1, 8);
    if (onField(u)) {
      if (u.post === 'forward') { u.post = 'rear'; u.status = 'moving'; u.holding = false; }
      if (present(r)) { r.status = 'cover'; r.timer = 7; }
    }
  }
}

function burn(b: Battle, r: Raider): void {
  const open = b.burnable.filter((p) => !b.burned.includes(p));
  if (open.length) {
    const plot = open[Math.floor(rand(b) * open.length)]!;
    b.burned.push(plot);
    b.events.push({ t: 'burn', plot });
  }
  withdraw(b, r);
}

// ---------- tick ----------
function stepCompany(b: Battle, u: Unit, dt: number): void {
  if (u.status === 'broken') {
    move(u, STOCKADE.cx + (u.x - STOCKADE.cx) * 0.1, STOCKADE.cz, BATTLE.moveSpeed * 1.4 * dt);
    return;
  }
  u.quiet += dt;
  if (u.status === 'charging') {
    const r = b.bands.find((x) => x.id === u.target);
    if (!r || !present(r)) { u.status = 'moving'; u.target = null; return; }
    if (move(u, r.x, r.z + 1, BATTLE.chargeSpeed * dt) || dist(u.x, u.z, r.x, r.z) <= 1.6) {
      resolveCharge(b, u, r);
      if (onField(u)) { u.status = 'moving'; u.target = null; }
    }
    return;
  }
  if (u.status === 'moving') {
    const p = postOf(b, u);
    if (move(u, p.x, p.z, BATTLE.moveSpeed * dt)) u.status = 'line';
    return;
  }
  const reload = BATTLE.reload * b.mods.reload * (1 - MODS.vetReload * u.vet);
  u.loaded = Math.min(1, u.loaded + dt / reload);
  if (u.loaded > 1 - 1e-6) u.loaded = 1;
  if (u.post === 'rear' && u.quiet > 1.5) u.resolve = Math.min(100, u.resolve + BATTLE.rearRecover * dt);
  else if (u.quiet > BATTLE.quietBeforeRecover) u.resolve = Math.min(100, u.resolve + BATTLE.forwardRecover * dt);
  if (u.loaded < 1) return;
  const r = bandTarget(b, u);
  if (!r) return;
  const d = dist(u.x, u.z, r.x, r.z);
  if (u.holding) {
    if (d <= BATTLE.releaseRange) companyFire(b, u, r, BATTLE.releaseShock, true);
  } else if (d <= BATTLE.autoRange) {
    companyFire(b, u, r, BATTLE.raggedShock, false);
  }
}

function stepBand(b: Battle, r: Raider, dt: number): void {
  const k = BANDS[r.kind];
  if (r.status === 'gone') return;
  if (r.status === 'waiting') {
    if (r.wave < b.wave) {
      r.spawnAt -= dt;
      if (r.spawnAt <= 0) r.status = 'advancing';
    }
    return;
  }
  if (r.status === 'withdrawing') {
    const c = COVER[r.lane][0]!;
    if (move(r, c.x + r.off, c.z - 8, 5 * dt)) r.status = 'gone';
    return;
  }
  if (r.status !== 'assault') r.loaded = Math.min(1, r.loaded + dt / BATTLE.bandReload);
  if (r.status === 'advancing') {
    const c = COVER[r.lane][r.cover]!;
    if (move(r, c.x + r.off, c.z - Math.abs(r.off) * 0.4, k.speed * dt)) {
      r.status = 'cover';
      r.timer = k.dwell * (0.8 + 0.4 * rand(b));
    }
    return;
  }
  if (r.status === 'cover') {
    r.resolve = Math.min(100, r.resolve + BATTLE.coverRecover * dt);
    r.timer -= dt;
    if (r.loaded >= 1) {
      const u = companyTarget(b, r);
      if (u && dist(u.x, u.z, r.x, r.z) <= 34) bandFire(b, r, u);
    }
    if (r.timer > 0) return;
    if (r.cover < COVER[r.lane].length - 1) {
      if (r.resolve >= 45) { r.cover++; r.status = 'advancing'; return; }
    } else if (r.resolve >= 55 || r.stall > 1) {
      r.status = 'assault';
      r.breach = 0;
      b.events.push({ t: 'charge', unit: r.id });
      return;
    }
    r.stall++;
    r.timer = 8;
    if (r.stall > 3) withdraw(b, r);
    return;
  }
  // assault: at the nearest company holding this lane, otherwise at the village
  let foe: Unit | null = null, best = Infinity;
  for (const u of b.companies) {
    if (!onField(u) || u.lane !== r.lane) continue;
    const d = dist(u.x, u.z, r.x, r.z);
    if (d < best && u.z >= r.z - 2) { best = d; foe = u; }
  }
  if (foe) {
    r.breach = 0;
    if (move(r, foe.x, foe.z - 1, k.speed * 1.4 * dt) || dist(r.x, r.z, foe.x, foe.z) <= 1.6) assaultMelee(b, r, foe);
    return;
  }
  const edge = POSTS[r.lane].rear;
  if (move(r, edge.x + r.off, BATTLE.villageZ, k.speed * 1.4 * dt)) {
    r.breach += dt;
    if (r.breach >= BATTLE.breachBase + BATTLE.breachPerStockade * b.mods.stockade) burn(b, r);
  }
}

function swivel(b: Battle, dt: number): void {
  if (!b.mods.swivel) return;
  b.swivelTimer -= dt;
  if (b.swivelTimer > 0) return;
  let best: Raider | null = null, d = BATTLE.swivelRange;
  for (const r of b.bands) {
    if (!present(r)) continue;
    const rd = dist(r.x, r.z, STOCKADE.cx, 0);
    if (rd < d) { d = rd; best = r; }
  }
  if (!best) { b.swivelTimer = 0; return; }
  b.swivelTimer = BATTLE.swivelPeriod;
  b.events.push({ t: 'fire', side: 'town', from: 'swivel', to: best.id, shots: BATTLE.swivelShots, volley: false });
  const hits = roll(b, BATTLE.swivelShots, 0.3);
  if (hits) hurtBand(b, best, hits, (hits / best.maxMen) * BATTLE.shockPerLoss + 6);
}

function end(b: Battle, won: boolean, reason: string): void {
  b.over = { won, reason };
  if (won) {
    b.raidWill = 0;
    for (const r of b.bands) if (r.status !== 'gone') withdraw(b, r);
  }
  b.events.push({ t: 'end', won });
}

/** order of checks settles ties: burned buildings, then the raid giving up, then the companies */
export function judge(state: BattleState): void {
  const b = state as Battle;
  if (b.over) return;
  let lost = 0, out = 0;
  for (const r of b.bands) {
    lost += r.maxMen - r.men;
    if (r.status === 'gone' || r.status === 'withdrawing') out++;
  }
  const will = 100 - (lost / b.menTotal) * BATTLE.willPerMen - (out / b.bands.length) * BATTLE.willPerBands;
  b.raidWill = Math.max(0, Math.min(b.raidWill, will));
  if (b.burned.length >= BATTLE.maxBurns) end(b, false, 'Three buildings are burning.');
  else if (b.raidWill <= 0 || out === b.bands.length) end(b, true, 'The raiders have turned for home.');
  else if (b.companies.every((u) => u.status === 'broken')) end(b, false, 'Every company has broken.');
  else if (b.time >= BATTLE.maxTime) end(b, true, 'Night falls and the raiders draw off.');
}

function step(b: Battle, dt: number): void {
  b.time += dt;
  if (b.wave < b.waves) {
    const waiting = b.bands.some((r) => r.wave < b.wave && present(r));
    // the next wave comes on time, or early once the field is clear
    if (b.wave > 0 && !waiting && !b.bands.some((r) => r.wave < b.wave && r.status === 'waiting')) {
      b.nextWaveAt = Math.min(b.nextWaveAt, b.time + BATTLE.waveGap);
    }
    if (b.time >= b.nextWaveAt) {
      b.wave++;
      b.nextWaveAt = BATTLE.waveTimes[b.wave] ?? Infinity;
      b.events.push({ t: 'wave', n: b.wave, text: WAVE_TEXT[b.wave - 1]! });
    }
  }
  for (const u of b.companies) stepCompany(b, u, dt);
  for (const r of b.bands) stepBand(b, r, dt);
  swivel(b, dt);
  judge(b);
}

export function tickBattle(state: BattleState, dt: number): void {
  const b = state as Battle;
  if (b.over || !(dt > 0)) return;
  b.acc += Math.min(dt, BATTLE.maxDt);
  while (b.acc >= BATTLE.step - 1e-9 && !b.over) {
    b.acc -= BATTLE.step;
    step(b, BATTLE.step);
  }
}

// ---------- orders ----------
export function canOrder(state: BattleState, companyId: string, order: Order): { ok: boolean; why?: string } {
  const b = state as Battle;
  const no = (why: string) => ({ ok: false, why });
  if (b.over) return no('The fight is over');
  const u = b.companies.find((c) => c.id === companyId);
  if (!u) return no('No such company');
  if (u.status === 'broken') return no('The company has broken');
  if (u.status === 'charging') return no('They are charging');
  switch (order) {
    case 'hold': return { ok: true };
    case 'volley':
      if (u.status === 'moving') return no('On the move');
      if (u.loaded < 1) return no('Still loading');
      if (!bandTarget(b, u)) return no('Nothing to shoot at');
      return { ok: true };
    case 'charge': {
      if (u.status === 'moving') return no('On the move');
      const r = bandTarget(b, u);
      if (!r || dist(u.x, u.z, r.x, r.z) > BATTLE.chargeRange) return no('Nobody close enough');
      return { ok: true };
    }
    case 'fallback': return u.post === 'rear' ? no('Already at the rear') : { ok: true };
    case 'advance': return u.post === 'forward' ? no('Already forward') : { ok: true };
    default: return no('Unknown order');
  }
}

export function order(state: BattleState, companyId: string, o: Order): boolean {
  if (!canOrder(state, companyId, o).ok) return false;
  const b = state as Battle;
  const u = b.companies.find((c) => c.id === companyId)!;
  if (o === 'hold') u.holding = !u.holding;
  else if (o === 'volley') companyFire(b, u, bandTarget(b, u)!, BATTLE.volleyShock, true);
  else if (o === 'charge') {
    u.target = bandTarget(b, u)!.id;
    u.status = 'charging';
    b.events.push({ t: 'charge', unit: u.id });
  } else {
    const post: Post = o === 'fallback' ? 'rear' : 'forward';
    u.post = post;
    u.status = 'moving';
  }
  if (o === 'volley') judge(b);
  return true;
}

export function volleyQuality(state: BattleState, companyId: string): number {
  const b = state as Battle;
  const u = b.companies.find((c) => c.id === companyId);
  if (!u || u.status === 'broken') return 0;
  const r = bandTarget(b, u);
  return r ? hitChance(b, u, r) : 0;
}

/** the band a company would shoot or charge now */
export function targetOf(state: BattleState, companyId: string): string | null {
  const b = state as Battle;
  const u = b.companies.find((c) => c.id === companyId);
  return u ? bandTarget(b, u)?.id ?? null : null;
}
