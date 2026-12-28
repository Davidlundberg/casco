import { describe, expect, it } from 'vitest';
import { FIGHT_HISTORY, cardsOf, endingOf, nationCard } from '../../src/cause/sim/cards';
import { words } from '../../src/cause/sim/card-words';
import { PLACE_IDS } from '../../src/cause/sim/data';
import { sim } from '../../src/cause/sim';
import { hid } from '../../src/cause/sim/lib';
import type { CardSpec } from '../../src/cause/sim/inner';
import type { Game, PlaceId } from '../../src/cause/types';

interface State { war?: boolean; shut?: boolean; regulars?: boolean; flags?: string[]; powder?: boolean; fort?: boolean; coin?: number; patience?: number; held?: number; companies?: number; support?: number; shutSince?: number; meeting?: PlaceId; turn?: number }

/** a real game, put into the state asked for */
function game(s: State = {}): Game {
  const g = sim.create(1, 'fair'), ours = g.forces.find((f) => f.side === 'us')!;
  PLACE_IDS.forEach((id, i) => Object.assign(g.places[id], {
    support: s.support ?? 1, held: id === 'ticonderoga' ? !!s.fort || (s.held ?? 0) > 12 : i < (s.held ?? 3),
    store: id === 'portsmouth' ? (s.powder === false ? 'us' : 'crown') : null,
    built: id === s.meeting ? [{ kind: 'meeting', level: 1, fresh: false }] : [],
  }));
  g.forces = [...Array(s.companies ?? 2).keys()].map((i) => ({ ...ours, id: `c${i}`, men: 500 }));
  if (s.regulars) g.forces.push({ ...ours, id: 'gx', side: 'crown', role: 'garrison', name: 'The Boston garrison', at: 'boston', men: 1500 });
  Object.assign(g, { turn: s.turn ?? 9, war: !!s.war, shut: !!s.shut, patience: s.patience ?? 4, coin: s.coin ?? 100 });
  Object.assign(hid(g), { flags: s.flags ?? [], shutSince: s.shutSince ?? null });
  return g;
}

const bools = [false, true];
const STATES: State[] = bools.flatMap((war) => bools.flatMap((shut) => bools.flatMap((reg) => bools.flatMap((fort) => bools.flatMap((powder) =>
  [[], ['tea'], ['printed'], ['tea', 'printed']].map((flags) => ({ war, shut, regulars: reg, fort, powder, flags })))))));
/** the port is never shut before spring 1774, and war comes later still */
const can = (t: number, s: State): boolean => t > 3 || (!s.war && (t === 3 || (!s.shut && !s.regulars)));
const deal = (turn: number, g: Game): CardSpec | undefined => cardsOf(turn).find((c) => c.when?.(g) ?? true);
const count = (t: string): number => t.split(/\s+/).filter(Boolean).length;
const DASH = /[—–]|\s-|-\s/;

/** every card that can ever be dealt, with a state it is dealt in */
const dealt = new Map<CardSpec, State>();
for (const s of STATES) {
  for (let t = 0; t <= 12; t++) { const c = can(t, s) ? deal(t, game(s)) : undefined; if (c) dealt.set(c, { ...s, turn: t }); }
  for (const n of ['stockbridge', 'oneida'] as const) dealt.set(nationCard(game(s), n), s);
}

