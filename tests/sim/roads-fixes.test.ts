/** What the screens need to be told: reasons for every fight, the danger, the result and the film's beats. */
import { describe, expect, it } from 'vitest';
import { sim } from '../../src/roads/sim';
import { cardFor } from '../../src/roads/sim/cards';
import { goalOf } from '../../src/roads/sim/goal';
import { hid, sync } from '../../src/roads/sim/lib';
import type { Beat, Force, Game, PlaceId } from '../../src/roads/types';
import { move, type BotName } from './roads-bot';

const ready = (seed = 3, level: Game['level'] = 'fair'): Game => {
  const g = sim.create(seed, level);
  sim.read(g);
  return g;
};
const company = (g: Game, id: string): Force => g.forces.find((f) => f.id === id)!;
const texts = (g: Game): string[] => g.beats.map((b) => b.text);
type Fight = Extract<Beat, { kind: 'fight' }>;
const fightIn = (g: Game): Fight => g.beats.find((b): b is Fight => b.kind === 'fight')!;

const crown = (g: Game, id: string, at: PlaceId, men: number, role: 'post' | 'column' = 'post'): void => {
  g.forces.push({ id, side: 'crown', role, name: 'The regulars', leader: 'Gage', at, men, training: 0, tired: false, supplied: true });
};
/** nobody with us, nothing coming, and one post to strike */
function strike(men: number, drill: number, them: number): Game {
  const g = ready();
  g.forces = g.forces.filter((f) => f.id !== 'ward');
  for (const p of Object.values(g.places)) { p.support = p.id === 'boston' ? -3 : 0; p.committee = false; }
  Object.assign(company(g, 'barrett'), { at: 'concord', men, training: drill });
  crown(g, 'post9', 'cambridge', them);
  hid(g).plan = { kind: 'stay' };
  hid(g).second = null;
  sync(g);
  expect(sim.give(g, 'move:barrett:cambridge')).toBeNull();
  return g;
}

