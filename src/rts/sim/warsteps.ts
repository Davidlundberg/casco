/**
 * What war chapters ask of the companies. Each chapter keeps its own companies (slot 0, 1, 2) so that two chapters open
 * at once never pull the same men two ways.
 */
import type { Goal, P, PlaceId } from '../types';
import { COMPANY, POP, TROOPS } from './balance';
import { trainCost } from './ages';
import { nearestEnemy } from './companies';
import { openTile } from './path';
import { dist, footCompanies, pop, townCompanies, working, type C, type G } from './state';
import { build, look, mark, staked, type Step } from './steps';
import { bandAlive, type Scene } from './war';

export const spot = (g: G, p: P): P => openTile(g, Math.floor(p.x), Math.floor(p.y));
export const at = (g: G, id: PlaceId) => g.places.find((p) => p.id === id)!;

const reserved = (g: G) => new Set(Object.entries(g.x.war.flags).filter(([k]) => k.startsWith('co_')).map(([, v]) => v));
export const free = (g: G): C[] => { const r = reserved(g); return footCompanies(g).filter((c) => c.reform <= 0 && c.doing !== 'retreat' && c.doing !== 'refill' && !r.has(c.id)); };

/** the company this chapter has in its slot, taking a free one near `near` if it has none */
export function detail(g: G, ch: string, slot: number, near: P): C | null {
  const key = `co_${ch}_${slot}`;
  let c = townCompanies(g).find((q) => q.id === g.x.war.flags[key]) ?? null;
  if (!c) {
    c = free(g).sort((a, b) => dist(a, near) - dist(b, near))[0] ?? null;
    if (c) g.x.war.flags[key] = c.id; else delete g.x.war.flags[key];
  }
  return c;
}
export function release(g: G, ch: string): void {
  for (const k of Object.keys(g.x.war.flags)) if (k.startsWith(`co_${ch}_`)) delete g.x.war.flags[k];
}

export function raiseGoal(g: G): Goal {
  const post = g.buildings.find((b) => b.type === 'garrison' && working(b));
  if (!post) return build('garrison', 'Build a garrison house');
  if (post.queue.length || footCompanies(g).length >= COMPANY.max) return { id: 'watch', text: 'Wait for your companies', lead: { open: 'look', at: { x: post.x, y: post.y } } };
  if (!trainCost(g, 'company').can.ok) {
    // never a tap that does nothing: say what is wanting, room or stores
    const p = pop(g);
    if (p.now + POP.company > p.max && p.max < POP.cap) return staked(g, 'house') ?? build('house', 'Build a house: no room for recruits');
    const short = g.stores.food < (COMPANY.cost.food ?? 0) ? 'food' : 'coin';
    return { id: 'save', text: `Gather ${short} for a company`, lead: { open: 'workers', store: short } };
  }
  return { id: 'company', text: 'Raise another company', lead: { open: 'select', id: post.id } };
}

const resting = (c: C) => c.reform > 0 || c.doing === 'retreat' || c.doing === 'refill';
const order = (c: C, to: P, text: string): Goal => ({ id: 'march', text, lead: { open: 'select', id: c.id }, order: { who: { kind: 'company', id: c.id }, to: { kind: 'ground', x: to.x, y: to.y } } });

/** march the slot's company there; null when it stands there */
export function send(g: G, ch: string, slot: number, to: P, text: string, near = 3): Goal | null {
  const c = detail(g, ch, slot, to);
  if (!c) return raiseGoal(g);
  if (resting(c)) return look(`${c.name} is refilling`, c);
  if (dist(c, to) <= near) return null;
  const goal = spot(g, to);
  if (c.doing === 'fight' || (c.doing === 'march' && dist(c.post, goal) <= 1.5)) return look(text, to);
  return order(c, goal, text);
}

/** break a band that stands its ground */
export function assault(g: G, ch: string, slot: number, foe: C, text: string): Goal {
  const c = detail(g, ch, slot, foe);
  if (!c) return raiseGoal(g);
  if (resting(c)) return look(`${c.name} is refilling`, c);
  if (c.volley <= 0 && nearestEnemy(g, c, TROOPS[c.kind].range)) return { id: 'volley', text: 'Volley!', lead: { open: 'select', id: c.id } };
  if (c.target === foe.id) return look(text, foe);
  return { id: 'attack', text, lead: { open: 'select', id: c.id }, order: { who: { kind: 'company', id: c.id }, to: { kind: 'company', id: foe.id } } };
}

