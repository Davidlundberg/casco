/**
 * The other side between chapters, from the Lexington road until the army sails: it marches on outlying farms and road
 * posts. What is lost stops sending stores until the town wins it back.
 */
import type { Goal, P, Post } from '../types';
import { fx, dist, note, threats, townCompanies, type C, type G } from './state';
import { hardness } from './hard';
import { rand } from './rng';
import { band, bandAlive } from './war';
import { openTile } from './path';
import { launch } from './boats';
import { closeRoute, robCart } from './trade';

const POSTS: Omit<Post, 'held'>[] = [
  { id: 'west', name: 'the west farm', x: 97, y: 99, kind: 'farm' },
  { id: 'south', name: 'the south farm', x: 108, y: 111, kind: 'farm' },
  { id: 'north', name: 'the river farm', x: 102, y: 81, kind: 'farm' },
  { id: 'lexroad', name: 'the Lexington road post', x: 86, y: 94, kind: 'road' },
  { id: 'farroad', name: 'the Connecticut road post', x: 74, y: 96, kind: 'road' },
];
const FROM: P[] = [{ x: 112, y: 64 }, { x: 122, y: 113 }, { x: 88, y: 70 }, { x: 90, y: 115 }, { x: 70, y: 80 }];
/** seconds between their moves */
const GAP = 210;

const atWar = (g: G) => g.chapters.done.lexington !== undefined && g.chapters.done.saratoga === undefined;
const raider = (g: G, p: Post): C | null => (g.x.war.flags[`raid_${p.id}`] ? bandAlive(g, g.x.war.flags[`raid_${p.id}`]) : null);

function onPost(g: G): boolean {
  const held = (g.posts ?? []).filter((p) => p.held && !raider(g, p));
  if (!held.length) return false;
  const p = held[Math.floor(rand(g) * held.length)];
  const from = FROM.filter((q) => dist(q, p) > 14).sort((a, b) => dist(a, p) - dist(b, p))[0];
  const c = band(g, 'regulars', from, 9, { march: p, name: 'Foraging party' });
  g.x.war.flags[`raid_${p.id}`] = c.id;
  note(g, `Regulars are marching on ${p.name}.`, 'bad', p);
  return true;
}

/** a trade wagon on the road is stopped; trade.ts gives the town a minute to reach it */
function onWagon(g: G): boolean {
  const list = g.carts.filter((c) => c.side === 'town' && c.kind === 'wagon' && c.route !== null);
  return list.length > 0 && robCart(g, list[Math.floor(rand(g) * list.length)].id);
}

/** a sloop comes out after one of the trading vessels */
function onShip(g: G): boolean {
  const list = g.ships.filter((q) => q.side === 'town' && g.routes.some((r) => r.by === 'ship') && !g.x.war.flags[`ours${q.id}`]);
  if (!list.length || g.chapters.done.dorchester !== undefined) return false;
  const prey = list[Math.floor(rand(g) * list.length)];
  const s = launch(g, 'sloopofwar', 'foe', { x: prey.x + 14, y: prey.y - 8 }, 60);
  g.x.war.flags[`hunt${s.id}`] = prey.id;
  note(g, 'A sloop of war is hunting one of your vessels.', 'bad', s);
  return true;
}

const FORT = 'ticonderoga';
const fortRaider = (g: G) => (g.x.war.flags.fortraid ? bandAlive(g, g.x.war.flags.fortraid) : null);
const fortOf = (g: G) => g.places.find((p) => p.id === FORT)!;

export function loseFort(g: G, why: string): void {
  const fort = fortOf(g);
  if (fort.holder !== 'town') return;
  fort.holder = 'british';
  fort.hp = fort.maxHp;
  g.x.war.flags.refort = 0;
  note(g, why, 'bad', fort);
}

/** an empty fort is one they will try to take back */
function onFort(g: G): boolean {
  const fort = fortOf(g);
  if (fort.holder !== 'town' || g.chapters.done.ticonderoga === undefined || fortRaider(g)) return false;
  const c = band(g, 'regulars', { x: fort.x + 16, y: fort.y - 6 }, 11, { march: { x: fort.x, y: fort.y + 3 }, name: 'Relief column' });
  g.x.war.flags.fortraid = c.id;
  note(g, `A column is marching to take back ${fort.name}.`, 'bad', fort);
  return true;
}