describe('the cards', () => {
  it('deals one in every season in every state', () => {
    for (const s of STATES) for (let t = 0; t <= 12; t++) if (can(t, s)) expect(deal(t, game(s)), `turn ${t} ${JSON.stringify(s)}`).toBeDefined();
    expect(cardsOf(13)).toEqual([]);
  });

  it('keeps lengths, offers two or three answers and always one that can be chosen', () => {
    const poor = { coin: 0, support: -1 };
    for (const [c, s] of dealt) {
      // one of ours speaks from where he really is; anyone else says where
      if (!c.by || c.by === 'gage' || c.by === 'hutchinson') expect(c.from, c.id).toBeTruthy();
      else expect(c.from, c.id).toBeUndefined();
      expect(count(c.text), c.id).toBeLessThanOrEqual(45);
      expect(c.answers.length, c.id).toBeGreaterThanOrEqual(2);
      expect(c.answers.length, c.id).toBeLessThanOrEqual(3);
      expect(new Set(c.answers.map((a) => a.id)).size, c.id).toBe(c.answers.length);
      for (const a of c.answers) {
        expect(count(a.title), a.title).toBeLessThanOrEqual(5);
        expect(a.did.split(/[.!?](\s|$)/).filter((x) => x.trim()).length, a.did).toBeLessThanOrEqual(2);
      }
      expect(c.answers.some((a) => a.needs?.ok(game({ ...s, ...poor })) ?? true), c.id).toBe(true);
    }
  });

  it('asks coin for what costs coin, and says so', () => {
    for (const [c, s] of dealt) for (const a of c.answers) {
      if (!a.fx.some((e) => e.k === 'coin' && e.n < 0)) continue;
      const g = game({ ...s, coin: 0 });
      expect(a.needs?.ok(g), `${c.id} ${a.id}`).toBe(false);
      expect(a.needs?.say(g)).toMatch(/^Needs \d+ coin\. You have 0\.$/);
    }
  });

  it('puts words to every effect, with something shown on every answer', () => {
    for (const [c, s] of dealt) for (const a of c.answers) {
      const g = game(s);
      const said = a.fx.map((e) => { const w = words(g, e); if (e.k !== 'flag') expect(w?.text, `${c.id} ${a.id} ${e.k}`).toBeTruthy(); return w; });
      expect(said.some(Boolean), `${c.id} ${a.id}`).toBe(true);
    }
  });

  it('charges no patience and no calm once it is war', () => {
    for (const [c, s] of dealt) {
      if (!s.war || c.id === 'stockbridge' || c.id === 'oneida') continue;
      for (const a of c.answers) expect(a.fx.filter((e) => e.k === 'patience' || e.k === 'calm'), `${c.id} ${a.id}`).toEqual([]);
    }
  });

  it('follows what the player did', () => {
    expect(deal(3, game())?.id).toBe('franklin-asks');
    expect(deal(3, game({ flags: ['printed'] }))?.id).toBe('disgrace');
    expect(deal(4, game({ shut: true }))?.id).toBe('port');
    expect(deal(4, game())?.id).toBe('agents');
    expect(deal(4, game({ flags: ['tea'] }))?.id).toBe('government');
    expect(deal(6, game())?.id).toBe('powder');
    expect(deal(6, game({ powder: false }))?.id).toBe('snow');
    expect(deal(6, game({ powder: false, regulars: true }))?.id).toBe('bridge');
    expect(deal(7, game())?.id).toBe('banks');
    expect(deal(7, game({ regulars: true }))?.id).toBe('march');
    expect(deal(10, game({ fort: true }))?.id).toBe('guns');
    expect(deal(10, game())?.id).toBe('pamphlet');
    expect(deal(11, game({ war: true, regulars: true }))?.id).toBe('heights');
    expect(deal(11, game({ war: true }))?.id).toBe('privateers');
    expect(deal(11, game())?.id).toBe('last-offer');
    expect(deal(12, game())?.id).toBe('independence');
  });

  it('asks to choose towns in few answers, and moves things of many kinds', () => {
    const answers = [...dealt.keys()].flatMap((c) => c.answers), choose = answers.filter((a) => a.fx.some((e) => e.k === 'choose'));
    expect(choose.length / answers.length).toBeLessThan(1 / 4);
    expect(new Set(answers.flatMap((a) => a.fx.map((e) => e.k))).size).toBeGreaterThan(16);
  });

  it('writes no dash as punctuation', () => {
    const all: string[] = [...Object.values(FIGHT_HISTORY)];
    for (const [c, s] of dealt) {
      all.push(c.title, c.from ?? '', c.text, c.happened);
      for (const a of c.answers) all.push(a.title, a.did, ...a.fx.map((e) => words(game(s), e)?.text ?? ''));
    }
    for (const s of STATES) { const e = endingOf(game(s)); all.push(e.result, e.title, e.text, e.history); }
    for (const t of all) expect(t).not.toMatch(DASH);
  });
});

