/** Round 3 of docs/BUILD-V4.md, and what the third play test found in the rules. */
import { describe, expect, it } from 'vitest';
import { sim } from '../../src/cause/sim';
import { cardsOf } from '../../src/cause/sim/cards';
import { ENLIST, LAST_LANDING, PERSON_IDS, TOWN_IDS } from '../../src/cause/sim/data';
import { sail } from '../../src/cause/sim/fleet';
import { hid } from '../../src/cause/sim/lib';
import { copyOf } from '../../src/cause/sim/season';
import type { Force, Game, PlaceId } from '../../src/cause/types';
import { BOTS, giveOrders, roller, type BotName } from './cause-bots';
import { play } from './cause-measure';
import { company, end, ok, season, seatAll, set, shutPort, start, toOrders } from './cause-help';

const option = (g: Game, key: string) => sim.options(g, key.split(':')[0]).find((o) => o.key === key)!;
const ours = (g: Game): Force[] => g.forces.filter((f) => f.side === 'us');
const garrison = (g: Game): Force | undefined => g.forces.find((f) => f.role === 'garrison');
const texts = (g: Game): string[] => g.beats.map((b) => b.text);
/** a column on its way, as it was planned */
const column = (g: Game, road: PlaceId[], men: number): void => {
  hid(g).marches = [{ id: 'colx', path: road, bySea: false, guess: men, men, why: 'to break the town' }];
  hid(g).press = [];
  sim.undo(g, 'nobody');
};
const free = (g: Game): void => {
  g.war = true;
  g.patience = 0;
  g.shut = false;
  g.forces = g.forces.filter((f) => f.role !== 'garrison');
  hid(g).marches = [];
  sail(g);
  sim.undo(g, 'nobody');
};

describe('a column', () => {
  it('costs an open town two steps in all, whatever else happens to it, and its powder', () => {
    const g = shutPort(start(4));
    g.forces = g.forces.filter((f) => f.side !== 'us');
    for (const p of TOWN_IDS) g.places[p].built = [];
    set(g, 'concord', 3);
    g.places.concord.store = 'us';
    column(g, ['boston', 'cambridge', 'concord'], 900);
    hid(g).press = ['concord'];
    hid(g).pressSteps = 2;
    end(g);
    expect(g.places.concord.support).toBe(1);
    expect(g.places.concord.store).toBeNull();
  });

  it('takes its men out of the base, and those lost stay lost until ships bring more', () => {
    const g = shutPort(start(4)), before = garrison(g)!.men;
    g.forces = g.forces.filter((f) => f.side !== 'us');
    column(g, ['boston', 'cambridge', 'concord'], 700);
    const orders = copyOf(g);
    sim.end(g);
    if (g.phase === 'battle') expect(garrison(g)!.men).toBe(before - 700);
    while ((g.phase as string) === 'battle') { sim.leave(g); sim.leaveField(g); }
    const said = texts(g).some((t) => /[Ss]hips bring/.test(t));
    if (!said) expect(garrison(g)!.men).toBeLessThanOrEqual(garrison(orders)!.men);
    expect(g.forces.some((f) => f.id === 'colx')).toBe(false);
  });
});

describe('the Crown comes back', () => {
  it('is seen at sea, lands a season or more later, and holds the town as its base', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const g = start(seed);
      for (const f of ours(g)) f.at = 'springfield';
      g.turn = 5;
      free(g);
      const { to, men, turns, text } = g.fleet!;
      expect(turns).toBeGreaterThanOrEqual(2);
      expect(g.places[to].port).toBe(true);
      expect(text).toContain(`${men.toLocaleString('en-US')} regulars`);
      for (let i = turns; i > 1; i--) { season(g); hid(g).fleet!.to = to; expect(g.fleet!.turns).toBe(i - 1); }
      g.places[to].support = 0;
      end(g);
      expect(g.fleet).toBeNull();
      expect(garrison(g)?.at, texts(g).join(' ')).toBe(to);
      expect(g.places[to].held).toBe(false);
      toOrders(g);
      for (const i of g.intents) if (i.kind === 'march') expect(i.path[0]).toBe(to);
    }
  });

  it('comes larger each time, and the last one early enough to be fought', () => {
    const g = start(3);
    g.turn = 5;
    free(g);
    const first = g.fleet!.men;
    hid(g).fleet = null;
    free(g);
    expect(g.fleet!.men).toBeGreaterThan(first);
    for (let turn = 6; turn < LAST_LANDING; turn++) {
      g.turn = turn;
      hid(g).fleet = null;
      free(g);
      expect(hid(g).fleet!.lands).toBeLessThanOrEqual(LAST_LANDING);
      expect(hid(g).fleet!.lands).toBeGreaterThan(turn);
    }
  });
});

