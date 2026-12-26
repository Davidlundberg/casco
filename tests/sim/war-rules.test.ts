import { describe, expect, it } from 'vitest';
import { sim } from '../../src/war/sim';
import { TOWN_IDS } from '../../src/war/sim/data';
import type { War } from '../../src/war/types';
import { BOTS, playBot } from './war-bot';

declare const process: { env: Record<string, string | undefined> };

const clone = (w: War): War => sim.load(sim.save(w))!;
const sound = (w: War): void => {
  const bad = JSON.stringify(w, (_k, v: unknown) => (typeof v === 'number' && !Number.isFinite(v) ? 'BAD' : v));
  expect(bad.includes('"BAD"')).toBe(false);
  expect(w.stores.coin).toBeGreaterThanOrEqual(0);
  expect(w.stores.powder).toBeGreaterThanOrEqual(0);
  for (const a of w.armies) expect(a.men, a.id).toBeGreaterThan(0);
  expect(w.armies.filter((a) => a.side === 'us').length).toBeLessThanOrEqual(4);
  expect(w.season.n).toBeLessThanOrEqual(6);
};

/** every state a bot passes through, at the start of each of its turns */
function states(seed: number, bot: (typeof BOTS)[number]): War[] {
  const out: War[] = [];
  playBot(seed, bot, 'fair', (w) => out.push(clone(w)));
  return out;
}

describe('the war', () => {
  it('is the same war for the same seed and orders', () => {
    for (const bot of BOTS) expect(sim.save(playBot(11, bot).war)).toBe(sim.save(playBot(11, bot).war));
  });

  it('differs from one seed to the next', () => {
    for (const bot of ['hint', 'random'] as const) {
      const seen = new Set([1, 2, 3, 4, 5, 6].map((s) => playBot(s, bot).war.chronicle.join('|')));
      expect(seen.size, bot).toBeGreaterThan(2);
    }
  });

  it('saves and loads at every turn and carries on the same', () => {
    for (const w of states(3, 'hint').concat(states(4, 'random'))) {
      const s = sim.save(w);
      const back = sim.load(s);
      expect(back).toEqual(w);
    }
    const a = sim.create(5, 'fair');
    sim.answer(a, a.news[0]!.choices[0]!.key);
    const b = clone(a);
    expect(sim.play(a)).toEqual(sim.play(b));
    expect(sim.save(a)).toBe(sim.save(b));
  });

  it('refuses damaged saves', () => {
    const s = sim.save(sim.create(1, 'fair'));
    for (const bad of ['', 'null', '{}', '[1]', 'nonsense', s.slice(0, -20), s.replace('Boston', 'Bostom'), JSON.stringify({ sum: 0, war: '{"v":1}' })]) {
      expect(sim.load(bad), bad.slice(0, 30)).toBeNull();
    }
  });

  it('says why when it refuses, and accepts what it offers', () => {
    for (const bot of ['hint', 'random', 'builder'] as const) for (const w of states(9, bot)) {
      for (const town of TOWN_IDS) {
        const list = sim.choices(w, town);
        const people = list.filter((c) => c.person);
        expect(list.length - people.length).toBeLessThanOrEqual(4);
        expect(new Set(people.map((c) => c.person)).size).toBeLessThanOrEqual(3);
        for (const p of people) {
          const ways = people.filter((c) => c.person === p.person).length;
          expect(ways, p.key).toBeGreaterThanOrEqual(2);
          expect(ways, p.key).toBeLessThanOrEqual(3);
          expect(p.says, p.key).toBeTruthy();
        }
        expect(new Set(list.map((c) => c.key)).size).toBe(list.length);
        for (const c of list) {
          expect(c.title.split(' ').length, c.title).toBeLessThanOrEqual(5);
          expect(c.does.split(' ').length, c.does).toBeLessThanOrEqual(12);
          const t = clone(w);
          const err = sim.give(t, c.key);
          if (c.blocked) expect(err).toBe(c.blocked);
          else {
            expect(err, c.key).toBeNull();
            sound(t);
            expect(sim.undo(t, c.key)).toBeNull();
            expect(t.stores).toEqual(w.stores);
            expect(t.people).toEqual(w.people);
          }
        }
      }
      const h = sim.hint(w);
      if (h) expect(sim.choices(w, h.town).find((c) => c.key === h.key)?.blocked).toBeNull();
    }
  }, 60_000);

  it('fires no shot before the war, and offers none', () => {
    for (let s = 1; s <= 40; s++) for (const bot of BOTS) {
      const r = playBot(s, bot, 'fair', (w) => {
        if (w.war) return;
        expect(w.armies.every((a) => a.side === 'crown' || w.towns[a.at].held !== 'crown' || a.at === 'boston')).toBe(true);
        if (w.phase !== 'orders') return;
        for (const town of TOWN_IDS) for (const c of sim.choices(w, town)) {
          if (c.kind === 'march' && w.towns[town].held === 'crown') expect(c.blocked).not.toBeNull();
        }
      });
      expect(r.shotsBeforeWar).toBe(false);
    }
  });

  it('always ends, soundly, whoever plays', () => {
    const n = process.env.SLOW ? 1500 : 60;
    for (const level of ['easy', 'fair', 'hard'] as const) for (const bot of BOTS) for (let s = 100; s < 100 + n; s++) {
      const r = playBot(s, bot, level, s % 10 ? undefined : sound);
      expect(r.war.ending, `${bot} ${level} ${s}`).not.toBeNull();
      sound(r.war);
    }
  }, 600_000);
});

