import { describe, expect, it } from 'vitest';
import { sim } from '../../src/cause/sim';
import { hid } from '../../src/cause/sim/lib';
import { CROWN, PLACE_IDS } from '../../src/cause/sim/data';
import type { Game } from '../../src/cause/types';
import { company, end, ok, season, seatAll, set, shutPort, start, toOrders } from './cause-help';

describe('the start', () => {
  it('holds Boston, Concord and Worcester with two companies and patience whole', () => {
    const g = sim.create(1, 'fair');
    expect(g.phase).toBe('card');
    expect(g.when).toBe('Summer 1773');
    expect(PLACE_IDS.filter((p) => g.places[p].held).sort()).toEqual(['boston', 'concord', 'worcester']);
    expect(g.goal.title).toBe('You hold 3 of 13. You need 9.');
    expect(g.coin).toBe(24);
    expect(g.patience).toBe(4);
    expect(g.forces.filter((f) => f.side === 'us').map((f) => f.men)).toEqual([500, 500]);
    expect(g.intents.every((i) => i.kind === 'pressure')).toBe(true);
    expect(g.goal.hint!.text.length).toBeGreaterThan(20);
  });
});

describe('acts', () => {
  it('always says why something cannot be done, and never refuses for coin', () => {
    const g = start();
    g.coin = 0;
    for (const piece of sim.pieces(g)) {
      for (const a of sim.acts(g, piece)) expect(a.places.length > 0 || !!a.blocked, `${piece} ${a.act}`).toBe(true);
      for (const o of sim.options(g, piece)) {
        expect(o.blocked === null || o.blocked.length > 8).toBe(true);
        // to enlist men is the one order paid for at once
        if (o.act !== 'enlist') expect(o.blocked ?? '').not.toMatch(/coin/i);
      }
    }
    expect(sim.give(g, 'adams:rouse:ticonderoga')).toMatch(/taken/);
    expect(sim.give(g, 'nobody:speak:salem')).toBeTruthy();
    expect(sim.build(g, 'boston', 'wharf')).toMatch(/coin/);
  });

  it('speaks, rouses, steadies, calms, sends letters and sways', () => {
    const g = start();
    g.places.salem.support = 0;
    g.places.providence.support = 1;
    g.patience = 4;
    hid(g).calm = { weight: 2, until: null };
    ok(g, 'adams:rouse:salem');
    ok(g, 'jadams:steady:providence');
    ok(g, 'franklin:calm:london');
    ok(g, 'revere:sway:gloucester');
    hid(g).press = [];
    const gl = g.places.gloucester.support;
    sim.end(g);
    expect(g.places.salem.support).toBe(2);
    expect(g.places.gloucester.support).toBeGreaterThanOrEqual(gl + 1);
    expect(g.places.providence.support).toBeGreaterThanOrEqual(2);
    expect(g.patience).toBe(3);
    expect(g.half).toBe(true);
    toOrders(g);
    ok(g, 'franklin:letters:london');
    season(g);
  });

  it('opens trade with an envoy and puts the question the second time', () => {
    const g = start();
    ok(g, 'adams:envoy:oneida');
    season(g);
    expect(g.nations.oneida.trade).toBe(true);
    ok(g, 'adams:envoy:oneida');
    end(g);
    sim.read(g);
    expect(g.card!.id).toBe('oneida');
    g.coin = 50;
    expect(sim.answer(g, 'respect')).toBeNull();
    expect(g.nations.oneida.promise).toBe('given');
    sim.read(g);
    toOrders(g);
    expect(g.phase).toBe('orders');
    expect(sim.give(g, 'adams:envoy:oneida')).toMatch(/answer/);
  });

  it('does the secret work, and the caught are held three seasons', () => {
    const g = start(3);
    g.patience = 3;
    g.places.concord.store = 'us';
    for (const key of ['revere:hide:concord', 'revere:burn:salem', 'revere:steal:portsmouth']) {
      const copy = sim.load(sim.save(g))!;
      ok(copy, key);
      sim.end(copy);
      expect(copy.beats.some((b) => b.kind === 'secret'), key).toBe(true);
    }
    expect(sim.give(g, 'revere:spike:boston')).toMatch(/regulars/);
    expect(sim.give(g, 'revere:watch:boston')).toMatch(/regulars/);
    for (const key of ['revere:watch:boston', 'revere:spike:boston']) {
      const base = shutPort(start(3));
      ok(base, key);
      end(base);
      expect(base.beats.some((b) => b.kind === 'secret'), key).toBe(true);
    }
    let caught = false;
    for (let seed = 1; seed < 20 && !caught; seed++) {
      const c = start(seed);
      c.patience = 3;
      ok(c, 'adams:burn:salem');
      season(c);
      if (c.people.adams.heldUntil !== null) {
        caught = true;
        expect(sim.pieces(c)).not.toContain('adams');
        for (let i = 0; i < 3; i++) season(c);
        expect(sim.pieces(c)).toContain('adams');
      }
    }
    expect(caught).toBe(true);
  });

  it('routes, raises, guns, fortifies, commands, warns and goes to the Congress', () => {
    const g = start();
    g.patience = 4;
    seatAll(g, 'hancock');
    ok(g, 'hancock:route:boston');
    ok(g, 'muster:raise:boston');
    season(g);
    expect(g.places.boston.route).toBe(true);
    expect(g.forces.some((f) => f.name === 'Boston militia')).toBe(true);
    expect(sim.ledger(g).some((l) => l.text.startsWith('Trade route'))).toBe(true);
    seatAll(g, 'warren', 'franklin');
    const before = g.forces.find((f) => f.id === company(g, 'Concord'))!.men;
    ok(g, 'warren:raise:concord');
    season(g);
    expect(g.forces.find((f) => f.id === company(g, 'Concord'))!.men).toBeGreaterThanOrEqual(before + 300);
    g.places.ticonderoga.held = true;
    hid(g).flags.push('cannon');
    season(g);
    seatAll(g, 'knox', 'jadams');
    season(g);
    seatAll(g, 'washington', 'revere');
    g.places.ticonderoga.held = true;
    expect(sim.seat(g, 'franklin', 'adams')).toBeTruthy();
    set(g, 'salem', 2);
    sim.undo(g, 'nobody');
    g.forces.find((f) => f.id === company(g, 'Concord'))!.at = 'concord';
    g.forces.find((f) => f.id === company(g, 'Worcester'))!.at = 'worcester';
    sim.undo(g, 'nobody');
    ok(g, 'knox:guns:concord');
    ok(g, 'washington:command:worcester');
    ok(g, 'hancock:route:salem');
    end(g);
    expect(g.forces.find((f) => f.at === 'concord' && f.side === 'us')!.guns).toBe(true);
    expect(g.places.salem.route).toBe(true);
    toOrders(g);
    ok(g, 'adams:congress:philadelphia');
    expect(sim.ledger(g).some((l) => l.text.includes('Congress') && l.coin === 10)).toBe(!g.war);
  });

  it('warns a town the Crown marches on, and Franklin cannot speak until he is home', () => {
    const g = start();
    expect(sim.give(g, 'franklin:speak:salem')).toMatch(/London/);
    expect(sim.give(g, 'revere:warn:concord')).toMatch(/marching/);
    shutPort(g);
    const goal = g.intents.find((i) => i.kind === 'march')!.path.at(-1)!;
    ok(g, `revere:warn:${goal}`);
    sim.end(g);
    expect(g.beats.some((b) => b.text.includes('twice as many townsmen'))).toBe(true);
  });

  it('marches, stays, digs and seizes', () => {
    const g = start();
    const c = company(g, 'Concord'), w = company(g, 'Worcester');
    set(g, 'cambridge', 1);
    ok(g, `${c}:march:cambridge`);
    ok(g, `${w}:dig:worcester`);
    season(g);
    expect(g.forces.find((f) => f.id === c)!.at).toBe('cambridge');
    expect(g.places.worcester.works).toBe(1);
    ok(g, `${c}:march:salem`);
    season(g);
    ok(g, `${c}:march:portsmouth`);
    season(g);
    g.patience = 4;
    g.places.portsmouth.store = 'crown';
    ok(g, `${c}:seize:portsmouth`);
    end(g);
    expect(g.places.portsmouth.store).toBe('us');
    expect(g.beats.filter((b) => b.kind === 'london').map((b) => b.text).join()).toMatch(/seize the powder/);
    expect(g.patience).toBe(3);
  });
});