describe('what you can see of a fight', () => {
  const battle = (change: (g: Game) => void): Game => {
    const g = start(2);
    g.war = true;
    g.patience = 0;
    for (const p of TOWN_IDS) g.places[p].built = [];
    for (const id of PERSON_IDS) if (id !== 'jadams') g.people[id].seated = false;
    ours(g).forEach((f) => { f.at = 'worcester'; });
    g.forces.push({ id: 'px', side: 'crown', name: 'The post', short: 'Post', at: 'cambridge', men: 700, drill: 0, armed: false, guns: false, role: 'post' });
    change(g);
    sim.undo(g, 'nobody');
    for (const f of ours(g)) ok(g, `${f.id}:march:cambridge`);
    sim.end(g);
    expect(g.phase).toBe('battle');
    return g;
  };
  const seen = (g: Game): number => g.battle!.wings.filter((w) => w.seen).length;
  it('hides one plan of three, and none where you have eyes', () => {
    expect(seen(battle(() => undefined))).toBe(2);
    expect(seen(battle((g) => { g.places.cambridge.built = [{ kind: 'committee', level: 1, fresh: false }]; }))).toBe(3);
    expect(seen(battle((g) => { g.places.concord.built = [{ kind: 'committee', level: 1, fresh: false }]; set(g, 'concord', 3); }))).toBe(3);
    expect(seen(battle((g) => { Object.assign(g.people.revere, { seated: true, at: 'cambridge' }); }))).toBe(3);
  });
});

describe('enlisting for coin', () => {
  it('takes the coin at once, gives it back, and brings the men', () => {
    const g = start(), c = company(g, 'Worcester');
    g.coin = 40;
    const o = option(g, `${c}:enlist:worcester`), men = ours(g).find((f) => f.id === c)!.men;
    expect(o.price).toBe(ENLIST.coin);
    ok(g, o.key);
    expect(g.coin).toBe(40 - ENLIST.coin);
    sim.undo(g, c);
    expect(g.coin).toBe(40);
    ok(g, o.key);
    // another order in its place gives the coin back too
    ok(g, `${c}:stay:worcester`);
    expect(g.coin).toBe(40);
    ok(g, o.key);
    const there = sim.load(sim.save(g))!;
    hid(there).press = [];
    end(there);
    expect(ours(there).find((f) => f.id === c)!.men).toBeGreaterThanOrEqual(men + ENLIST.men);
    toOrders(there);
    expect(there.orders.some((x) => x.act === 'enlist')).toBe(false);
  });

  it('is refused without the coin, in words', () => {
    const g = start(), c = company(g, 'Worcester');
    g.coin = 3;
    expect(sim.give(g, `${c}:enlist:worcester`)).toMatch(/Not enough coin: it costs 15 and you have 3/);
  });
});

describe('orders that cannot be', () => {
  it('raises no men in Boston while regulars hold it', () => {
    const g = shutPort(start(5));
    seatAll(g, 'warren', 'franklin');
    set(g, 'boston', 3);
    sim.undo(g, 'nobody');
    expect(sim.give(g, 'warren:raise:boston')).toMatch(/[Rr]egulars/);
    expect(sim.give(g, 'muster:raise:boston')).toMatch(/Hold Boston first/);
  });

  it('steals a store once and digs no deeper than two', () => {
    const g = start();
    ok(g, 'revere:steal:portsmouth');
    expect(sim.give(g, 'adams:steal:portsmouth')).toBeTruthy();
    ours(g).forEach((f) => { f.at = 'worcester'; });
    sim.undo(g, 'nobody');
    g.places.worcester.works = 1;
    const [a, b] = ours(g);
    ok(g, `${a.id}:dig:worcester`);
    expect(sim.give(g, `${b.id}:dig:worcester`)).toBeTruthy();
  });

  it('gives every company a name of its own, short ones too', () => {
    const g = start();
    for (let i = 0; i < 2; i++) {
      const c = ours(g).find((f) => f.name.startsWith('Concord') || f.short === 'Concord')!;
      c.at = i ? 'springfield' : 'cambridge';
      ours(g).forEach((f) => { if (f.at === 'concord') f.at = 'worcester'; });
      set(g, 'concord', 3);
      sim.undo(g, 'nobody');
      ok(g, 'muster:raise:concord');
      season(g);
    }
    const all = ours(g);
    expect(all).toHaveLength(4);
    expect(new Set(all.map((f) => f.name)).size).toBe(4);
    expect(new Set(all.map((f) => f.short)).size).toBe(4);
    expect(all.map((f) => f.short)).toContain('2nd Concord');
  });

  it('leaves the plain speech to others than John Adams', () => {
    expect(sim.options(start(), 'jadams').some((o) => o.act === 'speak')).toBe(false);
    expect(sim.options(start(), 'jadams').some((o) => o.act === 'steady' && !o.blocked)).toBe(true);
  });
});

