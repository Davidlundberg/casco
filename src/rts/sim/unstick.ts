/**
 * A safeguard: nothing that is bound somewhere may stay on the road for ever. A company, war party or boat that has not
 * gained ground for half a minute is set further along its way.
 */
import { dist, threats, type C, type G } from './state';
import { openTile, halt } from './path';
import type { P } from '../types';

/** seconds between looks, and the looks without ground gained before it is moved on */
const EVERY = 10, LOOKS = 3, GROUND = 0.8;

/** true when `u` has stood where it is for three looks */
function stuck(g: G, id: number, u: P): boolean {
  const f = g.x.war.flags;
  if (f[`ux${id}`] !== undefined && Math.hypot(u.x - f[`ux${id}`], u.y - f[`uy${id}`]) < GROUND) f[`un${id}`] = (f[`un${id}`] ?? 0) + 1;
  else { f[`ux${id}`] = u.x; f[`uy${id}`] = u.y; f[`un${id}`] = 0; }
  if (f[`un${id}`] < LOOKS) return false;
  f[`un${id}`] = 0;
  return true;
}

function forget(g: G, id: number): void {
  const f = g.x.war.flags;
  delete f[`ux${id}`]; delete f[`uy${id}`]; delete f[`un${id}`];
}

function onward(g: G, c: C, to: P): void {
  const next = c.path[0] ?? openTile(g, to.x, to.y);
  c.x = next.x; c.y = next.y;
  halt(c);
}

export function stepUnstick(g: G): void {
  if (g.x.tick % (EVERY * 10) !== 0) return;
  for (const c of g.companies) {
    // a war party that is shooting it out is where it means to be
    const to = c.side === 'town' ? (c.doing === 'march' ? c.post : null)
      : c.march && !g.companies.some((o) => o.side !== c.side && o.men > 0 && dist(c, o) <= 8) ? c.march : null;
    if (!to || dist(c, to) <= 2) forget(g, c.id);
    else if (stuck(g, c.id, c)) onward(g, c, to);
  }
  for (const s of g.ships) {
    if (!s.to || dist(s, s.to) <= 2 || threats(g).length > 0 && s.side === 'town') forget(g, s.id);
    else if (stuck(g, s.id, s)) { s.x = s.to.x; s.y = s.to.y; delete g.x.war.wake[s.id]; }
  }
}
