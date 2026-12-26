import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import { grids } from '../../src/rts/sim/path';
import { LANES, PARTNERS, attackCart, attackShip, riderArrived, robCart, sendRider, type TradeTo } from '../../src/rts/sim/trade';
import { asG, idx, type G } from '../../src/rts/sim/state';

const run = (g: G, s: number, until?: () => boolean) => {
  for (let t = 1; t <= s; t++) { sim.step(g, 1); if (until?.()) return t; }
  return Infinity;
};
function town(seed = 1): G {
  const g = asG(sim.create(seed));
  g.stores = { food: 400, timber: 400, coin: 300, powder: 0 };
  for (const p of g.places) if (p.kind !== 'sea') p.known = true;
  sim.build(g, 'wharf');
  run(g, 90, () => g.buildings.some((b) => b.type === 'wharf' && b.built >= 1));
  return g;
}

describe('trade', () => {
  it('lays every lane on open ground or open water', () => {
    const g = asG(sim.create(1));
    const { town: nav } = grids(g);
    for (const to of Object.keys(LANES) as TradeTo[]) {
      const lane = LANES[to], sea = PARTNERS[to].by === 'ship';
      for (let i = 1; i < lane.length; i++) {
        const a = lane[i - 1], b = lane[i], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2);
        for (let k = 0; k <= n; k++) {
          const x = Math.floor(a.x + ((b.x - a.x) * k) / n), y = Math.floor(a.y + ((b.y - a.y) * k) / n);
          if (sea) expect(g.terrain[idx(x, y)], `${to} ${x},${y}`).toBe('water');
          else expect(nav.weight[idx(x, y)] > 0 || Math.hypot(x - 111, y - 92) < 3, `${to} ${x},${y} ${g.terrain[idx(x, y)]}`).toBe(true);
        }
      }
    }
  });

  it('sends a wagon out and back by itself until called off', () => {
    const g = town();
    expect(sim.placeDo(g, 'massachusett', 'trade')).toBe('The wagon is being loaded.');
    const food = () => g.routes[0].earned;
    expect(run(g, 120, () => food() > 0)).toBeLessThan(60);
    expect(g.carts.filter((c) => c.route === g.routes[0].id)).toHaveLength(1);
    run(g, 120);
    expect(g.routes[0].earned).toBeGreaterThanOrEqual(110);
    expect(g.nations.find((n) => n.id === 'massachusett')!.standing).toBeGreaterThan(5);
    expect(sim.placeDo(g, 'massachusett', 'stoptrade')).toBe('The route is closed.');
    expect([g.routes.length, g.carts.length]).toEqual([0, 0]);
  });

  it('carries on the same after a save in the middle of a route', () => {
    const g = town();
    sim.placeDo(g, 'albany', 'trade');
    sim.placeDo(g, 'indies', 'trade-bold');
    run(g, 47);
    const h = asG(sim.load(sim.save(g))!);
    run(g, 200); run(h, 200);
    expect(sim.save(h)).toBe(sim.save(g));
    expect(g.ships).toHaveLength(1);
  });

  it('brings more from the bold voyage, and can lose the ship', () => {
    expect(PARTNERS.indies.bold!.back.coin!).toBeGreaterThan(PARTNERS.indies.deal.back.coin! * 2);
    const g = town();
    sim.placeDo(g, 'banks', 'trade-bold');
    run(g, 20);
    expect(attackShip(g, g.ships[0].id, 500)).toBe(true);
    expect(g.ships).toHaveLength(0);
    g.stores = { food: 400, timber: 400, coin: 300, powder: 0 };
    expect(run(g, 60, () => g.ships.length === 1)).toBeLessThan(60);
  });

  it('saves a stopped wagon if a company reaches it, and loses the load if not', () => {
    const g = town();
    sim.placeDo(g, 'massachusett', 'trade');
    run(g, 12);
    const cart = g.carts[0];
    expect(robCart(g, cart.id)).toBe(true);
    expect(g.routes[0].safe).toBe(false);
    const c = g.companies[0];
    c.x = cart.x; c.y = cart.y; c.post = { x: c.x, y: c.y }; c.doing = 'hold';
    run(g, 2);
    expect(g.routes[0].safe).toBe(true);
    c.x = 112; c.y = 97; c.post = { x: 112, y: 97 };
    run(g, 5);
    robCart(g, cart.id);
    run(g, 62);
    expect(g.notes.some((n) => n.text === 'The robbers have taken the load.')).toBe(true);
    expect(attackCart(g, cart.id, 500)).toBe(true);
    expect(g.carts).toHaveLength(0);
  });

  it('sends a rider who gets there', () => {
    const g = asG(sim.create(1));
    expect(sendRider(g, 'lexington')).toBe(true);
    expect(run(g, 30, () => riderArrived(g, 'lexington'))).toBeLessThan(15);
    expect(g.carts).toHaveLength(0);
  });
});