describe('the table', () => {
  it('takes a change back until the season ends', () => {
    const g = start();
    ok(g, 'franklin:calm:london');
    const table = (): unknown => ({ ...JSON.parse(sim.save(g)), hidden: { ...hid(g), hinted: null } });
    const before = table();
    expect(sim.seat(g, 'hancock', 'franklin')).toBeNull();
    expect(g.people.franklin.seated).toBe(false);
    sim.undo(g, 'table');
    expect(table()).toEqual(before);
    expect(sim.seat(g, 'hancock', 'franklin')).toBeNull();
    season(g);
    sim.undo(g, 'table');
    expect(g.people.hancock.seated).toBe(true);
  });
});

describe('the count of what this season brings', () => {
  it('is what happens, where no fight decides it', () => {
    let compared = 0;
    for (const name of ['talker', 'builder', 'mixer'] as BotName[]) for (let seed = 1; seed <= 6; seed++) {
      const g = start(seed), r = roller(seed);
      while (g.phase !== 'end') {
        giveOrders(g, BOTS[name], r);
        const { losing, winning } = g.goal, had = TOWN_IDS.filter((p) => g.places[p].held);
        const luck = g.orders.some((o) => sim.options(g, o.piece).find((x) => x.key === o.key)?.risk);
        const c = copyOf(g);
        sim.end(c);
        const quiet = c.phase === 'news' && !luck && !c.beats.some((b) => /ashore/.test(b.text)) && !g.intents.some((i) => i.kind === 'march');
        if (quiet) {
          compared++;
          expect(TOWN_IDS.filter((p) => had.includes(p) && !c.places[p].held), `${name} ${seed} ${g.when}`).toEqual(TOWN_IDS.filter((p) => losing.includes(p)));
          expect(TOWN_IDS.filter((p) => !had.includes(p) && c.places[p].held), `${name} ${seed} ${g.when}`).toEqual(TOWN_IDS.filter((p) => winning.includes(p)));
        }
        end(g);
        toOrders(g);
      }
    }
    expect(compared).toBeGreaterThan(20);
  });
});

describe('the hint', () => {
  it('gives the same advice for two seasons at most, and wants cannon only against an enemy', () => {
    for (const name of ['hinter', 'talker', 'troops', 'idle'] as const) for (let seed = 1; seed <= 6; seed++) {
      const seasons = new Map<string, Set<number>>();
      play(name, seed, 'fair', undefined, (g) => {
        const t = g.goal.hint?.text;
        if (!t || /^End the season/.test(t)) return;
        seasons.set(t, (seasons.get(t) ?? new Set()).add(g.turn));
        if (/cannon/.test(t)) expect(g.war || g.forces.some((f) => f.side === 'crown' && f.id !== 'fort') || !!g.fleet, t).toBe(true);
      });
      for (const [t, at] of seasons) expect(at.size, `${name} ${seed}: ${t}`).toBeLessThanOrEqual(2);
    }
  });

  it('names a town about to be lost in the last season', () => {
    let named = 0;
    for (let seed = 1; seed <= 12; seed++) play('talker', seed, 'fair', undefined, (g) => {
      if (g.turn !== 12 || !g.goal.losing.length) return;
      if (g.goal.losing.some((p) => g.goal.hint!.text.includes(g.places[p].name))) named++;
    });
    expect(named).toBeGreaterThan(5);
  });
});

