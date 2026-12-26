/**
 * War at sea near the town: the town's guns on shore fire on warships, warships fire back, and in the war a sloop may
 * hunt the town's trading vessels.
 */
import { keepSailing } from './scenery';
import { sink } from './boats';
import { hurt } from './companies';
import { rand } from './rng';
import { dist, fx, mid, note, townCompanies, working, type G } from './state';
import { attackShip } from './trade';
import type { Ship } from '../types';

export const warship = (s: Ship) => s.side === 'foe' && (s.kind === 'sloopofwar' || s.kind === 'frigate');
const GUN_RANGE = 14;
/** seconds a warship takes to reload */
const BROADSIDE = 9;

/** a ship that has had enough stands out to sea and is gone */
export function driveOff(g: G, s: Ship): void {
  if (g.x.war.flags[`beat${s.id}`]) return;
  g.x.war.flags[`beat${s.id}`] = 1;
  note(g, 'A King\'s ship is hit hard and stands out to sea.', 'good', s);
}
export const beaten = (g: G, s: Ship) => g.x.war.flags[`beat${s.id}`] === 1;

function shoreGuns(g: G, dt: number, list: Ship[]): void {
  for (const c of townCompanies(g)) {
    if (c.kind !== 'gun' || c.men < 1 || c.doing === 'march' || c.sinceShot < 7) continue;
    const at = list.find((s) => !beaten(g, s) && dist(c, s) <= GUN_RANGE);
    if (!at) continue;
    c.sinceShot = 0;
    at.hp -= (6 + 6 * rand(g)) * Math.max(0.4, c.men / c.maxMen) * (c.skills?.includes('marksmen') ? 1.25 : 1);
    fx(g, { t: 'shot', from: c, to: at, side: 'town', big: true });
    fx(g, { t: 'splash', x: at.x, y: at.y });
  }
  for (const b of g.buildings) {
    if (b.type !== 'battery' || !working(b)) continue;
    const from = mid(b), at = list.find((s) => !beaten(g, s) && dist(from, s) <= GUN_RANGE);
    if (!at) continue;
    at.hp -= 0.6 * dt;
    if (g.x.tick % 45 === 0) fx(g, { t: 'shot', from, to: at, side: 'town', big: true });
  }
}

export function stepNavy(g: G, dt: number): void {
  const list = g.ships.filter(warship);
  if (!list.length) return;
  shoreGuns(g, dt, list);
  for (const s of list) {
    if (s.hp <= 35) driveOff(g, s);
    if (beaten(g, s)) {
      keepSailing(g, s, { x: 156, y: s.y });
      if (s.x > 150 || !s.to) sink(g, s);
      continue;
    }
    s.sinceShot += dt;
    // the sloop that hunts trade goes for her prey
    const prey = g.ships.find((q) => q.id === g.x.war.flags[`hunt${s.id}`]);
    if (g.x.war.flags[`hunt${s.id}`]) {
      s.men -= dt;
      if (!prey || s.men <= 0) { driveOff(g, s); continue; }
      keepSailing(g, s, prey);
      if (dist(s, prey) <= 4) attackShip(g, prey.id, 5 * dt);
      continue;
    }
    if (s.sinceShot < BROADSIDE) continue;
    const at = townCompanies(g).find((c) => c.men > 0 && dist(c, s) <= 13);
    if (!at) continue;
    s.sinceShot = 0;
    hurt(g, at, 0.35 + 0.5 * rand(g), 0.6);
    fx(g, { t: 'shot', from: s, to: at, side: 'foe', big: true });
  }
}
