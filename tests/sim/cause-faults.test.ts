/** Faults that reviewers found in the rules, each with the case that showed it. */
import { describe, expect, it } from 'vitest';
import { sim } from '../../src/cause/sim';
import { cardsOf, endingOf, nationCard } from '../../src/cause/sim/cards';
import { words } from '../../src/cause/sim/card-words';
import { LAST_TURN, PLACE_IDS } from '../../src/cause/sim/data';
import { fights, forecastFor } from '../../src/cause/sim/fight';
import { hid } from '../../src/cause/sim/lib';
import type { CardSpec } from '../../src/cause/sim/inner';
import type { Game, PlaceId } from '../../src/cause/types';
import { company, end, ok, season, seatAll, set, shutPort, start, toOrders } from './cause-help';

const option = (g: Game, key: string) => sim.options(g, key.split(':')[0]).find((o) => o.key === key)!;
const mine = (g: Game, name: string) => g.forces.find((f) => f.id === company(g, name))!;
const post = (g: Game, at: PlaceId, men = 100): void => {
  g.forces.push({ id: 'px', side: 'crown', name: 'The post', short: 'Post', at, men, drill: 0, armed: false, guns: false, role: 'post' });
};
/** deal one card now and answer it */
const deal = (g: Game, c: CardSpec, answer: string): void => {
  const at = g.turn;
  g.turn = [...Array(LAST_TURN + 1).keys()].find((t) => cardsOf(t).some((x) => x.id === c.id))!;
  g.card = { id: c.id, title: c.title, by: c.by, from: c.from ?? '', text: c.text, after: null, answers: c.answers.map((a) => ({ id: a.id, title: a.title, gains: [], costs: [], blocked: null })) };
  g.phase = 'card';
  expect(sim.answer(g, answer)).toBeNull();
  g.turn = at;
};
const card = (id: string, g: Game): CardSpec => {
  for (let t = 0; t <= LAST_TURN; t++) for (const c of cardsOf(t)) if (c.id === id && (!c.when || c.when(g))) return c;
  throw new Error(id);
};

describe('London', () => {
  it('counts the bold acts already ordered when it says what one more costs', () => {
    const g = start();
    g.patience = 2;
    hid(g).shutSince = -9;
    seatAll(g, 'warren');
    expect(option(g, 'adams:rouse:salem').does).toMatch(/falls a step\.$/);
    g.patience = 1;
    expect(option(g, 'adams:rouse:salem').does).toMatch(/None is left: it is war\.$/);
  });

  it('calls off the planned marches when an answer wins the port back', () => {
    const g = start(5);
    ok(g, 'adams:rouse:salem');
    g.patience = 2;
    shutPort(g);
    expect(g.intents.some((i) => i.kind === 'march')).toBe(true);
    const goal = g.intents.find((i) => i.kind === 'march')!.path.at(-1);
    expect(option(g, `revere:warn:${goal}`).blocked).toBeNull();
    g.patience = 2;
    deal(g, card('port', g), 'pay');
    expect(g.shut).toBe(false);
    expect(g.intents.some((i) => i.kind === 'march')).toBe(false);
    toOrders(g);
    expect(option(g, `revere:warn:${goal}`).blocked).toMatch(/No regulars are marching/);
    end(g);
    expect(g.beats.some((b) => /regulars (set out|march into)/.test(b.text))).toBe(false);
  });

  it('says that calming a wholly patient London wins nothing, and does not claim it in the news', () => {
    const g = start();
    g.patience = 4;
    expect(option(g, 'franklin:calm:london').does).toMatch(/as patient as it can be/);
    expect(sim.options(g, 'franklin').filter((o) => !o.blocked)[0].act).toBe('letters');
    ok(g, 'franklin:calm:london');
    end(g);
    expect(g.beats.some((b) => b.text.includes('softens'))).toBe(false);
  });

  it('takes the price of an answer from a town with a meeting house, which only stops the Crown', () => {
    const g = start();
    g.shut = true;
    g.forces.push({ ...g.forces[0], id: 'gx', side: 'crown', role: 'garrison', at: 'boston', men: 1500 });
    set(g, 'boston', 2);
    g.places.boston.built.push({ kind: 'meeting', level: 2, fresh: false });
    deal(g, card('march', g), 'spy');
    expect(g.places.boston.support).toBe(1);
  });
});