describe('turns in the war', () => {
  it('starts it in spring at Concord when the player stands there, and tells it beside history', () => {
    const w = sim.create(2, 'fair');
    while (!w.war) {
      if (w.phase === 'news') {
        const c = w.news[0]!.choices;
        const stand = w.season.n === 2 ? c.find((x) => x.key === 'column:stand') : c.find((x) => x.key === 'column:hide');
        expect(sim.answer(w, (stand ?? c[0]!).key)).toBeNull();
      } else if (w.phase === 'orders') sim.play(w);
      else if (w.phase === 'battle') {
        if (w.battle!.over) sim.go(w); else expect(sim.tactic(w, 'volley')).toBeNull();
      } else sim.go(w);
    }
    expect(w.season).toMatchObject({ name: 'Spring', year: 1775 });
    expect(w.mirrors.at(-1)?.id).toBe('firstshot');
  }, 60_000);
});

it('shows each great moment once, whoever plays', () => {
  const seen = new Set<string>();
  for (let s = 1; s <= 80; s++) for (const bot of ['hint', 'random', 'rusher'] as const) {
    const ids = playBot(s, bot).war.mirrors.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) seen.add(id);
  }
  for (const id of ['firstshot', 'hill', 'fort', 'freed', 'nofort']) expect(seen, id).toContain(id);
});

it('gives the people plenty to say, and lets trust and refusals tell', () => {
  const lines = new Set<string>();
  for (let s = 1; s <= 30; s++) for (const bot of ['hint', 'random'] as const) {
    playBot(s, bot, 'fair', (w) => {
      if (w.phase === 'orders') for (const t of TOWN_IDS) for (const c of sim.choices(w, t)) if (c.says) lines.add(c.says);
      for (const n of w.news) expect(n.text.split(' ').length, n.id).toBeLessThan(40);
      for (const n of w.news) expect(n.by, n.id).not.toBeNull();
    });
  }
  expect(lines.size).toBeGreaterThanOrEqual(40);

  const w = sim.create(3, 'fair');
  const cards: string[] = [];
  while (w.season.n < 3 && w.phase !== 'end') {
    if (w.phase === 'news') {
      const n = w.news[0]!;
      cards.push(n.id);
      sim.answer(w, (n.choices.find((c) => c.key === 'rouse:no') ?? n.choices[0]!).key);
    } else if (w.phase === 'orders') sim.play(w);
    else if (w.phase === 'battle' && !w.battle!.over) sim.tactic(w, 'volley');
    else sim.go(w);
  }
  expect(cards).toContain('adamsown');
  expect(w.people.adams.trust).toBeLessThan(45);
});

