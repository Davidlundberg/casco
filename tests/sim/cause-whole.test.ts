import { describe, expect, it } from 'vitest';
import { sim } from '../../src/cause/sim';
import { PLACE_IDS } from '../../src/cause/sim/data';
import { hid } from '../../src/cause/sim/lib';
import type { Game, Level } from '../../src/cause/types';
import { company, end, ok, start, toOrders } from './cause-help';

describe('promises, flags and the news', () => {
  const asked = (nation: 'stockbridge' | 'oneida', answer: string): Game => {
    const g = start();
    for (let i = 0; i < 2; i++) { ok(g, `adams:envoy:${nation}`); end(g); if (i === 0) toOrders(g); }
    sim.read(g);
    g.coin = 50;
    expect(sim.answer(g, answer)).toBeNull();
    return g;
  };

  it('brings the Mohicans once it is war, only if they have your word', () => {
    for (const [answer, came] of [['uphold', true], ['refuse', false]] as const) {
      const g = toOrders(asked('stockbridge', answer));
      g.war = true;
      g.patience = 0;
      end(g);
      const line = g.beats.filter((b) => b.kind === 'word' && b.place === 'stockbridge');
      expect(line.length, answer).toBe(came ? 1 : 0);
      if (came) expect(line[0].text).toMatch(/^Men from Stockbridge choose to join/);
      toOrders(g);
      end(g);
      expect(g.beats.some((b) => b.kind === 'word' && b.place === 'stockbridge')).toBe(false);
    }
  });

  it('ends the Oneida trade when the promise is broken, for good', () => {
    const g = asked('oneida', 'press');
    expect(g.nations.oneida).toMatchObject({ trade: false, promise: 'broken' });
    toOrders(g);
    expect(sim.ledger(g).some((l) => l.text.includes('Oneida'))).toBe(false);
    expect(sim.give(g, 'adams:envoy:oneida')).toMatch(/answer/);
  });

  it('keeps flags, takes no patience for the line that says so, and tells a card only once', () => {
    const g = sim.create(1, 'fair');
    while (g.card?.id !== 'tea') {
      if (g.phase === 'orders') end(g);
      if (g.phase === 'card' && !g.card!.after) sim.answer(g, g.card!.answers.at(-1)!.id);
      if (g.phase === 'pick') sim.choose(g, g.pick!.places.find((p) => !g.pick!.chosen.includes(p))!);
      else sim.read(g);
    }
    const quiet = sim.load(sim.save(g))!, before = quiet.patience;
    const resign = quiet.card!.answers.find((a) => a.id === 'resign')!;
    // London is wholly patient, so the card does not promise a step that would win nothing
    expect(resign.gains.join()).not.toMatch(/patience/);
    sim.answer(quiet, 'resign');
    expect(quiet.patience).toBe(before);
    const beats = g.beats.length;
    sim.answer(g, 'destroy');
    expect(hid(g).flags).toContain('tea');
    expect(g.patience).toBeLessThan(before);
    expect(g.beats.slice(beats).every((b) => b.kind === 'move')).toBe(true);
  });

  it('tells a taken fort in one line beside the fight', () => {
    const g = start(2);
    for (const f of g.forces) if (f.side === 'us') { f.at = 'springfield'; f.men = 1500; }
    ok(g, `${company(g, 'Concord')}:march:ticonderoga`);
    end(g);
    expect(g.places.ticonderoga).toMatchObject({ held: true, store: 'us' });
    const about = g.beats.filter((b) => b.kind !== 'move' && b.kind !== 'london' && /fort|Ticonderoga|cannon/.test(b.text) && !/join/.test(b.text));
    expect(about.map((b) => b.kind), JSON.stringify(about.map((b) => 'text' in b && b.text))).toEqual(['fight', 'word']);
  });
});

/** every state a player can be in comes back from a save as it was */
function kept(g: Game): Game {
  const text = sim.save(g), back = sim.load(text);
  if (!back || sim.save(back) !== text) throw new Error(`the save of ${g.when}, ${g.phase}, does not come back`);
  return back;
}

/** a player who taps anything */
function wander(seed: number, level: Level): Game {
  let s = seed * 7919;
  const roll = (n: number): number => { s = (s * 48271) % 2147483647; return s % n; };
  const any = <T>(a: T[]): T => a[roll(a.length)];
  let g = sim.create(seed, level), seasons = 0;
  for (let step = 0; step < 600 && g.phase !== 'end'; step++) {
    expect(g.patience).toBeGreaterThanOrEqual(0);
    expect(g.patience).toBeLessThanOrEqual(4);
    for (const p of Object.values(g.places)) expect(Math.abs(p.support)).toBeLessThanOrEqual(3);
    expect(g.coin).toBeGreaterThanOrEqual(0);
    if (g.phase === 'card') {
      const open = g.card!.answers.filter((a) => !a.blocked);
      if (g.card!.answers.length && !g.card!.after) expect(sim.answer(g, any(open).id)).toBeNull();
      if (step % 5 === 0) g = kept(g);
      sim.read(g);
    } else if (g.phase === 'pick') sim.choose(g, any(g.pick!.places.filter((p) => !g.pick!.chosen.includes(p))));
    else if (g.phase === 'news') { g = kept(g); sim.read(g); } else if (g.phase === 'battle') {
      g = kept(g);
      if (roll(2)) { sim.command(g); sim.shift(g, 0, 1); sim.round(g); if (roll(3) === 0) sim.retreat(g); }
      sim.leave(g);
      sim.leaveField(g);
    } else {
      const known = Object.values(g.people).filter((p) => p.known && !p.seated && !p.fallen);
      const sitting = Object.values(g.people).filter((p) => p.seated);
      if (known.length && roll(2)) sim.seat(g, any(known).id, sitting.length >= 5 ? any(sitting).id : null);
      for (const piece of [...sim.pieces(g), 'muster']) {
        const open: { key: string; blocked: string | null }[] = piece === 'muster' ? PLACE_IDS.map((p) => ({ key: `muster:raise:${p}`, blocked: null })) : sim.options(g, piece).filter((o) => !o.blocked);
        if (open.length && roll(4)) sim.give(g, any(open).key);
      }
      for (let i = 0; i < 3; i++) {
        const p = any(PLACE_IDS), b = any(g.places[p].can);
        sim.build(g, p, b);
        if (roll(6) === 0) sim.unbuild(g, p, b);
      }
      g = kept(g);
      sim.preview(g, any(PLACE_IDS), sim.pieces(g).slice(0, 2));
      sim.end(g);
      seasons++;
    }
  }
  expect(g.phase).toBe('end');
  expect(seasons).toBe(13);
  expect(g.ending!.result).toMatch(/of 13/);
  expect(g.ending!.won).toBe(g.goal.held >= 9);
  return g;
}

describe('whole games', () => {
  for (const level of ['easy', 'fair', 'hard'] as const) {
    it(`60 random games on ${level}`, () => {
      for (let seed = 1; seed <= 60; seed++) wander(seed, level);
    }, 60000);
  }
});
