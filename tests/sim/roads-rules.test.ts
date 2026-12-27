import { describe, expect, it } from 'vitest';
import { sim } from '../../src/roads/sim';
import { MAX_MEN } from '../../src/roads/sim/data';
import { change } from '../../src/roads/sim/crown';
import { aprilMen, hid, sync } from '../../src/roads/sim/lib';
import type { Force, Game, PlaceId } from '../../src/roads/types';
import { move, playGame, type BotName } from './roads-bot';

const ready = (seed = 3, level: Game['level'] = 'fair'): Game => {
  const g = sim.create(seed, level);
  sim.read(g);
  return g;
};
const company = (g: Game, id: string): Force => g.forces.find((f) => f.id === id)!;
const all = (g: Game) => ['adams', 'warren', 'revere', 'barrett', 'ward'].flatMap((p) => sim.options(g, p));

/** a column of regulars bound for Concord, seen for certain, with one company of ours in its way */
function inTheWay(men: number, drill: number, column: number, support = 0): Game {
  const g = ready();
  g.forces = g.forces.filter((f) => f.id !== 'ward');
  Object.assign(company(g, 'barrett'), { at: 'concord', men, training: drill });
  for (const p of Object.values(g.places)) {
    p.support = p.id === 'boston' ? -3 : p.id === 'concord' ? support : 0;
    p.committee = false;
  }
  g.leaders.revere.at = 'charlestown';
  hid(g).plan = { kind: 'column', path: ['cambridge', 'concord'], bySea: false, men: column, april: false, officer: 'Gage' };
  sync(g);
  return g;
}

describe('orders', () => {
  it('every option that is not blocked can be given, and every blocked one says why', () => {
    for (let seed = 1; seed <= 40; seed++) {
      playGame(seed, 'sensible', 'fair', (g) => {
        for (const o of all(g)) {
          const c = sim.load(sim.save(g))!;
          if (o.blocked === null) expect(sim.give(c, o.key)).toBeNull();
          else {
            expect(o.blocked).toMatch(/^[A-Z].*\.$/);
            expect(o.blocked).not.toMatch(/coin|money|influence|cannot afford|not enough powder/i);
            expect(sim.give(c, o.key)).toBe(o.blocked);
          }
        }
      });
    }
  }, 60_000);

  it('a random player always has at least three orders that change the map', () => {
    for (let seed = 1; seed <= 200; seed++) {
      playGame(seed, 'random', 'fair', (g) => {
        expect(all(g).filter((o) => !o.blocked).length).toBeGreaterThanOrEqual(3);
      });
    }
  }, 60_000);

  it('one order a piece, and it can be taken back', () => {
    const g = ready();
    expect(sim.give(g, 'act:barrett:drill')).toBeNull();
    expect(sim.give(g, 'act:barrett:dig')).toBeNull();
    expect(g.orders.map((o) => o.key)).toEqual(['act:barrett:dig']);
    sim.undo(g, 'barrett');
    expect(sim.idle(g)).toContain('barrett');
  });

  it('refuses Boston and a town against us in words', () => {
    const g = ready();
    Object.assign(company(g, 'barrett'), { at: 'cambridge' });
    expect(sim.options(g, 'barrett').find((o) => o.place === 'boston')!.blocked).toBe('Boston is too strong to storm.');
    Object.assign(company(g, 'barrett'), { at: 'plymouth' });
    expect(sim.give(g, 'act:barrett:muster')).toBe('No one here will turn out.');
  });

  it('two roads tire the men until they rest', () => {
    const g = ready();
    expect(sim.options(g, 'barrett').find((o) => o.key === 'move:barrett:providence')!.far).toBe(true);
    sim.give(g, 'move:barrett:providence');
    sim.play(g);
    expect(company(g, 'barrett').at).toBe('providence');
    expect(company(g, 'barrett').tired).toBe(true);
    sim.read(g);
    sim.play(g);
    expect(company(g, 'barrett').tired).toBe(false);
  });

  it('a carried store goes with the company', () => {
    const g = ready();
    expect(sim.give(g, 'carry:barrett:worcester')).toBeNull();
    sim.play(g);
    expect(g.places.worcester.store).toBe(true);
    expect(g.places.concord.store).toBe(false);
  });

  it('men cut off from every store have no road to powder', () => {
    const g = ready();
    hid(g).stores.salem = null;
    g.forces.push({ id: 'post9', side: 'crown', role: 'post', name: 'A post', leader: 'Gage', at: 'concord', men: 300, training: 0, tired: false, supplied: true });
    sync(g);
    expect(company(g, 'ward').supplied).toBe(false);
  });
});

