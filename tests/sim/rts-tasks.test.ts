import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import { asG, type G } from '../../src/rts/sim/state';
import { OFFER, TASKS, current, type TasksState } from '../../src/rts/sim/tasks';

const open = (g: G) => (g.x.tasks as TasksState).open!;
const done = (g: G) => (g.x.tasks as TasksState).done!;

/** one company goes where the task points, and waits for what it hauls */
function guide(g: G, id: string): void {
  const now = current(g, id);
  if (!now) return;
  const c = g.companies[0];
  const cart = g.carts.find((q) => q.id === open(g)[id].cart);
  // fall back to collect what has been left behind
  const to = cart && Math.hypot(cart.x - c.x, cart.y - c.y) > 4 ? cart : now.at;
  if (Math.hypot(c.post.x - to.x, c.post.y - to.y) > 1 && Math.hypot(c.x - to.x, c.y - to.y) > 2) sim.order(g, { kind: 'company', id: c.id }, { kind: 'ground', x: to.x, y: to.y });
}

function play(id: string): { g: G; seconds: number } {
  const g = asG(sim.create(2));
  g.stores = { food: 900, timber: 900, coin: 900, powder: 0 };
  sim.step(g, 1);
  const s = g.x.tasks as TasksState;
  s.next = TASKS.findIndex((t) => t.id === id); s.at = 0;
  sim.step(g, 0.1);
  s.next = TASKS.length;
  const from = g.time;
  for (let t = 0; t < 900 && done(g)[id] === undefined; t += 2) { guide(g, id); sim.step(g, 2); if (g.event) sim.choose(g, g.event, 0); }
  return { g, seconds: g.time - from };
}

describe('side tasks', () => {
  it('has 12, each different', () => {
    expect(TASKS.length).toBe(12);
    expect(new Set(TASKS.map((t) => t.id)).size).toBe(12);
    expect(new Set(TASKS.map((t) => t.reward)).size).toBe(12);
  });

  it('can each be finished in a few minutes and leaves something behind', () => {
    const times: string[] = [];
    for (const t of TASKS) {
      const fresh = asG(sim.create(2));
      const { g, seconds } = play(t.id);
      times.push(`${t.id} ${(seconds / 60).toFixed(1)}`);
      expect(done(g)[t.id], t.id).toBeDefined();
      expect(seconds, t.id).toBeGreaterThan(100);
      expect(seconds, t.id).toBeLessThan(8 * 60);
      expect(g.carts.filter((c) => c.route === null), t.id).toHaveLength(0);
      expect(g.buildings.length + g.villagers.length + g.stores.coin + g.stores.powder, t.id).toBeGreaterThan(fresh.buildings.length + fresh.villagers.length);
    }
    console.log(`task minutes, played without a pause: ${times.join(', ')}`);
  }, 30_000);

  it('offers them one by one, no more than three at once, and keeps them through a save', () => {
    const g = asG(sim.create(1));
    for (let t = 0; t < 2400; t += 4) sim.step(g, 4);
    expect(Object.keys(open(g))).toHaveLength(OFFER.most);
    const id = 'wreck';
    g.stores.food = 500;
    let t = 0;
    for (; t < 600 && !(current(g, id)?.step === 1); t += 2) { guide(g, id); sim.step(g, 2); }
    expect(g.carts.some((c) => c.route === null)).toBe(true);
    const h = asG(sim.load(sim.save(g))!);
    for (let i = 0; i < 100; i += 2) { guide(g, id); sim.step(g, 2); guide(h, id); sim.step(h, 2); }
    expect(sim.save(h)).toBe(sim.save(g));
  });
});

describe('studies', () => {
  it('are 24 in pairs, and taking one closes the other', () => {
    expect(sim.TECH).toHaveLength(24);
    for (const t of sim.TECH as (typeof sim.TECH[number] & { closes: string })[]) {
      expect((sim.TECH.find((q) => q.id === t.closes) as typeof t).closes, t.id).toBe(t.id);
    }
    const g = asG(sim.create(1));
    g.stores = { food: 2000, timber: 2000, coin: 2000, powder: 0 };
    g.buildings.push({ ...g.buildings[0], id: g.next++, type: 'smithy', x: 100, y: 90, size: 2 });
    expect(sim.study(g, 'husbandry').ok).toBe(true);
    expect(sim.techCan(g, 'nets').why).toBe('Closed: you chose husbandry.');
    for (let t = 0; t < 40; t++) sim.step(g, 1);
    expect(g.tech).toEqual(['husbandry']);
    expect(sim.study(g, 'nets').ok).toBe(false);
  });
});