describe('the fight news explains itself', () => {
  it('a loss with more men names the worth, the reasons and both losses', () => {
    let seen = 0;
    for (let i = 0; i < 40; i++) {
      const g = strike(500, 1, 240);
      company(g, 'barrett').tired = true;
      g.rng = i * 7919 + 1;
      sim.play(g);
      const f = fightIn(g);
      expect(f.why).toMatch(/^500 of our men met 240 regulars\. Ours were worth [\d,]+ in the fight, theirs [\d,]+\./);
      expect(f.why).toContain(` We lost ${f.ourLoss}, they lost ${f.theirLoss}.`);
      if (!f.won) {
        seen++;
        expect(f.why).toContain('little drill');
        expect(f.why).toContain('Each regular is worth two untrained men.');
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('a close fight says so, and a sure one does not', () => {
    const close = strike(500, 1, 300);
    sim.play(close);
    expect(fightIn(close).why).toMatch(/It was close, and it went (our way|against us)\./);
    const sure = strike(1200, 1, 100);
    sim.play(sure);
    expect(fightIn(sure).why).not.toContain('close');
  });

  it('minute men alone lose nothing of ours, and the card says they go home', () => {
    const g = ready();
    for (const p of Object.values(g.places)) p.support = p.id === 'boston' ? -3 : p.id === 'cambridge' ? 3 : 0;
    g.leaders.revere.at = 'charlestown';
    for (const id of ['barrett', 'ward']) company(g, id).at = 'providence';
    hid(g).plan = { kind: 'column', path: ['cambridge'], bySea: false, men: 3000, april: false, officer: 'Gage' };
    sync(g);
    expect(sim.preview(g, 'cambridge', [])!.after).toMatch(/^The minute men go home\. /);
    sim.play(g);
    const f = fightIn(g);
    expect(f.why).toMatch(/^[\d,]+ minute men met 3,000 regulars\./);
    expect(f.why).toContain(`They lost ${f.theirLoss}.`);
    expect(f.why).not.toContain('We lost');
  });
});

describe('words the player needs', () => {
  it('a return by sea says where it can be caught, and a strike there is fought first', () => {
    const g = ready();
    crown(g, 'column', 'salem', 240, 'column');
    hid(g).column = { target: 'salem', home: true, bySea: true, april: false };
    hid(g).plan = { kind: 'march', path: ['boston'], home: true };
    hid(g).second = null;
    g.turn = 3;
    Object.assign(company(g, 'barrett'), { at: 'charlestown', men: 1200, training: 3 });
    sync(g);
    expect(sim.give(g, 'move:barrett:salem')).toBeNull();
    sim.play(g);
    expect(fightIn(g).place).toBe('salem');
    expect(texts(g)).not.toContain('The regulars sail back to Boston.');
  });

  it('the sea arrow reads so', async () => {
    const { show } = await import('../../src/roads/sim/crown');
    const g = ready();
    crown(g, 'column', 'salem', 211, 'column');
    hid(g).column = { target: 'salem', home: true, bySea: true, april: false };
    hid(g).plan = { kind: 'march', path: ['boston'], home: true };
    show(g);
    expect(g.intents[0]!.text).toBe('211 regulars sail back to Boston.');
    expect(g.intents[0]!.why).toBe('They go by sea. Only a strike where they stand can catch them.');
  });

  it('the goal line holds the April need until April is beaten', () => {
    const g = ready();
    expect(g.goal.now).toBe('5 of 7 towns. Both stores safe. April: 1,500 to beat.');
    hid(g).april = 'won';
    expect(goalOf(g).now).toBe('5 of 7 towns. Both stores safe. April beaten.');
  });

  it('the danger names who stands in Boston when one leader is held and warrants are out', () => {
    const g = ready();
    expect(g.goal.danger).toBeNull();
    g.leaders.adams.held = true;
    g.goal = goalOf(g);
    expect(g.goal.danger).toBe('If Warren or Revere is taken, you lose.');
    expect(sim.give(g, 'move:warren:cambridge')).toBeNull();
    expect(g.goal.danger).toBe('If Revere is taken, you lose.');
    expect(sim.give(g, 'move:revere:cambridge')).toBeNull();
    expect(g.goal.danger).toBeNull();
    sim.undo(g, 'revere');
    expect(g.goal.danger).toBe('If Revere is taken, you lose.');
    hid(g).plan = { kind: 'stay' };
    expect(goalOf(g).danger).toBeNull();
    expect(g.goal.needs).toHaveLength(3);
  });

  it('every ending says the result plainly', () => {
    const g = ready();
    g.leaders.adams.held = true;
    hid(g).plan = { kind: 'arrest' };
    sim.play(g);
    expect(g.ending).toMatchObject({ result: 'You lost.', title: 'The leaders are taken', text: 'Two of your three leaders are held. One voice is not enough to carry the towns. Move them out of Boston when the warrants are out.' });
    expect(g.goal.danger).toBeNull();
    expect(g.ending!.history).toContain('At Salem in February a raised drawbridge and a crowd held up Leslie, and he left without the guns.');
    const none = ready();
    none.forces = none.forces.filter((f) => f.side !== 'us');
    sim.play(none);
    expect(none.ending).toMatchObject({ result: 'You lost.', title: 'No army is left' });
  });

  it('results for won, drawn and lost', async () => {
    const { endingOf } = await import('../../src/roads/sim/goal');
    const g = ready();
    const set = (...done: boolean[]): void => { g.goal.needs.forEach((n, i) => { n.done = done[i]!; }); };
    set(true, true, true);
    expect(endingOf(g, null).result).toBe('You won.');
    set(true, true, false);
    expect(endingOf(g, null).result).toBe('Not quite: 2 of 3 goals met.');
    set(true, false, false);
    expect(endingOf(g, null).result).toBe('You lost.');
  });

  it('the Leslie card comes only with a march on Salem for its powder, and keeps the end to itself', () => {
    const g = ready();
    hid(g).plan = { kind: 'column', path: ['salem'], bySea: true, men: 240, april: false, officer: 'Leslie' };
    expect(cardFor(5, g)!.text).toBe('In February 1775 Lieutenant Colonel Leslie marched on Salem with 250 men for cannon and powder. Now his men are coming.');
    g.places.salem.store = false;
    expect(cardFor(5, g)).toBeNull();
    g.places.salem.store = true;
    hid(g).plan = { kind: 'stay' };
    expect(cardFor(5, g)).toBeNull();
    expect(cardFor(1, g)!.title).toBe('A Provincial Congress');
  });

  it('town news is worded by where the town ends', () => {
    const run = (from: number, set: (g: Game) => void): string => {
      const g = ready();
      for (const p of Object.values(g.places)) { p.support = p.id === 'boston' ? -3 : 0; p.committee = false; }
      g.places.concord.support = from;
      hid(g).plan = { kind: 'stay' };
      hid(g).second = null;
      set(g);
      sync(g);
      sim.play(g);
      return texts(g).find((t) => /^Concord (comes|warms|cools|is no|leans)/.test(t))!;
    };
    const raid = (g: Game): void => {
      crown(g, 'column', 'cambridge', 700, 'column');
      for (const id of ['barrett', 'ward']) company(g, id).at = 'providence';
      hid(g).column = { target: 'concord', home: false, bySea: false, april: false };
      hid(g).plan = { kind: 'march', path: ['concord'], home: false };
    };
    expect(run(3, raid)).toBe('Concord cools, but is still with us: the powder was lost.');
    expect(run(1, raid)).toBe('Concord is no longer with us: the powder was lost.');
    expect(run(0, raid)).toBe('Concord leans to the Crown: the powder was lost.');
    const speak = (g: Game): void => { g.leaders.adams.at = 'concord'; g.orders = [{ key: 'act:adams:speak', piece: 'adams', title: '' }]; };
    expect(run(-3, speak)).toMatch(/^Concord warms to us/);
    expect(run(0, speak)).toMatch(/^Concord comes toward us/);
  });

  it('one arrest is one arrest', () => {
    const g = ready();
    hid(g).plan = { kind: 'arrest' };
    sim.play(g);
    expect(texts(g).some((t) => t.includes('outrage at the arrest.'))).toBe(true);
    expect(texts(g).join(' ')).not.toContain('arrests');
  });

  it('the committee text is short', () => {
    for (const at of ['cambridge', 'concord', 'worcester', 'salem', 'providence'] as const) {
      const g = ready();
      g.leaders.warren.at = at;
      const does = sim.options(g, 'warren').find((o) => o.key === 'act:warren:committee')!.does;
      expect(does.startsWith('Twice the minute men here.')).toBe(true);
      expect(does.length).toBeLessThan(100);
      expect(does.includes('Shows the Crown\'s real plan.')).toBe(at === 'cambridge');
    }
  });
});

describe('the film beats', () => {
  it('every march says how many, and every force that leaves says so', () => {
    let moves = 0;
    let gone = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const bot: BotName = (['random', 'army', 'follow'] as const)[seed % 3]!;
      const g = sim.create(seed, (['easy', 'fair', 'hard'] as const)[seed % 3]!);
      let s = seed;
      const roll = (): number => ((s = (s * 48271) % 2147483647) / 2147483647);
      while (g.phase !== 'end') {
        sim.read(g);
        const had = new Set(g.forces.map((f) => f.id));
        move(g, bot, roll);
        sim.play(g);
        const left = new Set<string>();
        for (const b of g.beats) {
          if (b.kind === 'move') {
            if (b.piece in g.leaders) continue;
            moves++;
            expect(b.men, b.text).toBeGreaterThan(0);
            expect(left.has(b.piece), b.text).toBe(false);
            had.add(b.piece);
          } else if (b.kind === 'word' && b.gone) {
            gone++;
            left.add(b.gone);
          }
        }
        /* a force on the board before that is not there now left with a line, marched into Boston, or a post became the column */
        for (const id of had) {
          if (g.forces.some((f) => f.id === id) || left.has(id)) continue;
          const home = g.beats.some((b) => b.kind === 'move' && b.piece === id && b.to === 'boston');
          expect(home || id.startsWith('post'), `seed ${seed} ${id}: ${texts(g).join(' ')}`).toBe(true);
        }
      }
    }
    expect(moves).toBeGreaterThan(500);
    expect(gone).toBeGreaterThan(50);
  }, 120_000);
});

describe('loading a save', () => {
  const bad = (change: (g: Record<string, any>) => void): Game | null => {
    const g = JSON.parse(sim.save(ready())) as Record<string, any>;
    change(g);
    return sim.load(JSON.stringify(g));
  };
  it('turns away a damaged save', () => {
    expect(bad(() => {})).not.toBeNull();
    const harm: ((g: Record<string, any>) => void)[] = [
      (g) => { g.level = 'brutal'; }, (g) => { delete g.places.salem; }, (g) => { delete g.leaders.warren; },
      (g) => { g.forces = {}; }, (g) => { delete g.orders; }, (g) => { delete g.intents; }, (g) => { delete g.beats; }, (g) => { delete g.story; },
      (g) => { g.forces[0].at = 'albany'; }, (g) => { g.leaders.adams.at = 'albany'; },
      (g) => { delete g.goal; }, (g) => { delete g.goal.needs; }, (g) => { g.hidden = {}; }, (g) => { delete g.hidden.plan; },
      (g) => { g.phase = 'lunch'; }, (g) => { g.phase = 'card'; g.card = null; }, (g) => { g.phase = 'end'; g.ending = null; },
    ];
    for (const [i, h] of harm.entries()) expect(bad(h), String(i)).toBeNull();
    for (const t of ['null', '3', '{}', 'nonsense']) expect(sim.load(t)).toBeNull();
  });
  it('an older save loads with no danger', () => {
    expect(bad((g) => { delete g.goal.danger; })!.goal.danger).toBeNull();
  });
});