describe('fights', () => {
  it('4,000 against 1,800 is a sure win', () => {
    const g = inTheWay(4000, 1, 1800);
    const p = sim.preview(g, 'concord', [])!;
    expect(p.verdict).toBe('You will win.');
    expect(p.chance).toBe(1);
    expect(p.ours).toBe(4000);
    expect(p.theirs).toBe(1800);
  });

  it('the forecast matches what the fights do', () => {
    const spread: [number, number][] = [[300, 700], [550, 700], [650, 700], [700, 700], [750, 700], [800, 700], [900, 700], [1200, 700], [600, 500], [1000, 1100]];
    for (const [men, column] of spread) {
      const g = inTheWay(men, 1, column, 1);
      const p = sim.preview(g, 'concord', [])!;
      const saved = sim.save(g);
      let won = 0;
      const n = 2000;
      for (let i = 0; i < n; i++) {
        const c = sim.load(saved)!;
        c.rng = i * 7919 + 1;
        sim.play(c);
        const f = c.beats.find((b) => b.kind === 'fight' && b.place === 'concord');
        if (f && f.kind === 'fight' && f.won) won++;
      }
      expect(Math.abs(won / n - p.chance)).toBeLessThanOrEqual(0.04);
      if (p.chance === 1) expect(won).toBe(n);
      if (p.chance === 0) expect(won).toBe(0);
    }
  }, 60_000);

  it('a strike is forecast and fought the same way, with a second company making it better', () => {
    const g = ready();
    g.forces.push({ id: 'post9', side: 'crown', role: 'post', name: 'A post', leader: 'Gage', at: 'cambridge', men: 600, training: 0, tired: false, supplied: true });
    hid(g).plan = { kind: 'stay' };
    const one = sim.preview(g, 'cambridge', ['barrett'])!;
    const two = sim.preview(g, 'cambridge', ['barrett', 'ward'])!;
    expect(two.chance).toBeGreaterThan(one.chance);
    expect(one.better).toContain('Ward');
    sim.give(g, 'move:barrett:cambridge');
    sim.give(g, 'move:ward:cambridge');
    sim.play(g);
    expect(g.beats.some((b) => b.kind === 'fight' && b.place === 'cambridge')).toBe(true);
  });

  it('beaten regulars with every road shut give up', () => {
    const g = inTheWay(2000, 3, 500);
    g.places.cambridge.support = 3;
    g.places.worcester.support = 3;
    expect(sim.preview(g, 'concord', [])!.after).toBe('They have no road back: they give up.');
  });

  it('the biggest April column can still be beaten by a country that got ready', () => {
    const g = ready();
    for (const p of Object.values(g.places)) p.support = p.id === 'boston' ? -3 : 2;
    g.places.cambridge.works = 2;
    for (const id of ['barrett', 'ward']) Object.assign(company(g, id), { at: 'cambridge', men: MAX_MEN, training: 3 });
    hid(g).plan = { kind: 'column', path: ['cambridge', 'concord'], bySea: false, men: aprilMen('fair'), april: true, officer: 'Gage' };
    sync(g);
    expect(sim.preview(g, 'cambridge', [])!.chance).toBeGreaterThanOrEqual(0.5);
  });

  it('uses no dashes or semicolons in anything a player reads', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const g = playGame(seed, seed % 2 ? 'random' : 'sensible', 'fair', (x) => {
        const read = [x.card?.text, ...x.intents.flatMap((i) => [i.text, i.why]), x.goal.now, ...x.goal.needs.map((n) => n.text), ...x.beats.map((b) => b.text), ...all(x).flatMap((o) => [o.title, o.does, o.blocked])];
        for (const s of read) if (s) expect(s).not.toMatch(/[;—–]| - /);
      });
      for (const s of [g.ending!.title, g.ending!.text, g.ending!.you, g.ending!.history, ...g.story]) expect(s).not.toMatch(/[;—–]| - /);
    }
  }, 60_000);
});