describe('companies on the move', () => {
  it('lets Washington command, Knox arm and Warren fill the men who march to a place', () => {
    const g = start(2), c = company(g, 'Concord');
    g.war = true;
    g.patience = 0;
    seatAll(g, 'washington');
    for (const id of ['knox', 'warren'] as const) Object.assign(g.people[id], { known: true, seated: true });
    post(g, 'cambridge');
    expect(option(g, 'washington:command:cambridge').blocked).toMatch(/Regulars hold/);
    ok(g, `${c}:march:cambridge`);
    ok(g, 'washington:command:cambridge');
    expect(sim.preview(g, 'cambridge', [])!.for).toContain('Washington commands: they fight 25% better');
    // the company that left is no longer there to command
    expect(option(g, 'washington:command:concord').blocked).toMatch(/No company/);
    sim.undo(g, c);
    expect(g.orders.some((o) => o.piece === 'washington' || o.piece === 'knox')).toBe(false);
    g.forces = g.forces.filter((f) => f.id !== 'fort');
    Object.assign(g.places.ticonderoga, { support: 2, held: true });
    ok(g, `${c}:march:springfield`);
    ok(g, 'knox:guns:springfield');
    expect(option(g, 'knox:guns:concord').blocked).toMatch(/needs a company/);
  });

  it('brings Washington back with the men who lose', () => {
    let lost = 0;
    for (let seed = 1; seed < 20 && !lost; seed++) {
      const g = start(seed), c = company(g, 'Concord');
      g.war = true;
      g.patience = 0;
      seatAll(g, 'washington');
      post(g, 'cambridge', 2500);
      ok(g, `${c}:march:cambridge`);
      ok(g, 'washington:command:cambridge');
      end(g);
      if (!g.forces.some((f) => f.id === 'px')) continue;
      lost++;
      expect(g.people.washington.at).not.toBe('cambridge');
    }
    expect(lost).toBe(1);
  });

  it('gives no orders that end with a fifth company', () => {
    const g = start();
    for (const p of ['boston', 'cambridge', 'salem'] as const) set(g, p, 2);
    seatAll(g, 'warren');
    season(g);
    for (const p of ['boston', 'cambridge', 'salem'] as const) set(g, p, 2);
    ok(g, 'muster:raise:boston');
    season(g);
    for (const p of ['boston', 'cambridge', 'salem'] as const) set(g, p, 2);
    hid(g).press = [];
    expect(g.forces.filter((f) => f.side === 'us')).toHaveLength(3);
    set(g, 'plymouth', 2);
    sim.undo(g, 'muster');
    g.places.plymouth.held = true;
    ok(g, 'warren:raise:plymouth');
    expect(sim.give(g, 'muster:raise:salem')).toMatch(/four/i);
    end(g);
    expect(g.forces.filter((f) => f.side === 'us')).toHaveLength(4);
  });

  it('raises a company in a town that another one is leaving, if the town stays yours', () => {
    const g = start(), c = company(g, 'Worcester');
    set(g, 'worcester', 2);
    expect(sim.give(g, 'muster:raise:worcester')).toMatch(/already/);
    ok(g, `${c}:march:springfield`);
    ok(g, 'muster:raise:worcester');
    end(g);
    expect(g.forces.filter((f) => f.side === 'us')).toHaveLength(3);
    const h = start(), d = company(h, 'Worcester');
    set(h, 'worcester', 1);
    ok(h, `${d}:march:springfield`);
    expect(sim.give(h, 'muster:raise:worcester')).toMatch(/only while a company stands there/);
  });
});

