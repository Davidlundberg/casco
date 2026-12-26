/**
 * Fighting should reward thought, and no one thing should settle it. Two companies of the town meet two of regulars on
 * open ground; each case changes one, two or three things and counts how often the town holds the field.
 */
import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import { newCompany, pushApart, stepTown, volley } from '../../src/rts/sim/companies';
import { stepFoe } from '../../src/rts/sim/foes';
import type { G, C } from '../../src/rts/sim/state';
import { idx } from '../../src/rts/sim/state';
import { band, EDGE } from '../../src/rts/sim/war';
import type { TroopKind } from '../../src/rts/types';

declare const process: { env: Record<string, string | undefined> };

type Part = 'high' | 'works' | 'flank' | 'volley' | 'gun';
interface Setup { town?: Part[]; foe?: ('high' | 'works')[] }
const FULL = !!process.env.SLOW;
const FIGHTS = 500;
const SIZE = Number(process.env.SIZE ?? 15);
Object.assign(EDGE, JSON.parse(process.env.EDGE ?? '{}'));
const base = sim.save(sim.create(1, 4));

function fight(seed: number, s: Setup): boolean {
  const g = sim.load(base) as G;
  g.rng = seed * 7907;
  g.companies = [];
  g.res = [];
  g.terrain.fill('grass');
  g.buildings = g.buildings.filter((b) => b.type === 'centre');
  const x = 60.5, y = 60.5, with_ = (p: Part) => !!s.town?.includes(p);
  const put = (kind: TroopKind, at: { x: number; y: number }): C => {
    const c = newCompany(g, 'town', kind, at);
    g.companies.push(c);
    return c;
  };
  // with `flank`, the second company comes round to the side of them
  const own = [put('minutemen', { x: x - 1, y }), put('minutemen', with_('flank') ? { x: x - 5, y: y - 4 } : { x: x + 1, y })];
  if (with_('gun')) own.push(put('gun', { x: x + 3, y }));
  if (with_('works')) g.x.war.cover.push(...own.map((c) => ({ x: c.x, y: c.y })));
  const foes = [0, 1].map((i) => band(g, 'regulars', { x: x - 1 + i * 2, y: y - 4.5 }, SIZE));
  const raise = (list: C[]) => {
    for (const c of list) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) g.terrain[idx(Math.floor(c.x) + i, Math.floor(c.y) + j)] = 'hill';
  };
  if (with_('high')) raise(own);
  if (s.foe?.includes('high')) raise(foes);
  if (s.foe?.includes('works')) for (const c of foes) c.dug = true;
  for (let t = 0; t < 2400; t++) {
    g.x.tick++;
    for (const c of [...g.companies]) if (c.side === 'town') stepTown(g, c, 0.1); else stepFoe(g, c, 0.1);
    pushApart(g, 0.1);
    if (with_('volley')) for (const c of own) volley(g, c.id);
    if (!g.companies.some((c) => c.side === 'foe' && c.doing !== 'leave')) return true;
    if (own.every((c) => c.doing === 'retreat' || c.doing === 'refill' || c.reform > 0)) return false;
  }
  return false;
}

const rate = (s: Setup) => {
  let won = 0;
  for (let i = 1; i <= FIGHTS; i++) if (fight(i, s)) won++;
  return Math.round((100 * won) / FIGHTS);
};

const PARTS: Part[] = ['high', 'works', 'flank', 'volley', 'gun'];
const PAIRS = PARTS.flatMap((a, i) => PARTS.slice(i + 1).map((b) => [a, b]));
const TRIPLES = PARTS.flatMap((a, i) => PARTS.slice(i + 1).flatMap((b, j) => PARTS.slice(i + j + 2).map((c) => [a, b, c])));
/** how often the town should win with one thing on its side */
const ALONE: Record<Part, [number, number]> = { high: [62, 73], works: [67, 78], flank: [63, 76], volley: [57, 68], gun: [63, 76] };

describe('a fight is won by putting advantages together', () => {
  it('an even fight favours the regulars', () => {
    const plain = rate({});
    console.log(`plain ${plain}%`);
    expect(plain).toBeGreaterThanOrEqual(34);
    expect(plain).toBeLessThanOrEqual(46);
  }, 600_000);

  // the normal run keeps the even fight above as its one trial; SLOW=1 runs the rest
  it.skipIf(!FULL).each(PARTS)('%s alone helps, and does not settle it', (p) => {
    const won = rate({ town: [p] });
    console.log(`${p} ${won}%`);
    expect(won).toBeGreaterThanOrEqual(ALONE[p][0]);
    expect(won).toBeLessThanOrEqual(ALONE[p][1]);
  }, 600_000);

  it.skipIf(!FULL)('the enemy\'s high ground and works count against the town', () => {
    const high = rate({ foe: ['high'] }), works = rate({ foe: ['works'] });
    console.log(`their high ground ${high}%, their works ${works}%`);
    expect(high).toBeLessThanOrEqual(22);
    expect(works).toBeLessThanOrEqual(20);
  }, 600_000);

  it.skipIf(!FULL)('any two together usually win, and three nearly always', () => {
    const pairs = PAIRS;
    const triples = TRIPLES;
    const two = pairs.map((t) => [t.join('+'), rate({ town: t })] as const), three = triples.map((t) => [t.join('+'), rate({ town: t })] as const);
    console.log([...two, ...three].map(([n, w]) => `${n} ${w}%`).join(', '));
    for (const [n, w] of two) expect(w, n).toBeGreaterThanOrEqual(80);
    for (const [n, w] of three) expect(w, n).toBeGreaterThanOrEqual(93);
  }, 600_000);
});