describe('towns, port and war', () => {
  it('a company holds a town and leaving gives it up', () => {
    const g = start();
    const c = company(g, 'Concord');
    set(g, 'plymouth', 0);
    set(g, 'cambridge', 1);
    ok(g, `${c}:march:cambridge`);
    season(g);
    expect(g.places.cambridge.held).toBe(true);
    ok(g, `${c}:march:plymouth`);
    season(g);
    expect(g.places.plymouth.held).toBe(true);
  });

  it('warns a full season ahead, shuts the port no sooner than spring 1774, and opens it again at three', () => {
    for (const first of [0, 1, 4]) {
      const g = start();
      g.turn = first;
      g.patience = 2;
      let seen = 0;
      expect(sim.options(g, 'franklin').find((o) => o.act === 'calm')).toBeDefined();
      for (; !g.shut; season(g)) {
        g.patience = 2;
        if (g.warning) seen++;
        end(g);
        if (!g.shut) expect(g.warning).toMatch(/^From .* London shuts the port of Boston, and 1,600 regulars take over/);
      }
      expect(g.turn).toBeGreaterThanOrEqual(Math.max(3, first + 2));
      expect(seen).toBeGreaterThanOrEqual(1);
    }
    const g = start();
    shutPort(g);
    expect(g.forces.find((f) => f.role === 'garrison')!.men).toBe(CROWN.fair.garrison.shut);
    expect(g.places.boston.held).toBe(false);
    expect(g.war).toBe(false);
    expect(g.intents.some((i) => i.kind === 'march')).toBe(true);
    g.patience = 3;
    end(g);
    expect(g.shut).toBe(false);
    expect(g.forces.some((f) => f.role === 'garrison')).toBe(false);
  });

  it('leaves the port open when a step is won back in time', () => {
    const g = start();
    g.patience = 2;
    end(g);
    expect(g.warning).toMatch(/Win back a step/);
    toOrders(g);
    g.patience = 3;
    end(g);
    expect(g.warning).toBeNull();
    expect(g.beats.some((b) => 'text' in b && b.text.includes('leaves the port of Boston open'))).toBe(true);
    for (let i = 0; i < 3; i++) { toOrders(g); g.patience = 3; end(g); expect(g.shut).toBe(false); }
  });

  it('goes to war at none, grows the garrison and sends columns', () => {
    const g = start(5), { garrison } = CROWN.fair;
    shutPort(g);
    g.patience = 1;
    hid(g).shutSince = -CROWN.fair.grace;
    set(g, 'salem', 0);
    ok(g, 'adams:rouse:salem');
    season(g);
    expect(g.war).toBe(true);
    const men = (): number => g.forces.find((f) => f.role === 'garrison')!.men;
    expect(men()).toBeLessThanOrEqual(garrison.war + garrison.grows);
    expect(men()).toBeGreaterThan(garrison.war / 2);
    if (g.season === 'winter') { expect(g.intents.some((i) => i.kind === 'march')).toBe(false); season(g); }
    expect(g.intents.find((i) => i.kind === 'march')!.path[0]).toBe('boston');
    // the men lost on the roads stay lost, until ships bring more, and then it is said
    for (let i = 0, was = men(); i < 6; i++, was = men()) {
      end(g);
      if (men() > was) expect(g.beats.some((b) => 'text' in b && /[Ss]hips bring/.test(b.text)), `${was} to ${men()}`).toBe(true);
      expect(men()).toBeLessThanOrEqual(garrison.most);
      toOrders(g);
    }
  });

  it('cannot come to war by bold acts until the port has been shut for a while', () => {
    for (const level of ['easy', 'fair', 'hard'] as const) {
      const g = start(5, level);
      g.patience = 1;
      hid(g).shutSince = 0;
      for (; g.turn < CROWN[level].grace; season(g)) {
        set(g, 'salem', 0);
        g.patience = Math.min(g.patience, 1);
        expect(sim.options(g, 'adams').find((o) => o.key === 'adams:rouse:salem')!.does).toMatch(/No cost now: London cannot lose more patience yet/);
        ok(g, 'adams:rouse:salem');
        end(g);
        expect(g.war, `${level} ${g.turn}`).toBe(false);
        expect(g.beats.some((b) => b.text.includes('not ready for war'))).toBe(true);
      }
    }
  });

  it('is war at once when we attack the regulars', () => {
    const g = start(2);
    shutPort(g);
    g.patience = 2;
    const c = company(g, 'Concord');
    expect(sim.options(g, c).find((o) => o.place === 'boston')!.does).toBe('Attack the regulars at Boston. This starts the war.');
    expect(sim.options(g, c).find((o) => o.place === 'boston')!.warning).toBe('This starts the war.');
    ok(g, `${c}:march:boston`);
    end(g);
    expect(g.war).toBe(true);
  });

  it('keeps fewer posts and columns out than the level allows, and posts go home', () => {
    for (const level of ['easy', 'fair', 'hard'] as const) for (let seed = 1; seed <= 12; seed++) {
      const g = start(seed, level), since = new Map<string, number>();
      hid(g).shutSince = -9;
      g.patience = 1;
      set(g, 'salem', 0);
      sim.give(g, 'adams:rouse:salem');
      while (g.phase !== 'end') {
        end(g);
        const posts = g.forces.filter((f) => f.role === 'post' && f.id !== 'fort');
        expect(posts.length).toBeLessThanOrEqual(CROWN[level].posts);
        expect(g.intents.filter((i) => i.kind === 'march').length).toBeLessThanOrEqual(CROWN[level].columns);
        for (const f of posts) { since.set(f.id, since.get(f.id) ?? g.turn); expect(g.turn - since.get(f.id)!).toBeLessThan(CROWN[level].stay); }
        toOrders(g);
      }
    }
  });

  it('forecasts the fight it then fights, and survives a save in the middle', () => {
    const g = start(2);
    const c = company(g, 'Concord'), w = company(g, 'Worcester');
    g.forces.find((f) => f.id === c)!.at = 'springfield';
    g.forces.find((f) => f.id === w)!.at = 'springfield';
    g.patience = 1;
    ok(g, `${c}:march:ticonderoga`);
    ok(g, `${w}:march:ticonderoga`);
    const fore = sim.preview(g, 'ticonderoga', [])!;
    const snapshot = sim.save(g);
    expect(sim.preview(g, 'ticonderoga', [])).toEqual(fore);
    expect(sim.save(g)).toBe(snapshot);
    sim.end(g);
    expect(g.phase).toBe('battle');
    expect(g.battle!.preview).toEqual(fore);
    expect(sim.order(g, 0, 'hold')).toMatch(/command/);
    sim.command(g);
    sim.round(g);
    const loaded = sim.load(sim.save(g))!;
    expect(loaded).not.toBeNull();
    for (const x of [g, loaded]) { sim.leave(x); sim.leaveField(x); }
    expect(sim.save(loaded)).toBe(sim.save(g));
  });

  it('fights several times in one season and keeps the queue through a save', () => {
    let seen = 0;
    for (let seed = 1; seed < 60 && seen < 2; seed++) {
      const g = start(seed);
      const c = company(g, 'Concord'), w = company(g, 'Worcester');
      g.forces.find((f) => f.id === c)!.at = 'springfield';
      g.forces.push({ id: 'p2', side: 'crown', name: 'The post at Salem', short: 'Post', at: 'salem', men: 100, drill: 0, armed: false, guns: false, role: 'post' });
      g.forces.find((f) => f.id === w)!.at = 'charlestown';
      g.war = true;
      g.patience = 0;
      ok(g, `${c}:march:ticonderoga`);
      ok(g, `${w}:march:salem`);
      sim.end(g);
      let n = 0, x = g;
      while (x.phase === 'battle') { x = sim.load(sim.save(x))!; sim.leave(x); sim.leaveField(x); n++; }
      expect(x.phase).toBe('news');
      seen = Math.max(seen, n);
    }
    expect(seen).toBeGreaterThanOrEqual(2);
  });
});