describe('saving and ending', () => {
  it('a saved game plays the same next month', () => {
    const g = ready(11);
    for (let i = 0; i < 3; i++) {
      move(g, 'sensible', () => 0.3);
      sim.play(g);
      sim.read(g);
    }
    move(g, 'sensible', () => 0.3);
    const b = sim.load(sim.save(g))!;
    sim.play(g);
    sim.play(b);
    expect(b).toEqual(g);
    expect(sim.load('nonsense')).toBeNull();
  });

  it('two leaders held ends it at once', () => {
    const g = ready();
    g.leaders.adams.held = true;
    hid(g).plan = { kind: 'arrest' };
    sim.play(g);
    expect(g.phase).toBe('end');
    expect(g.ending!.id).toBe('lost');
    expect(g.ending!.text).toBe('Two of your three leaders are held. One voice is not enough to carry the towns. Move them out of Boston when the warrants are out.');
    expect(Object.values(g.leaders).filter((l) => l.held)).toHaveLength(2);
  });

  it('a whole game ends after April with an ending that sets history beside it', () => {
    const g = playGame(5, 'sensible', 'fair');
    expect(g.phase).toBe('end');
    expect(g.story).toHaveLength(8);
    expect(g.ending!.history).toContain('Lexington');
  });

  it('cards come in the months the story marks', () => {
    const seen: number[] = [];
    const g = sim.create(2, 'fair');
    while (g.phase !== 'end') {
      if (g.card) seen.push(g.turn);
      sim.read(g);
      move(g, 'sensible', () => 0.5);
      sim.play(g);
    }
    expect(seen).toEqual([0, 1, 5, 7]);
  });

  it('every place lit by a need is on the board', () => {
    const places = Object.keys(ready().places) as PlaceId[];
    for (const n of ready().goal.needs) for (const p of n.places) expect(places).toContain(p);
  });
});

/** the month is April, with the general's orders as they would be given */
function april(g: Game, to: PlaceId = 'concord', route: PlaceId[] = ['cambridge', 'concord']): Game {
  g.turn = 7;
  hid(g).plan = { kind: 'column', path: route, bySea: false, men: aprilMen(g.level), april: true, officer: 'Gage' };
  hid(g).second = null;
  if (to !== 'concord') hid(g).stores.concord = to;
  sync(g);
  return g;
}
const post = (g: Game, at: PlaceId, men = 300): void => {
  g.forces.push({ id: 'post9', side: 'crown', role: 'post', name: 'A post', leader: 'Gage', at, men, training: 0, tired: false, supplied: true });
};
const texts = (g: Game): string[] => g.beats.map((b) => b.text);
/** play on to April with nobody in any danger */
function toApril(seed: number, level: Game['level'] = 'fair'): Game {
  const g = ready(seed, level);
  while (g.turn < 6) {
    hid(g).plan = { kind: 'stay' };
    hid(g).second = null;
    sim.play(g);
    sim.read(g);
  }
  hid(g).plan = { kind: 'stay' };
  hid(g).second = null;
  return g;
}