describe('people', () => {
  it('keeps Franklin at home when he leaves the table and comes back', () => {
    const g = start();
    g.people.franklin.at = 'philadelphia';
    seatAll(g, 'hancock', 'franklin');
    season(g);
    expect(sim.seat(g, 'franklin', 'hancock')).toBeNull();
    expect(g.people.franklin.at).toBe('philadelphia');
  });

  it('asks both peoples’ questions when two envoys come home together', () => {
    const g = start();
    for (let i = 0; i < 2; i++) {
      ok(g, 'adams:envoy:stockbridge');
      ok(g, 'revere:envoy:oneida');
      end(g);
      if (i === 0) toOrders(g);
    }
    const asked: string[] = [];
    sim.read(g);
    for (let n = 0; n < 3 && g.card; n++) {
      asked.push(g.card.id);
      g.coin = 50;
      sim.answer(g, g.card.answers.find((a) => !a.blocked)!.id);
      sim.read(g);
    }
    expect(asked).toEqual(expect.arrayContaining([nationCard(g, 'stockbridge').id, nationCard(g, 'oneida').id]));
    expect(g.nations.stockbridge.promise).not.toBe('none');
    expect(g.nations.oneida.promise).not.toBe('none');
    // and how they stand toward you has changed with the answer
    expect(g.nations.oneida.stance).not.toMatch(/quarrel/);
  });

  it('sends no envoy for an answer that would come after the end', () => {
    const g = start();
    hid(g).envoys.oneida = 1;
    g.turn = LAST_TURN;
    expect(option(g, 'adams:envoy:oneida').blocked).toMatch(/too late/);
  });

  it('gives no help in a fight from someone the Crown holds', () => {
    const g = start(2);
    g.war = true;
    g.patience = 0;
    seatAll(g, 'washington');
    mine(g, 'Concord').at = 'cambridge';
    post(g, 'cambridge');
    g.people.washington.at = 'cambridge';
    const led = (): boolean => forecastFor(g, fights(g).find((f) => f.place === 'cambridge')!).for.some((t) => t.includes('Washington'));
    expect(led()).toBe(true);
    g.people.washington.heldUntil = g.turn + 3;
    expect(led()).toBe(false);
  });

  it('keeps no promise on Mohican land that nobody has honored', () => {
    const g = start();
    g.nations.stockbridge.promise = 'given';
    g.nations.oneida.promise = 'given';
    g.turn = LAST_TURN;
    end(g);
    sim.read(g);
    expect(g.nations.stockbridge.promise).toBe('given');
    expect(g.nations.oneida.promise).toBe('kept');
    expect(endingOf(g).promises.join(' ')).toMatch(/still waits to be honored/);
  });
});

describe('what a lost town costs', () => {
  const meet = (setup: (g: Game) => void): string => {
    const g = start(2);
    mine(g, 'Concord').at = 'concord';
    g.places.concord.store = 'us';
    g.places.concord.built = [];
    set(g, 'concord', 3);
    setup(g);
    g.forces.push({ id: 'colx', side: 'crown', name: 'The column', short: 'Column', at: 'boston', men: 900, drill: 0, armed: false, guns: false, role: 'column' });
    hid(g).marches = [{ id: 'colx', path: ['boston', 'cambridge', 'concord'], bySea: false, guess: 900, men: 900, why: '' }];
    hid(g).columns = ['colx'];
    return forecastFor(g, fights(g).find((f) => f.theirs === 'colx')!).ifLost;
  };
  it('is told as it would happen', () => {
    expect(meet(() => { /* nothing guards it */ })).toBe('Concord falls two steps, and your powder store is destroyed.');
    expect(meet((g) => { g.places.concord.built = [{ kind: 'cellars', level: 1, fresh: false }]; })).toBe('Concord falls two steps. The powder stays hidden.');
    expect(meet((g) => { g.places.concord.built = [{ kind: 'meeting', level: 1, fresh: false }]; })).toMatch(/falls a step/);
    expect(meet((g) => { hid(g).stash = g.turn; })).toMatch(/stays hidden/);
  });
});

