/** Every forecast shown before the month ends is checked against what then happens there. */
import { describe, expect, it } from 'vitest';
import { sim } from '../../src/roads/sim';
import type { Beat, Game, PlaceId, Preview } from '../../src/roads/types';
import { move, type BotName } from './roads-bot';

type Fight = Extract<Beat, { kind: 'fight' }>;
const names = (g: Game): PlaceId[] => Object.keys(g.places) as PlaceId[];

/** what the beats after a fight say happened, in the words of `after` */
function told(before: Game, p: Preview, f: Fight, beforeFight: Beat[], rest: Beat[]): string | null {
  const next = rest.findIndex((b) => b.kind === 'fight' || b.kind === 'support');
  const beats = next < 0 ? rest : rest.slice(0, next);
  const said = beats.map((b) => b.text).join(' ');
  const name = (id: PlaceId): string => before.places[id].name;
  if (f.won) {
    if (/give up\./.test(said)) return /give up/.test(p.after) ? null : said;
    if (/get away by sea/.test(said)) return p.after === 'They get away by sea.' ? null : said;
    if (/cover their march home/.test(said)) return /cover their march home/.test(p.after) ? null : said;
    if (/fall back to Boston/.test(said)) return p.after === 'They fall back to Boston.' ? null : said;
    if (/slip away to Boston/.test(said)) return p.after === 'They slip away to Boston.' ? null : said;
    const back = beats.find((b) => b.kind === 'move' && b.text.startsWith('The regulars fall back'));
    if (back?.kind !== 'move') return said;
    if (!p.after.startsWith(`They fall back to ${name(back.to)}.`)) return said;
    const pushed = beats.filter((b) => b.kind === 'move' && b.from === back.to && b.piece !== back.piece);
    const broken = beats.filter((b) => / is broken/.test(b.text));
    const warned = (p.after.match(/ is pushed on to | is broken\./g) ?? []).length;
    return warned === pushed.length + broken.length ? null : said;
  }
  const company = before.forces.some((c) => c.side === 'us') && !/minute men met/.test(f.why);
  if (!company) {
    /* the card's word on where their road goes must be what they then do */
    const came = beforeFight.filter((b) => b.kind === 'move' && b.to === f.place).pop();
    const on = came?.kind === 'move' && rest.some((b) => b.kind === 'move' && b.piece === came.piece && b.from === f.place);
    const burnt = beats.some((b) => b.kind === 'store');
    const after = p.after.replace('The minute men go home. ', '');
    if (after === 'They march on.') return on ? null : said;
    if (after === 'They destroy the powder there.') return !on && burnt ? null : said;
    if (after === 'They hold the town.' || after === 'They stop there for the month.') return !on && !burnt ? null : said;
    return said;
  }
  const back = beats.find((b) => b.kind === 'move' && b.from === f.place);
  if (back?.kind === 'move') return p.after.startsWith(`We fall back to ${name(back.to)}`) ? null : said;
  return /is broken/.test(said) && /broken/.test(p.after) ? null : said;
}

function check(seed: number, bot: BotName, level: Game['level'], bad: string[], seen: { fights: number; sure: number }): void {
  const g = sim.create(seed, level);
  let s = seed * 2654435761 >>> 0;
  const roll = (): number => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  while (g.phase !== 'end') {
    sim.read(g);
    move(g, bot, roll);
    const shown = names(g).map((id) => [id, sim.preview(g, id, [])] as const);
    const before = sim.load(sim.save(g))!;
    sim.play(g);
    if (g.beats.some((b) => b.text === 'The general changed his mind.')) continue;
    const fights = g.beats.filter((b): b is Fight => b.kind === 'fight');
    for (const [id, p] of shown) {
      if (!p) continue;
      const where = `${bot} ${level} seed ${seed} turn ${before.turn} ${id} chance ${p.chance.toFixed(2)}`;
      const f = fights.find((x) => x.place === id);
      if (!f) {
        if (p.ours > 0 && p.chance === 1) bad.push(`${where}: promised a fight that never came`);
        continue;
      }
      const sure = p.chance === 0 || p.chance === 1;
      seen.fights++;
      if (sure) seen.sure++;
      if (sure && f.won !== (p.chance === 1)) bad.push(`${where}: won is ${f.won}`);
      if (f.won !== p.chance >= 0.5) continue;
      if (f.ourLoss < p.ourLoss[0] || f.ourLoss > p.ourLoss[1]) bad.push(`${where}: our loss ${f.ourLoss} not in ${p.ourLoss.join(' to ')}`);
      if (f.theirLoss < p.theirLoss[0] || f.theirLoss > p.theirLoss[1]) bad.push(`${where}: their loss ${f.theirLoss} not in ${p.theirLoss.join(' to ')}`);
      /* where the card says the end hangs on another fight, it has made no claim about it */
      if (p.after.includes(' That hangs on the fight at ')) continue;
      const words = told(before, { ...p, after: p.after.split(' Then ')[0]! }, f, g.beats.slice(0, g.beats.indexOf(f)), g.beats.slice(g.beats.indexOf(f) + 1));
      if (words !== null) bad.push(`${where}: said "${p.after}", then "${words}"`);
    }
  }
}

describe('the forecast keeps its word', () => {
  it.each(['random', 'follow', 'army', 'deep'] as const)('over 300 games, %s', (bot) => {
    const bad: string[] = [];
    const seen = { fights: 0, sure: 0 };
    for (let seed = 1; seed <= 300; seed++) check(seed, bot, (['easy', 'fair', 'hard'] as const)[seed % 3]!, bad, seen);
    expect(seen.fights).toBeGreaterThan(50);
    expect(seen.sure).toBeGreaterThan(10);
    expect(bad.slice(0, 12)).toEqual([]);
  }, 600_000);
});