describe('the words', () => {
  const say = (e: Parameters<typeof words>[1], s: State = {}): string | undefined => words(game(s), e)?.text;

  it('tells steps to towns and groups', () => {
    expect(say({ k: 'step', towns: 'ports', n: 1 })).toBe('Every port town comes a step to you. That wins you 8 towns.');
    expect(say({ k: 'step', towns: ['salem'], n: -1 })).toBe('Salem falls a step.');
    expect(say({ k: 'step', towns: ['boston', 'salem'], n: -1 })).toBe('Boston and Salem each fall a step.');
    expect(say({ k: 'step', towns: ['salem'], n: 2 })).toBe('Salem comes two steps to you. That wins you Salem.');
    expect(say({ k: 'step', towns: ['salem'], n: 1 }, { support: 3 })).toBe('Salem is already fully yours.');
  });

  it('takes the price of your own answer from a town with a meeting house too', () => {
    expect(say({ k: 'step', towns: ['salem'], n: -1 }, { meeting: 'salem' })).toBe('Salem falls a step.');
  });

  it('tells what follows when London crosses two or none', () => {
    expect(say({ k: 'patience', n: -1 })).toBe('London’s patience falls a step.');
    expect(say({ k: 'patience', n: -2 })).toBe('London’s patience falls two steps. From Spring 1776 it will shut the port of Boston, unless you win a step back.');
    expect(say({ k: 'patience', n: -2 }, { patience: 2, shut: true, shutSince: 0 })).toBe('London’s patience falls two steps. None is left: it is war.');
    expect(say({ k: 'patience', n: -2 }, { patience: 2, shut: true, shutSince: 8 })).toBe('London’s patience falls a step.');
    expect(say({ k: 'patience', n: -1 }, { patience: 1, shut: true, shutSince: 8 })).toBe('No cost now: London cannot lose more patience yet.');
    expect(say({ k: 'patience', n: 1 }, { patience: 2, shut: true })).toBe('London’s patience rises a step. Boston’s port opens, and the regulars leave the town.');
  });

  it('knows when there is no room for a fifth company', () => {
    expect(say({ k: 'company', at: 'gloucester', men: 300 })).toBe('A new company of 300 men forms at Gloucester.');
    expect(say({ k: 'company', at: 'gloucester', men: 300 }, { companies: 4 })).toMatch(/^300 men join /);
    expect(say({ k: 'flag', id: 'x' })).toBeUndefined();
  });
});

describe('the ending', () => {
  it('names what you became by the towns you hold', () => {
    const at = (held: number): string => endingOf(game({ held })).title;
    expect([at(11), at(10), at(9), at(8), at(6), at(5)]).toEqual(['Founding father', 'Leader of the cause', 'Leader of the cause', 'Committee man', 'Committee man', 'Forgotten name']);
    expect(endingOf(game({ held: 9 })).won).toBe(true);
    expect(endingOf(game({ held: 8 })).won).toBe(false);
  });

  it('reflects war, Boston, your stand and your promises', () => {
    const g = game({ war: true, regulars: true, flags: ['declared'] });
    g.nations.stockbridge.promise = 'given';
    g.nations.oneida.promise = 'broken';
    const e = endingOf(g);
    expect(e.text).toContain('at war');
    expect(e.text).toContain('Regulars still hold Boston.');
    expect(e.text).toContain('You stood for independence, but too few towns stood with you. You were 6 towns short.');
    expect(e.promises).toHaveLength(2);
    expect(endingOf(game()).promises).toEqual([]);
  });

  it('counts the last answer: three answers, three endings', () => {
    const said = ['declared', 'asked', 'held-back'].map((f) => endingOf(game({ held: 12, flags: [f] })));
    expect(new Set(said.map((e) => e.text)).size).toBe(3);
    // nobody is called a founder who would not say the word
    expect(said.map((e) => e.title)).toEqual(['Founding father', 'Founding father', 'Leader of the cause']);
    const card = deal(12, game({ turn: 12, support: 1 }))!;
    const kinds = card.answers.map((a) => a.fx.map((e) => e.k).filter((k) => k !== 'coin' && k !== 'flag').join());
    expect(new Set(kinds).size).toBe(3);
  });

  it('says all thirteen when it is all thirteen, and why a game was lost', () => {
    expect(endingOf(game({ held: 13 })).text).toMatch(/Every town answers to you, all thirteen/);
    expect(endingOf(game({ held: 12 })).text).not.toMatch(/[Ee]very town answers to you, all/);
    const short = game({ held: 7 });
    for (const p of PLACE_IDS) short.places[p].support = short.places[p].held ? 2 : -1;
    short.places.plymouth.support = 1;
    expect(endingOf(short).text).toMatch(/You were 2 towns short\. Plymouth was one step from yours\./);
  });

  it('has a history line for every place', () => {
    expect(Object.keys(FIGHT_HISTORY).sort()).toEqual([...PLACE_IDS].sort());
  });
});