describe('the rules decided after review', () => {
  it('1. April is the same total from the first day, on the card, the arrow and the fight', () => {
    for (const [level, total] of [['easy', 1200], ['fair', 1500], ['hard', 2000]] as const) {
      expect(aprilMen(level)).toBe(total);
      for (const seed of [1, 2, 3]) {
        const g = sim.create(seed, level);
        const n = total.toLocaleString('en-US');
        expect(g.goal.needs[2]!.text).toContain(`: ${n} to beat.`);
        const last = toApril(seed, level);
        sim.play(last);
        sim.read(last);
        expect(last.turn).toBe(7);
        expect(last.intents[0]!.men).toBe(total);
        expect(last.intents[0]!.text).toContain(`${n} regulars`);
        expect(sim.preview(last, 'concord', [])!.theirs).toBe(total);
      }
    }
    expect(sim.create(1, 'fair').goal.needs[2]!.text).toBe('Turn back the April column. Word from Boston is 700 on the march and 800 behind them: 1,500 to beat.');
  });

  it('2. a company that ends the month in a town against us wins it over', () => {
    const g = ready();
    hid(g).plan = { kind: 'stay' };
    Object.assign(company(g, 'barrett'), { at: 'cambridge' });
    expect(sim.options(g, 'barrett').find((o) => o.key === 'move:barrett:plymouth')!.does).toContain('keep order there');
    sim.give(g, 'move:barrett:plymouth');
    sim.play(g);
    expect(g.places.plymouth.support).toBe(0);
    expect(texts(g)).toContain('Plymouth warms to us: our men keep order there.');
  });

  it('3. a warrant takes one leader, Adams first, then Warren', () => {
    const g = ready();
    hid(g).plan = { kind: 'arrest' };
    hid(g).second = null;
    sim.play(g);
    expect(g.leaders.adams.held).toBe(true);
    expect(g.leaders.warren.held).toBe(false);
    expect(g.phase).not.toBe('end');
    expect(sim.create(1, 'fair').intents.every((i) => i.force !== 'garrison' || i.why.endsWith('If two are taken, the cause is lost.'))).toBe(true);
  });

  it('4. minute men let a column pass when a company waits further along', () => {
    const g = inTheWay(900, 1, 700, 3);
    g.places.cambridge.support = 3;
    expect(sim.preview(g, 'cambridge', [])).toBeNull();
    sim.play(g);
    const fights = g.beats.filter((b) => b.kind === 'fight');
    expect(fights.map((b) => b.kind === 'fight' && b.place)).toEqual(['concord']);
    const alone = inTheWay(900, 1, 700, 3);
    alone.places.cambridge.support = 3;
    company(alone, 'barrett').at = 'providence';
    expect(sim.preview(alone, 'cambridge', [])!.militia).toBeGreaterThan(0);
  });

  it('5. April goes where the powder of Concord now stands, and says when there is none', () => {
    const g = ready();
    expect(sim.options(g, 'barrett').find((o) => o.key === 'carry:barrett:worcester')!.does).toContain('where it stands is where that fight will be');
    const a = toApril(3);
    hid(a).stores.concord = 'worcester';
    sync(a);
    sim.play(a);
    expect(a.intents[0]!.path.at(-1)).toBe('worcester');
    const b = toApril(3);
    hid(b).stores.concord = null;
    sync(b);
    sim.play(b);
    expect(b.intents[0]!.path.at(-1)).toBe('concord');
    expect(b.intents[0]!.text).not.toContain('powder');
    expect(b.intents[0]!.why).not.toContain('powder');
  });

  it('6. April always marches, and a march put off says so', () => {
    const g = toApril(3);
    g.forces.push({ id: 'column', side: 'crown', role: 'column', name: 'The regulars', leader: 'Gage', at: 'cambridge', men: 200, training: 0, tired: false, supplied: true });
    hid(g).column = { target: 'concord', home: true, bySea: false, april: false };
    sim.play(g);
    expect(texts(g)).toContain('The regulars at Cambridge slip back to Boston.');
    expect(g.intents[0]!.men).toBe(1500);
    expect(g.forces.some((f) => f.id === 'column')).toBe(false);
    for (const where of ['concord', 'cambridge'] as const) {
      const a = april(ready());
      post(a, where);
      sim.play(a);
      expect(a.beats.some((b) => b.kind === 'move' && b.piece === 'column')).toBe(true);
    }
    const other = ready();
    post(other, 'cambridge');
    hid(other).plan = { kind: 'post', path: ['cambridge'], bySea: false, men: 400 };
    sim.play(other);
    expect(texts(other)).toContain('The march is put off.');
  });

  it('7. a second arrow is shown, forecast, played, and kept in step when the general changes his mind', () => {
    let two = 0;
    let dropped = 0;
    let kept = 0;
    for (let seed = 1; seed <= 200; seed++) {
      playGame(seed, 'random', 'fair', (g) => {
        if (g.intents.length < 2) return;
        two++;
        const [column, second] = g.intents;
        expect(g.turn).toBeGreaterThanOrEqual(2);
        expect(g.turn).toBeLessThan(7);
        expect(second!.sure).toBe(column!.sure);
        const posted = second!.path.at(-1)!;
        expect(column!.path).not.toContain(posted);
        expect(second!.text).toContain('to hold');
        expect(sim.preview(g, posted, ['barrett', 'ward'])).not.toBeNull();
        expect(sim.preview(g, column!.path.at(-1)!, ['barrett', 'ward'])).not.toBeNull();
        /* a change of mind keeps the post only beside a march that leaves its town clear */
        for (let i = 0; i < 10; i++) {
          const c = sim.load(sim.save(g))!;
          c.rng = i * 7919 + seed;
          const next = change(c);
          if (!next.second) { dropped++; continue; }
          kept++;
          expect(next.plan.kind).toBe('column');
          expect(next.plan.kind === 'column' && next.plan.path).not.toContain(posted);
        }
        const c = sim.load(sim.save(g))!;
        sim.play(c);
        expect(c.beats.length).toBeGreaterThan(0);
      });
    }
    expect(two).toBeGreaterThan(20);
    expect(dropped).toBeGreaterThan(0);
    expect(kept).toBeGreaterThan(0);
  }, 120_000);

  it('8. a company beaten in the road still stops the column for the month', () => {
    const g = inTheWay(200, 1, 700);
    const p = sim.preview(g, 'concord', [])!;
    expect(p.after).toBe('We fall back to Cambridge, but they get no further this month.');
    sim.play(g);
    expect(company(g, 'barrett').at).toBe('cambridge');
    expect(g.forces.find((f) => f.id === 'column')!.at).toBe('concord');
  });

  it('9. two companies cannot both carry the same powder', () => {
    const g = ready();
    company(g, 'ward').at = 'concord';
    expect(sim.give(g, 'carry:barrett:worcester')).toBeNull();
    expect(sim.give(g, 'carry:ward:cambridge')).toBe('The powder is already going with the other company.');
    expect(sim.give(g, 'carry:barrett:cambridge')).toBeNull();
  });

  it('a drawn game names what was not met, and a losing card says how men are pushed', () => {
    const g = april(ready());
    g.places.salem.support = -1;
    g.places.plymouth.support = -1;
    for (const id of ['barrett', 'ward']) Object.assign(company(g, id), { at: 'concord', men: MAX_MEN, training: 3 });
    sync(g);
    sim.play(g);
    expect(g.ending!.id).toBe('drawn');
    expect(g.ending!.text).toBe('You needed six towns and held 5: Salem and Plymouth were not with you.');
  });
});