describe('cards', () => {
  it('hides every powder store when the march is coming', () => {
    const g = start();
    g.shut = true;
    g.forces.push({ ...g.forces[0], id: 'gx', side: 'crown', role: 'garrison', at: 'boston', men: 1500 });
    deal(g, card('march', g), 'hide');
    expect(hid(g).stash).toBeGreaterThanOrEqual(g.turn + 2);
  });

  it('gives Knox’s cannon to a company, and adds a powder store where there is none', () => {
    const g = start();
    const fx = [{ k: 'guns', near: 'cambridge' }, { k: 'cache', near: 'salem' }] as const;
    expect(words(g, fx[0])!.text).toMatch(/get the cannon and fight 50% better/);
    expect(words(g, fx[1])!.text).toMatch(/^You gain a powder store at /);
    for (const p of PLACE_IDS) g.places[p].store = 'us';
    for (const f of g.forces) f.guns = true;
    expect(words(g, fx[0])!.idle).toBe(true);
    expect(words(g, fx[1])!.idle).toBe(true);
  });

  it('knows whether there was any tea', () => {
    const g = start();
    g.shut = true;
    const pay = (): string => card('port', g).answers.find((a) => a.id === 'pay')!.title;
    expect(pay()).not.toMatch(/tea/);
    hid(g).flags.push('tea');
    expect(pay()).toMatch(/tea/);
  });
});

describe('coin and trade', () => {
  const ledger = (g: Game, what: string): number => sim.ledger(g).find((l) => l.text.startsWith(what))?.coin ?? 0;
  it('keeps the coin of a sea route whole in war while the sea is safe', () => {
    const g = start();
    set(g, 'salem', 3);
    Object.assign(g.places.salem, { route: true, held: true });
    expect(ledger(g, 'Trade route from Salem')).toBe(3);
    g.war = true;
    expect(ledger(g, 'Trade route from Salem')).toBe(1);
    hid(g).seaSafe = g.turn + 3;
    expect(ledger(g, 'Trade route from Salem')).toBe(3);
  });

  it('sends no men from the Congress when every company is full', () => {
    const g = start();
    g.turn = 6;
    g.war = true;
    const c = mine(g, 'Concord');
    g.forces.push({ ...c, id: 'c8' }, { ...c, id: 'c9' });
    for (const f of g.forces) if (f.side === 'us') f.men = 1500;
    const go = () => sim.options(g, 'adams').find((o) => o.act === 'congress')!;
    expect(go().blocked).toMatch(/full/);
    c.men = 1000;
    expect(go().blocked).toBeNull();
    ok(g, go().key);
    end(g);
    expect(mine(g, 'Concord').men).toBeGreaterThan(1100);
  });

  it('gives the Oneida’s trade up for coin and no men when you press them', () => {
    const fx = nationCard(start(), 'oneida').answers.find((a) => a.id === 'press')!.fx;
    expect(fx.some((e) => e.k === 'men')).toBe(false);
  });
});

describe('the governor’s friends', () => {
  it('are said to fail where the meeting house, John Adams or your men will hold the town', () => {
    const g = start();
    hid(g).press = ['salem'];
    hid(g).pressSteps = 1;
    set(g, 'salem', 2);
    const said = (): string => { sim.undo(g, 'nobody'); return g.intents.find((i) => i.kind === 'pressure')!.text; };
    expect(said()).toMatch(/: it falls a step\.$/);
    ok(g, 'jadams:steady:salem');
    expect(said()).toMatch(/John Adams will hold it/);
    sim.undo(g, 'jadams');
    g.places.salem.built.push({ kind: 'meeting', level: 1, fresh: true });
    expect(said()).toMatch(/the meeting house will hold it/);
  });

  it('do not silence the hidden press in Boston', () => {
    const g = start(5);
    shutPort(g);
    g.places.boston.built.push({ kind: 'press', level: 1, fresh: false });
    set(g, 'charlestown', 1);
    set(g, 'cambridge', 0);
    end(g);
    expect(g.beats.some((b) => b.text.startsWith('The hidden press in Boston'))).toBe(true);
  });
});

describe('orders that come again', () => {
  it('never repeats a risky or bold one', () => {
    const g = start(5);
    shutPort(g);
    ok(g, 'revere:spike:boston');
    hid(g).marches = [];
    end(g);
    g.people.revere.heldUntil = null;
    toOrders(g);
    expect(g.orders.some((o) => o.act === 'spike')).toBe(false);
  });
});