describe('columns, stores and numbers', () => {
  const column = (g: Game): void => {
    shutPort(g);
    for (const f of g.forces) if (f.side === 'us') f.at = 'plymouth';
    for (const p of Object.values(g.places)) p.built = [];
    hid(g).letters = null;
    g.places.concord.store = 'us';
    hid(g).marches = [{ id: 'colx', path: ['boston', 'cambridge', 'concord'], bySea: false, guess: 600, men: 650, why: 'for the stores' }];
    sim.undo(g, 'adams');
  };

  it('a column destroys a store it finds, and not one that was hidden', () => {
    const found = start();
    column(found);
    expect(found.intents.find((i) => i.id === 'colx')!.text).toMatch(/^About 600/);
    end(found);
    expect(found.places.concord.store).toBeNull();
    const hidden = start();
    column(hidden);
    ok(hidden, 'revere:hide:concord');
    end(hidden);
    expect(hidden.places.concord.store).toBe('us');
    expect(hidden.forces.some((f) => f.id === 'colx')).toBe(false);
  });

  it('raises companies to four and no further', () => {
    const g = start();
    for (const at of ['boston', 'cambridge'] as const) {
      set(g, at, 2);
      g.patience = 4;
      sim.undo(g, 'nobody');
      ok(g, `muster:raise:${at}`);
      season(g);
    }
    expect(g.forces.filter((f) => f.side === 'us').length).toBe(4);
    set(g, 'salem', 2);
    sim.undo(g, 'nobody');
    expect(sim.give(g, 'muster:raise:salem')).toMatch(/four/);
  });
});