/** every board a few test players meet, with each place that could be asked about */
function boards(n: number, see: (g: Game, where: PlaceId[]) => void): void {
  for (let seed = 1; seed <= n; seed++) {
    const bot: BotName = (['random', 'army', 'follow'] as const)[seed % 3]!;
    playGame(seed, bot, (['easy', 'fair', 'hard'] as const)[seed % 3]!, (g) => {
      see(g, (Object.keys(g.places) as PlaceId[]).filter((p) => p !== 'boston'));
    });
  }
}
/** the game with these companies ordered to the place, as a player would order them */
function sent(g: Game, place: PlaceId, ids: string[]): Game | null {
  const c = sim.load(sim.save(g))!;
  for (const id of ids) {
    if (company(c, id).at === place) continue;
    if (sim.give(c, `move:${id}:${place}`) !== null) return null;
  }
  return c;
}
const oct = (g: Game): void => { sim.play(g); sim.read(g); };

describe('the second check', () => {
  it('the card before an order is the card after it, tired men included, and its advice comes true', () => {
    let asked = 0;
    let tired = 0;
    let advised = 0;
    boards(30, (g, where) => {
      for (const c of g.forces.filter((f) => f.side === 'us')) {
        for (const worn of [c.tired, true]) {
          const x = sim.load(sim.save(g))!;
          x.orders = [];
          company(x, c.id).tired = worn;
          for (const p of where) {
            const after = c.at === p ? null : sent(x, p, [c.id]);
            if (!after) continue;
            const before = sim.preview(x, p, [c.id]);
            const then = sim.preview(after, p, []);
            expect(before && { ...before, better: null }).toEqual(then && { ...then, better: null });
            if (!before) continue;
            asked++;
            if (worn) tired++;
            const told = before.better?.match(/^Bring (\w+) from .* up to (\d+)%\.$/);
            if (!told) continue;
            const other = x.forces.find((f) => f.side === 'us' && f.leader === told[1])!;
            expect(Math.round(sim.preview(sent(x, p, [c.id, other.id])!, p, [])!.chance * 100)).toBe(Number(told[2]));
            advised++;
          }
        }
      }
    });
    expect(asked).toBeGreaterThan(200);
    expect(tired).toBeGreaterThan(100);
    expect(advised).toBeGreaterThan(5);
  }, 120_000);

  it('in April the carry option does not promise that the column will follow', () => {
    const g = toApril(3);
    sim.play(g);
    sim.read(g);
    const does = sim.options(g, 'barrett').find((o) => o.key === 'carry:barrett:worcester')!.does;
    expect(does).toContain('The regulars are already on their way to Concord and will not follow it.');
    expect(does).not.toContain('where that fight will be');
  });

  it('says what the regulars do where their road ends', () => {
    const end = (plan: 'post' | 'column', to: PlaceId, path: PlaceId[]): Game => {
      const g = ready();
      g.leaders.revere.at = 'charlestown';
      g.forces.find((f) => f.id === 'ward')!.at = 'providence';
      for (const id of ['barrett', 'ward']) company(g, id).at = 'providence';
      for (const p of Object.values(g.places)) p.support = p.id === 'boston' ? -3 : p.id === to || p.id === path[0] ? 2 : 0;
      hid(g).plan = plan === 'post' ? { kind: 'post', path, bySea: false, men: 3000 } : { kind: 'column', path, bySea: false, men: 3000, april: false, officer: 'Gage' };
      sync(g);
      return g;
    };
    expect(sim.preview(end('post', 'cambridge', ['cambridge']), 'cambridge', [])!.after).toBe('The minute men go home. They hold the town.');
    const march = end('column', 'concord', ['cambridge', 'concord']);
    expect(sim.preview(march, 'cambridge', [])!.after).toContain('They march on.');
    expect(sim.preview(march, 'concord', [])!.after).toContain('They destroy the powder there.');
    expect(sim.preview(end('column', 'cambridge', ['cambridge']), 'cambridge', [])!.after).toContain('They stop there for the month.');
  });

  it('gives each side its worth in raw militia, never against the verdict', () => {
    expect(sim.preview(inTheWay(4000, 1, 1800), 'concord', [])!.strength).toEqual([5000, 3600]);
    boards(60, (g, where) => {
      for (const p of where) {
        const pv = sim.preview(g, p, ['barrett', 'ward'].filter((id) => g.forces.some((f) => f.id === id)));
        if (!pv) continue;
        const [mine, theirs] = pv.strength!;
        if (pv.chance >= 0.5) expect(mine).toBeGreaterThanOrEqual(theirs);
        else expect(mine).toBeLessThanOrEqual(theirs);
      }
    });
  }, 120_000);

  it('a beaten post slips away when a column is already out, and card and news both say so', () => {
    const g = ready();
    post(g, 'plymouth');
    g.forces.push({ id: 'column', side: 'crown', role: 'column', name: 'The regulars', leader: 'Gage', at: 'salem', men: 200, training: 0, tired: false, supplied: true });
    hid(g).column = { target: 'salem', home: true, bySea: false, april: false };
    hid(g).plan = { kind: 'stay' };
    g.leaders.revere.at = 'charlestown';
    Object.assign(company(g, 'barrett'), { at: 'cambridge', men: 1200, training: 3 });
    sync(g);
    expect(sim.give(g, 'move:barrett:plymouth')).toBeNull();
    expect(sim.preview(g, 'plymouth', [])!.after).toBe('They slip away to Boston.');
    sim.play(g);
    expect(texts(g)).toContain('They slip away to Boston.');
    expect(texts(g).some((t) => t.startsWith('The regulars fall back to'))).toBe(false);
  });

  it('warrants that find nobody are told', () => {
    const g = ready();
    for (const id of ['adams', 'warren', 'revere'] as const) g.leaders[id].at = 'worcester';
    sim.play(g);
    expect(texts(g)).toContain('The warrants find no one in Boston.');
    expect(g.story[0]).toBe('September 1774: The warrants find no one in Boston.');
  });

  it('the story never calls a month quiet when regulars landed or marched', () => {
    const g = ready();
    oct(g);
    g.story = [];
    for (const id of ['barrett', 'ward']) company(g, id).at = 'providence';
    g.places.plymouth.support = -1;
    hid(g).plan = { kind: 'post', path: ['plymouth'], bySea: true, men: 400 };
    hid(g).second = null;
    g.leaders.revere.at = 'charlestown';
    sim.play(g);
    expect(g.story[0]).toBe('October 1774: 400 regulars took Plymouth.');
    const a = april(ready());
    hid(a).stores.concord = null;
    for (const id of ['barrett', 'ward']) company(a, id).at = 'providence';
    for (const p of Object.values(a.places)) p.support = p.id === 'boston' ? -3 : 0;
    sync(a);
    sim.play(a);
    expect(a.story.at(-1)).toContain('The April column reached Concord unopposed.');
    for (let seed = 1; seed <= 100; seed++) {
      const x = sim.create(seed, 'fair');
      while (x.phase !== 'end') {
        sim.read(x);
        move(x, 'follow', () => 0.5);
        sim.play(x);
        if (x.beats.some((b) => b.kind === 'move' && b.text.startsWith('The regulars'))) expect(x.story.at(-1)).not.toContain('A quiet month.');
      }
    }
  }, 60_000);

  it('a strike or carried powder into a town not with us says what it does to the town', () => {
    const g = ready();
    hid(g).plan = { kind: 'stay' };
    Object.assign(company(g, 'barrett'), { at: 'cambridge' });
    post(g, 'plymouth');
    expect(sim.options(g, 'barrett').find((o) => o.key === 'move:barrett:plymouth')!.does).toContain('If we win and stay, the town comes toward us.');
    company(g, 'barrett').at = 'concord';
    g.places.cambridge.support = 0;
    expect(sim.options(g, 'barrett').find((o) => o.key === 'carry:barrett:cambridge')!.does).toContain('keep order there');
  });

  it('two stores cannot be carried into one town', () => {
    const g = ready();
    company(g, 'ward').at = 'cambridge';
    hid(g).stores.salem = 'cambridge';
    sync(g);
    expect(sim.give(g, 'carry:barrett:worcester')).toBeNull();
    expect(sim.give(g, 'carry:ward:worcester')).toBe('The other company is already taking powder to Worcester.');
    expect(sim.give(g, 'carry:ward:providence')).toBeNull();
  });

  it('a second fight at the same place is on the card', () => {
    const g = april(ready());
    post(g, 'cambridge');
    g.places.cambridge.support = 0;
    Object.assign(company(g, 'barrett'), { at: 'concord', men: 1200, training: 3 });
    sync(g);
    expect(sim.give(g, 'move:barrett:cambridge')).toBeNull();
    const p = sim.preview(g, 'cambridge', [])!;
    expect(p.after).toContain(' Then 1,500 more regulars reach Cambridge.');
    sim.play(g);
    expect(g.beats.filter((b) => b.kind === 'fight' && b.place === 'cambridge')).toHaveLength(2);
  });

  it('a fight that can be won after lighter losses elsewhere is never called lost for certain', () => {
    const g = ready();
    g.forces = g.forces.filter((f) => f.id !== 'barrett');
    for (const p of Object.values(g.places)) p.support = p.id === 'boston' ? -3 : 0;
    company(g, 'ward').at = 'providence';
    post(g, 'plymouth', 700);
    hid(g).plan = { kind: 'column', path: ['cambridge'], bySea: false, men: 200, april: false, officer: 'Gage' };
    sync(g);
    expect(sim.give(g, 'move:ward:plymouth')).toBeNull();
    const p = sim.preview(g, 'cambridge', [])!;
    expect(p.chance).toBeGreaterThan(0);
    expect(p.verdict).toBe('You will probably lose.');
    const saved = sim.save(g);
    let won = 0;
    for (let i = 0; i < 400; i++) {
      const c = sim.load(saved)!;
      c.rng = i * 7919 + 1;
      sim.play(c);
      if (c.beats.some((b) => b.kind === 'fight' && b.place === 'cambridge' && b.won)) won++;
    }
    expect(won).toBeGreaterThan(0);
  });

  it('the first month is always the warrant, known for certain', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const g = sim.create(seed, (['easy', 'fair', 'hard'] as const)[seed % 3]!);
      expect(g.intents.map((i) => [i.text, i.sure])).toEqual([['Arrest warrants in Boston.', true]]);
      sim.read(g);
      sim.play(g);
      expect(g.beats.some((b) => b.text === 'The general changed his mind.')).toBe(false);
    }
  });
});
