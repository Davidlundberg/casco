import { describe, expect, it } from 'vitest';
import { fallBack, forecast, leaveIt, open, playRound, setOrder, shiftMen } from '../../src/cause/sim/battle';
import type { Rnd, Setup } from '../../src/cause/sim/inner';
import type { Battle, Tactic } from '../../src/cause/types';

const WINGS = [0, 1, 2] as const;
const FIGHTS = 1200;

function seeded(seed: number): Rnd {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function setup(ours = 600, theirs = 600, more: Partial<Setup> = {}): Setup {
  return {
    place: 'concord', title: 'The fight at Concord', ground: 'road', attacker: 'crown',
    ours: { men: ours, worth: 1 }, theirs: { men: theirs, worth: 1 },
    cover: [0, 0, 0], eyes: false, names: ['The left', 'The bridge', 'The right'], militia: 0,
    ifWon: 'Concord stays ours.', ifLost: 'The column takes the stores.', for: ['Stores'], against: ['Regulars'], ...more,
  };
}

/** A player who reads the plans, answers each, and moves men to a wing that can still be won. */
function answer(b: Battle, rnd: Rnd, shifts = true) {
  const best: Record<Tactic, Tactic> = { charge: 'hold', volley: 'charge', hold: 'volley' };
  // how much the right answer is worth against each plan
  const good: Record<Tactic, number> = { charge: 2.3, volley: 1.33, hold: 1.2 };
  while (b.stage !== 'over') {
    const odds = (i: 0 | 1 | 2) => b.wings[i].ours * b.edge / Math.max(1, b.wings[i].theirs);
    const open = WINGS.filter(i => !b.wings[i].broken);
    if (shifts && open.length === 3) {
      // from the wing least likely to be won into the one beside it that needs the men next
      const rank = [...open].sort((x, y) => odds(x) ** 2 * good[b.wings[x].plan] - odds(y) ** 2 * good[b.wings[y].plan]);
      const to = rank.slice(1).find(i => Math.abs(i - rank[0]) === 1);
      if (to !== undefined) shiftMen(b, rank[0], to);
    }
    for (const i of open) setOrder(b, i, best[b.wings[i].plan]);
    playRound(b, rnd);
  }
}

const sum = (b: Battle, k: 'ours' | 'theirs' | 'oursAtFirst' | 'theirsAtFirst') => b.wings.reduce((n, w) => n + w[k], 0);

function measure(s: Setup, play: (b: Battle, rnd: Rnd) => void = leaveIt) {
  let wins = 0, rounds = 0, winner = 0, loser = 0;
  const lengths = [0, 0, 0, 0, 0, 0];
  const rnd = seeded(41);
  for (let n = 0; n < FIGHTS; n++) {
    const b = open(s, rnd);
    play(b, rnd);
    const us = 1 - sum(b, 'ours') / sum(b, 'oursAtFirst'), them = 1 - sum(b, 'theirs') / sum(b, 'theirsAtFirst');
    const won = b.over!.won;
    if (won) wins++;
    winner += won ? us : them;
    loser += won ? them : us;
    rounds += b.round;
    lengths[b.round]++;
  }
  return { chance: 100 * wins / FIGHTS, rounds: rounds / FIGHTS, winner: 100 * winner / FIGHTS, loser: 100 * loser / FIGHTS, lengths };
}


describe('how a fight goes, left to play out', () => {
  const equal = measure(setup());

  it('is even between equals, whoever attacks', () => {
    expect(equal.chance).toBeGreaterThan(44);
    expect(equal.chance).toBeLessThan(57);
    const ours = measure(setup(600, 600, { attacker: 'us' }));
    expect(ours.chance).toBeGreaterThan(44);
    expect(ours.chance).toBeLessThan(57);
  }, 30000);

  it('favors a fifth more men about 70 in 100, and twice as many above 97', () => {
    const fifth = measure(setup(720, 600)).chance;
    expect(fifth).toBeGreaterThan(65);
    expect(fifth).toBeLessThan(79);
    expect(measure(setup(1200, 600)).chance).toBeGreaterThan(97);
    expect(measure(setup(600, 1200)).chance).toBeLessThan(3);
  }, 30000);

  it('counts what a man is worth as it counts men', () => {
    const better = measure(setup(600, 600, { ours: { men: 600, worth: 1.5 }, theirs: { men: 900, worth: 1 } })).chance;
    expect(Math.abs(better - equal.chance)).toBeLessThan(5);
  }, 30000);

  it('lasts 3 to 5 rounds', () => {
    // men turned on a wing can finish it early, but hardly ever
    expect((equal.lengths[1] + equal.lengths[2]) / FIGHTS).toBeLessThan(0.01);
    expect(equal.rounds).toBeGreaterThan(3.2);
    expect(equal.rounds).toBeLessThan(4.3);
  });

  it('costs the winner 5 to 15 in a hundred of his men and the loser 15 to 35', () => {
    expect(equal.winner).toBeGreaterThan(5);
    expect(equal.winner).toBeLessThan(15);
    expect(equal.loser).toBeGreaterThan(15);
    expect(equal.loser).toBeLessThan(35);
  });

  it('rewards reading the plans by about 15 points, and no more than 25', () => {
    for (const attacker of ['us', 'crown'] as const) {
      const s = setup(600, 600, { attacker });
      const gain = measure(s, answer).chance - measure(s).chance;
      expect(gain).toBeGreaterThan(11);
      expect(gain).toBeLessThan(25);
    }
  }, 30000);

  it('spares the defender what the ground gives', () => {
    const covered = measure(setup(600, 600, { cover: [0.2, 0.2, 0.2] })).chance;
    expect(covered).toBeGreaterThan(equal.chance + 15);
  }, 30000);
});

describe('the forecast', () => {
  it('is cheap and the same each time', () => {
    const s = setup(700, 600, { militia: 120 });
    forecast(s);
    const t = performance.now();
    for (let i = 0; i < 20; i++) forecast(s);
    expect((performance.now() - t) / 20).toBeLessThan(5);
    expect(forecast(s)).toEqual(forecast(s));
  });

  it('tells the truth about the chance, and carries what it was given', () => {
    for (const men of [500, 600, 720]) {
      const p = forecast(setup(men, 600));
      expect(Math.abs(p.chance * 100 - measure(setup(men, 600)).chance)).toBeLessThan(15);
    }
    const p = forecast(setup(1200, 600, { militia: 120 }));
    expect(p).toMatchObject({ ours: 1200, theirs: 600, militia: 120, verdict: 'You will almost certainly win.', for: ['Stores'], worth: [1200, 600] });
    expect(p.ourLoss[0]).toBeLessThanOrEqual(p.ourLoss[1]);
    expect(forecast(setup(300, 900)).verdict).toBe('You will almost certainly lose.');
  }, 30000);
});

describe('the battle as it is played', () => {
  const fresh = (seed = 3, s = setup()) => open(s, seeded(seed));

  it('survives being saved mid-fight', () => {
    const rnd = seeded(9);
    const b = fresh();
    const saved: Battle = JSON.parse(JSON.stringify(b));
    expect(saved).toEqual(b);
    playRound(b, rnd);
    expect(b.stage).toBe('fight');
    const again: Battle = JSON.parse(JSON.stringify(b));
    playRound(b, seeded(5));
    playRound(again, seeded(5));
    expect(again).toEqual(b);
  });

  it('does what he said he would', () => {
    // we hold everywhere, so what we lose tells what he did: next to nothing if he held too
    for (let seed = 1; seed <= 50; seed++) {
      const b = fresh(seed);
      WINGS.forEach(i => setOrder(b, i, 'hold'));
      const plans = b.wings.map(w => w.plan);
      playRound(b, seeded(seed));
      b.wings.forEach((w, i) => {
        const share = w.fell[0] / w.theirsAtFirst;
        if (plans[i] === 'hold') expect(share).toBeLessThan(0.07);
        if (plans[i] === 'charge') expect(share).toBeGreaterThan(0.03);
        if (plans[i] === 'volley') expect(share).toBeLessThan(0.13);
      });
    }
  });

  it('keeps every man accounted for, and ends', () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const rnd = seeded(seed);
      const b = open(setup(50 + Math.floor(rnd() * 1400), 1 + Math.floor(rnd() * 1400), { attacker: seed % 2 ? 'us' : 'crown', cover: [0.4, 0, 0.6] }), rnd);
      answer(b, rnd);
      expect(b.round).toBeLessThanOrEqual(5);
      for (const w of b.wings) for (const n of [w.ours, w.theirs, w.oursAtFirst, w.theirsAtFirst]) {
        expect(Number.isInteger(n) && n >= 0).toBe(true);
      }
      expect(sum(b, 'ours')).toBeLessThanOrEqual(sum(b, 'oursAtFirst'));
      expect(sum(b, 'theirs')).toBeLessThanOrEqual(sum(b, 'theirsAtFirst'));
    }
  }, 30000);

  it('moves a third of a wing next door, once a round', () => {
    const b = fresh(3, setup(600, 450));
    expect(shiftMen(b, 0, 2)).toBe('Men can only move to the next wing.');
    expect(shiftMen(b, 0, 1)).toBeNull();
    expect(b.wings.map(w => w.ours)).toEqual([133, 267, 200]);
    expect(b.wings.map(w => w.oursAtFirst)).toEqual([133, 267, 200]);
    expect(b.told[0]).toBe('67 of your men move from the left to the bridge.');
    expect(shiftMen(b, 2, 1)).toBe('You have moved men already this round.');
    playRound(b, seeded(2));
    for (const w of b.wings) w.broken = null;
    expect(shiftMen(b, 2, 1)).toBeNull();
  });

  it('breaks a wing, turns half the winners on the next, and gives the field on two', () => {
    const b = fresh(3, setup(900, 450));
    const rnd = seeded(4);
    while (b.stage !== 'over' && !b.wings.some(w => w.broken)) playRound(b, rnd);
    expect(b.wings.some(w => w.broken === 'us')).toBe(false);
    expect(b.told.some(t => /^They give way on the (left|bridge|right)\.$/.test(t))).toBe(true);
    expect(b.told.some(t => /^\d+ of your men turn on (the )?(left|bridge|right)\.$/.test(t))).toBe(true);
    leaveIt(b, rnd);
    expect(b.over!.won).toBe(true);
    expect(b.wings.filter(w => w.broken === 'them').length).toBeGreaterThanOrEqual(2);
    expect(b.over!.text).toMatch(/You hold the field.*We lost \d+ men and they lost \d+\./);
  });

  it('falls back with the men, losing five in a hundred', () => {
    const b = fresh();
    fallBack(b);
    expect(b.stage).toBe('over');
    expect(b.over).toEqual({ won: false, text: 'You fall back and save the men. We lost 30 and they lost 0.' });
    playRound(b, seeded(1));
    expect(b.round).toBe(0);
    expect(shiftMen(b, 0, 1)).toBe('The fight is over.');
  });
});