describe('building', () => {
  it('allows two a season, takes them back, and pays for what stands', () => {
    const g = start();
    g.coin = 100;
    expect(sim.build(g, 'concord', 'market')).toBeNull();
    expect(sim.build(g, 'concord', 'market')).toBeNull();
    expect(g.coin).toBe(100 - 12 - 18);
    expect(g.buildsLeft).toBe(0);
    expect(sim.build(g, 'worcester', 'press')).toMatch(/Two buildings/);
    sim.unbuild(g, 'concord', 'market');
    sim.unbuild(g, 'concord', 'market');
    expect(g.coin).toBe(100);
    expect(g.places.concord.built.map((b) => b.kind)).toEqual(['cellars']);
    expect(sim.build(g, 'salem', 'market')).toMatch(/Hold/);
    expect(sim.build(g, 'worcester', 'press')).toBeNull();
    const view = sim.town(g, 'boston');
    expect(view.build.length).toBeGreaterThan(5);
    expect(view.people.length).toBeGreaterThan(0);
    expect(view.secret.length).toBeGreaterThan(0);
    expect(view.army.length).toBeGreaterThan(0);
    const coin = g.coin, due = g.income;
    season(g);
    expect(due).toBeGreaterThan(0);
    expect(g.coin).not.toBe(coin);
  });
});

describe('saves', () => {
  it('returns null for anything damaged', () => {
    for (const text of ['', 'x', '{}', 'null', '{"v":1,"level":"fair"}']) expect(sim.load(text)).toBeNull();
    const g = start();
    expect(sim.load(sim.save(g))).toEqual(JSON.parse(sim.save(g)));
  });
});