describe('the words', () => {
  it('say what a market gives now and then, and ask no price at the top', () => {
    const g = start();
    g.places.boston.built = [{ kind: 'market', level: 1, fresh: false }];
    const row = () => sim.town(g, 'boston').build.find((b) => b.kind === 'market')!;
    sim.undo(g, 'nobody');
    expect(row().title).toBe('Market, level 2');
    expect(row().does).toMatch(/From 2 to 4 coin a season/);
    g.places.boston.built[0].level = 3;
    sim.undo(g, 'nobody');
    expect(row().price).toBe(0);
    expect(row().blocked).toBeTruthy();
  });

  it('say why each town moved, and name the press', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      const g = start(seed);
      while (g.phase !== 'end') {
        giveOrders(g, BOTS.mixer, roller(seed + g.turn));
        end(g);
        for (const b of g.beats) if (b.kind === 'support') { expect(b.text).toMatch(/^[^:]{4,60}: /); seen.add(b.text.split(':')[0]); }
        toOrders(g);
      }
    }
    expect([...seen].some((x) => /press in /i.test(x))).toBe(true);
    expect([...seen].some((x) => /governor’s friends/i.test(x))).toBe(true);
  });

  it('promise no more steps than a town can take', () => {
    const g = start();
    set(g, 'salem', 1);
    sim.undo(g, 'nobody');
    expect(option(g, 'adams:rouse:salem').does).toMatch(/^Salem comes two steps/);
    set(g, 'salem', 2);
    sim.undo(g, 'nobody');
    expect(option(g, 'adams:rouse:salem').does).toMatch(/^Salem comes a step/);
  });

  it('let someone speak only from where he is, and never one who is held or dead', () => {
    let spoken = 0, letters = 0;
    for (const name of ['secret', 'troops', 'mixer'] as const) for (let seed = 1; seed <= 12; seed++) {
      const g = sim.create(seed, 'hard'), r = roller(seed);
      while (g.phase !== 'end') {
        const c = g.phase === 'card' && !g.card!.after ? g.card! : null;
        if (c?.by && c.by !== 'gage' && c.by !== 'hutchinson') {
          const p = g.people[c.by];
          spoken++;
          expect(p.fallen || (p.heldUntil !== null && p.heldUntil > g.turn), `${c.id} ${c.by}`).toBe(false);
          const at = p.at === 'london' ? 'London' : p.at === 'philadelphia' ? 'Philadelphia' : p.at in g.places ? g.places[p.at as PlaceId].name : '';
          expect(c.from).toContain(p.name);
          expect(c.from).toContain(at);
        } else if (c?.from === 'A letter from your friends') letters++;
        if (g.phase === 'orders') { giveOrders(g, BOTS[name], r); end(g); } else if (g.phase === 'news') sim.read(g);
        else toOrders(g);
      }
    }
    expect(spoken).toBeGreaterThan(100);
    expect(letters).toBeGreaterThan(0);
  });

  it('close an answer that would do nothing, and say why', () => {
    const g = start();
    const guns = cardsOf(9).concat(cardsOf(10)).find((c) => c.id === 'refusal')!;
    expect(guns).toBeDefined();
    g.turn = 8;
    g.war = true;
    g.patience = 0;
    g.coin = 100;
    for (const f of ours(g)) f.men = 1500;
    end(g);
    sim.read(g);
    expect(g.card!.id).toBe('refusal');
    const arm = g.card!.answers.find((a) => a.id === 'arm')!;
    expect(arm.blocked).toMatch(/full/);
  });
});

describe('damaged saves', () => {
  it('are refused whole, not half read', () => {
    const g = shutPort(start(4)), good = JSON.parse(sim.save(g)) as Record<string, unknown>;
    const breaks: ((x: any) => void)[] = [
      (x) => { delete x.places.salem; }, (x) => { x.places.salem.support = 9; }, (x) => { x.places.salem.built = null; }, (x) => { x.places.boston.built[0].kind = 'castle'; },
      (x) => { x.forces[0].at = 'nowhere'; }, (x) => { x.forces = {}; }, (x) => { x.people.adams = null; }, (x) => { x.coin = 'ten'; }, (x) => { x.coin = null; }, (x) => { x.phase = 'battle'; },
      (x) => { x.phase = 'card'; x.card = null; }, (x) => { x.phase = 'lost'; }, (x) => { x.hidden = {}; }, (x) => { delete x.hidden.marches; }, (x) => { x.hidden.fleet = { to: 'paris', men: 5, lands: 9 }; },
      (x) => { x.turn = 40; }, (x) => { x.level = 'mad'; }, (x) => { x.orders = [{ key: 1 }]; }, (x) => { x.beats = [{ kind: 'support' }]; }, (x) => { x.v = 2; },
    ];
    breaks.forEach((f, i) => {
      const x = structuredClone(good);
      f(x);
      expect(sim.load(JSON.stringify(x)), `break ${i}`).toBeNull();
    });
    expect(sim.load(sim.save(g).slice(0, -40))).toBeNull();
    expect(sim.load(JSON.stringify(good))).not.toBeNull();
  });
});
