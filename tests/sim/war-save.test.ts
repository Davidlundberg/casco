import { describe, expect, it } from 'vitest';
import { sim, useCalendar } from '../../src/war/sim';
import type { War } from '../../src/war/types';
import { FIXTURE } from './fixture';
import { BOTS, playBot } from './war-bot';

const sound = (w: War): void => {
  expect(JSON.stringify(w, (_k, v: unknown) => (typeof v === 'number' && !Number.isFinite(v) ? 'BAD' : v))).not.toContain('"BAD"');
  for (const n of Object.values(w.stores)) expect(n).toBeGreaterThanOrEqual(0);
  for (const a of w.armies) expect(a.men, a.id).toBeGreaterThan(0);
  expect(w.armies.filter((a) => a.side === 'us').length).toBeLessThanOrEqual(4);
  expect(w.when.month).toBeLessThanOrEqual(135);
};

describe('saving', () => {
  it('saves and loads mid-game and carries on the same', () => {
    for (const bot of ['hint', 'arms', 'random'] as const) {
      const states: War[] = [];
      playBot(3, bot, 'fair', (w) => { sound(w); if (w.when.n % 4 === 2) states.push(sim.load(sim.save(w))!); });
      expect(states.length).toBeGreaterThan(0);
      for (const w of states) {
        const s = sim.save(w);
        const a = sim.load(s)!, b = sim.load(s)!;
        expect(a).toEqual(w);
        expect(sim.play(a)).toEqual(sim.play(b));
        expect(sim.save(a)).toBe(sim.save(b));
      }
    }
  });

  it('refuses anything not whole, and version 1 saves', () => {
    useCalendar(FIXTURE);
    const w = sim.create(1, 'fair');
    const s = sim.save(w);
    expect(sim.load(s)).toEqual(w);
    const resum = (body: string): string => {
      let h = 0x811c9dc5;
      for (let i = 0; i < body.length; i++) h = Math.imul(h ^ body.charCodeAt(i), 0x01000193);
      return JSON.stringify({ sum: h >>> 0, war: body });
    };
    const whole = JSON.stringify(w);
    for (const bad of ['', 'null', '{}', '[1]', 'nonsense', s.slice(0, -20), s.replace('Boston', 'Bostom'),
      resum('{"v":1}'), resum(whole.replace('"v":2', '"v":1')), resum(whole.replace('"colonies":', '"was":'))]) {
      expect(sim.load(bad), bad.slice(0, 30)).toBeNull();
    }
    useCalendar(null);
  });
});

describe('the war', () => {
  it('is the same war for the same seed and orders', () => {
    for (const bot of BOTS) expect(sim.save(playBot(11, bot).war)).toBe(sim.save(playBot(11, bot).war));
  });

  it('differs from one seed to the next', () => {
    const seen = new Set([1, 2, 3, 4].map((s) => playBot(s, 'hint').war.chronicle.join('|')));
    expect(seen.size).toBeGreaterThan(2);
  });
});

describe('the hint and the choices', () => {
  it('points at a real, open choice and names its road; choices say what they cost and do', () => {
    for (const bot of ['hint', 'random'] as const) {
      playBot(5, bot, 'fair', (w) => {
        const h = sim.hint(w);
        const list = h?.town ? sim.choices(w, h.town) : sim.abroad(w);
        if (h) {
          const c = list.find((x) => x.key === h.key)!;
          expect(c.blocked).toBeNull();
          expect(c.road).toBe(h.road);
          expect(h.text).toContain('(By ');
          const t = sim.load(sim.save(w))!;
          expect(sim.give(t, h.key)).toBeNull();
        }
        if (w.when.n % 5) return;
        for (const c of [...sim.choices(w, 'boston'), ...sim.choices(w, 'salem'), ...sim.abroad(w)]) {
          expect(c.title, c.key).toBeTruthy();
          expect(c.does, c.key).toBeTruthy();
          expect(c.key).toMatch(/^(build|send|spy|sabotage|march|raise|drill|dig|attack|guard|escort)\|[a-z:]+\|[\w:-]+$/);
          if (c.kind === 'spy' || c.kind === 'sabotage') expect(c.risk).toMatch(/they are caught(, and .+ is taken to the Castle)?$/);
          const t = sim.load(sim.save(w))!;
          const err = sim.give(t, c.key);
          if (c.blocked) expect(err).toBe(c.blocked); else expect(err, c.key).toBeNull();
        }
      });
    }
  });

  it('offers at least three open choices in nearly every turn of peace', () => {
    let turns = 0, good = 0;
    for (const bot of BOTS) for (let s = 1; s <= 3; s++) {
      playBot(s, bot, 'fair', (w) => {
        if (w.war) return;
        turns++;
        if (sim.abroad(w).concat(sim.choices(w, 'boston'), sim.choices(w, 'cambridge'), sim.choices(w, 'salem')).filter((c) => !c.blocked).length >= 3) good++;
      });
    }
    expect(good / turns).toBeGreaterThanOrEqual(0.95);
  }, 60_000);
});