it('lets a prepared storm go either way and an unready one fail', () => {
  let ready = 0, won = 0;
  for (let s = 1; s <= 200; s++) {
    let fair = false;
    const end = playBot(s, 'stormer', 'fair', (w) => {
      if (w.phase === 'orders') fair ||= sim.choices(w, 'boston').some((c) => c.does.includes('A fair chance') && !c.blocked);
    }).war;
    if (fair) { ready++; if (end.hidden.freed === 'storm') won++; }
    expect(playBot(s, 'rusher').war.hidden.freed).not.toBe('storm');
  }
  expect(ready).toBeGreaterThan(40);
  expect(won / ready).toBeGreaterThan(0.45);
  expect(won / ready).toBeLessThan(0.65);
});

it('tells a season in nine beats at most, and offers Boston four things to build', () => {
  for (let s = 1; s <= 40; s++) for (const bot of BOTS) {
    const w = sim.create(s, 'fair');
    expect(sim.choices(w, 'boston').filter((c) => c.kind === 'build').length).toBe(4);
    let shown = 0;
    for (let i = 0; i < 400 && w.phase !== 'end'; i++) {
      const n = w.season.n;
      let beats: ReturnType<typeof sim.play> = [];
      if (w.phase === 'news') sim.answer(w, w.news[0]!.choices[0]!.key);
      else if (w.phase === 'orders') {
        for (let k = 0; k < 4; k++) { const h = bot === 'hint' ? sim.hint(w) : null; if (h) sim.give(w, h.key); }
        beats = sim.play(w);
      } else if (w.phase === 'battle' && !w.battle!.over) sim.tactic(w, 'volley');
      else beats = sim.go(w);
      shown += beats.length;
      expect(shown, `${s} ${bot} season ${n}`).toBeLessThanOrEqual(9);
      if (w.season.n !== n) shown = 0;
    }
  }
});

it('calls no town a lean, in anything the player reads', () => {
  for (let s = 1; s <= 10; s++) for (const bot of BOTS) playBot(s, bot, 'fair', (w) => {
    const read = [...w.news.flatMap((n) => [n.text, ...n.choices.map((c) => c.does)]), ...w.mirrors.map((m) => m.follows + m.yours),
      ...TOWN_IDS.flatMap((t) => sim.choices(w, t).map((c) => `${c.does} ${c.blocked ?? ''}`))];
    expect(read.join(' ')).not.toMatch(/\blean(s|ing)?\b/i);
  });
});

it('the hint never gives one leader two things to do', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const w = sim.create(seed, 'fair');
    for (let i = 0; i < 120 && w.phase !== 'end'; i++) {
      if (w.phase === 'news') sim.answer(w, w.news[0]!.choices[0]!.key);
      else if (w.phase === 'orders') {
        const given: string[] = [];
        for (let h = sim.hint(w); h && !sim.give(w, h.key); h = sim.hint(w)) given.push(h.key);
        const marching = given.filter((k) => k.startsWith('march|')).map((k) => w.armies.find((a) => a.id === k.split('|')[2])!.leader);
        const errands = given.filter((k) => k.startsWith('send|')).map((k) => w.people[k.split('|')[2]!.split(':')[0] as keyof typeof w.people].name);
        expect(marching.filter((n) => errands.includes(n)), `seed ${seed}`).toEqual([]);
        sim.play(w);
      } else if (w.phase === 'battle' && !w.battle!.over) sim.tactic(w, w.battle!.orders.find((o) => !o.blocked)!.id);
      else sim.go(w);
    }
    expect(w.phase, `seed ${seed}`).toBe('end');
  }
}, 60_000);