const MOVES = [onPost, onWagon, onPost, onFort, onShip];
const ROADS_WEST = ['springfield', 'albany', 'mohican', 'mohawk', 'oneida'] as const;

export function stepEnemy(g: G, dt: number): void {
  if (!atWar(g)) return;
  const f = g.x.war.flags;
  // until the army sails they strike at the farms too; after that only at the trade and the forts
  const near = g.chapters.done.dorchester === undefined;
  if (!g.posts?.length) {
    g.posts = POSTS.map((p) => ({ ...p, ...openTile(g, p.x, p.y), held: true }));
    f.enemyAt = g.time + 100;
    note(g, 'Outlying farms and road posts now send stores in. Guard them.', 'plain');
  }
  if (g.time >= f.enemyAt) {
    f.enemyAt = g.time + GAP * hardness(g).wait;
    for (let i = 0; i < MOVES.length; i++) {
      const move = MOVES[((f.moves ?? 0) + i) % MOVES.length];
      if ((move === onPost && !near) || !move(g)) continue;
      f.moves = (f.moves ?? 0) + i + 1;
      break;
    }
  }
  const fort = fortOf(g);
  const held = (p: P, r: number) => townCompanies(g).some((q) => q.men >= 1 && dist(q, p) <= r);
  const raid = fortRaider(g);
  if (raid && raid.doing !== 'leave' && dist(raid, { x: fort.x, y: fort.y + 3 }) <= 2.5 && !held(fort, 9 + (fort.men > 0 ? 6 : 0))) {
    // a garrison left behind holds them off once
    if (fort.men > 0) { fort.men = 0; note(g, `The garrison at ${fort.name} has held them off, and is spent.`, 'plain', fort); }
    else loseFort(g, `${fort.name} is taken back.`);
    raid.march = null;
    raid.doing = 'leave';
  }
  if (g.chapters.done.ticonderoga !== undefined && fort.holder === 'british' && !g.chapters.open.northern) {
    f.refort = held({ x: fort.x, y: fort.y + 3 }, 3.5) && !threats(g).some((c) => dist(c, fort) <= 8) ? (f.refort ?? 0) + dt : 0;
    if (f.refort >= 15) { fort.holder = 'town'; fort.hp = fort.maxHp; note(g, `${fort.name} is ours again.`, 'good', fort); }
  }
  for (const p of g.posts) {
    if (p.held) {
      if (near) { if (p.kind === 'farm') g.stores.food += 0.5 * dt; else g.stores.coin += 0.35 * dt; }
      const c = raider(g, p);
      if (c && c.doing !== 'leave' && dist(c, p) <= 2.5 && !held(p, 7)) {
        p.held = false;
        c.march = null;
        c.doing = 'leave';
        f[`re_${p.id}`] = 0;
        fx(g, { t: 'burned', x: p.x, y: p.y, type: 'field' });
        note(g, `We have lost ${p.name}.`, 'bad', p);
        // a road post lost cuts the road behind it
        if (p.kind === 'road') {
          for (const id of ROADS_WEST) closeRoute(g, id);
          note(g, 'The western road is cut. No wagon gets through.', 'bad', p);
        }
      }
      continue;
    }
    const there = held(p, 3) && !threats(g).some((c) => dist(c, p) <= 8);
    f[`re_${p.id}`] = there ? (f[`re_${p.id}`] ?? 0) + dt : 0;
    if (f[`re_${p.id}`] >= 8) { p.held = true; note(g, `${p.name[0].toUpperCase()}${p.name.slice(1)} is ours again.`, 'good', p); }
  }
}

/** what a company with nothing else to do might see to */
export function postGoal(g: G, free: C[]): Goal | null {
  const open = (g.posts ?? []).filter((p) => !p.held || !!raider(g, p));
  // one already gone to such a post is left to finish there, or two losses would pull it back and forth
  const idle = free.filter((c) => !open.some((p) => dist(c.post, p) <= 3));
  for (const p of open) {
    if (free.some((c) => dist(c.post, p) <= 3)) continue;
    const c = idle.filter((q) => dist(q, p) < (p.held ? 40 : 60)).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (c) return { id: 'march', text: `${p.held ? 'Defend' : 'Win back'} ${p.name}`, lead: { open: 'select', id: c.id }, order: { who: { kind: 'company', id: c.id }, to: { kind: 'ground', x: p.x, y: p.y } } };
  }
  return null;
}