/** a work at the mark, or at the nearest open ground if something has been built on the mark since */
export function dug(g: G, p: P): boolean {
  const near = spot(g, p);
  return g.buildings.some((b) => { const m = { x: b.x + 0.5, y: b.y + 0.5 }; return b.type === 'breastwork' && !b.ruin && (dist(m, p) <= 3 || dist(m, near) <= 3); });
}
export function digAt(g: G, ch: string, slot: number, p: P, text: string): Goal | null {
  if (dug(g, p)) return null;
  const c = detail(g, ch, slot, p);
  if (!c) return raiseGoal(g);
  if (c.doing === 'dig') return look('They are digging', c);
  const to = spot(g, p);
  return send(g, ch, slot, to, text, 1.6) ?? { id: 'dig', text, lead: { open: 'select', id: c.id }, dig: c.id };
}

/** a building of the chapter's own, so that the town grows while the war goes on */
export const grow = (text: string, done: (g: G) => boolean, goal: (g: G) => Goal | null): Step => ({ text, done, goal });

/** visit the marks one after another with one company */
export const visit = (ch: string, slot: number, text: string, list: P[], label: string): Step => ({
  text,
  done(g, s) {
    const i = list.findIndex((_, k) => !s.v[`m${k}`]);
    if (i < 0) return true;
    const c = detail(g, ch, slot, list[i]);
    if (c && dist(c, spot(g, list[i])) <= 3) s.v[`m${i}`] = 1;
    return false;
  },
  goal(g, s) {
    const i = list.findIndex((_, k) => !s.v[`m${k}`]);
    return i < 0 ? null : send(g, ch, slot, list[i], text, 2.5);
  },
  marks: (g, s) => list.map((p, i) => mark(`${ch}${i}`, spot(g, p), 'goal', label, s.v[`m${i}`] === 1)),
});

/** what is left of the bands a step put on the map, kept under keys b0, b1, ... */
export const standing = (g: G, s: Scene): C[] => Object.keys(s.v).filter((k) => /^b\d+$/.test(k)).map((k) => bandAlive(g, s.v[k])).filter((c): c is C => !!c && c.doing !== 'leave');

/** break every band the step put on the map */
export const rout = (ch: string, slot: number, text: string, enter: (g: G, s: Scene) => C[], hands = 1): Step => ({
  text,
  enter(g, s) { enter(g, s).forEach((c, i) => { s.v[`b${i}`] = c.id; }); },
  done: (g, s) => !standing(g, s).length,
  // `hands` companies work at it side by side, each on the foe nearest to it
  goal(g, s) {
    let waiting: Goal | null = null;
    for (let i = slot; i < slot + hands; i++) {
      const c = detail(g, ch, i, standing(g, s)[0] ?? { x: 0, y: 0 });
      if (!c) continue;
      const foe = standing(g, s).sort((a, b) => dist(a, c) - dist(b, c))[0];
      const q = foe ? assault(g, ch, i, foe, text) : null;
      if (q && q.id !== 'watch') return q;
      waiting ??= q;
    }
    return waiting;
  },
  marks: (g, s) => standing(g, s).map((c) => mark(`foe${c.id}`, c, 'danger', c.name)),
});

/** men on several marks at the same time; a mark stays covered a while after they move on */
export function together(ch: string, text: string, list: P[], label: string, quiet = 45, hold = 12): Step {
  return {
    text,
    tick(g, s, dt) {
      list.forEach((p, i) => { s.v[`q${i}`] = townCompanies(g).some((c) => c.men >= 1 && dist(c, spot(g, p)) <= 3.5) ? quiet : Math.max(0, (s.v[`q${i}`] ?? 0) - dt); });
      s.v.held = list.every((_, i) => s.v[`q${i}`] > 0) ? (s.v.held ?? 0) + dt : 0;
    },
    done: (_, s) => (s.v.held ?? 0) >= hold,
    goal(g, s) {
      let waiting: Goal | null = null;
      for (const [i, p] of list.entries()) {
        if (s.v[`q${i}`] > 0) continue;
        const q = send(g, ch, i, p, text, 3);
        if (q && q.id !== 'watch') return q;
        waiting ??= q;
      }
      return waiting ?? look(text, list[0]);
    },
    marks: (g, s) => list.map((p, i) => mark(`${ch}t${i}`, spot(g, p), 'stand', label, (s.v[`q${i}`] ?? 0) > 0)),
  };
}
