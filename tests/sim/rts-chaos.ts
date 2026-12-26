/** An impatient, distracted player: wrong taps, spending, neglect, losses and reloads, between spells of doing as told. */
import { sim } from '../../src/rts/sim';
import { raze } from '../../src/rts/sim/foes';
import type { G } from '../../src/rts/sim/state';
import { openDefs } from '../../src/rts/sim/campaign';
import type { BuildingType, Difficulty, P, PlaceId } from '../../src/rts/types';
import { answer, follow, goalBot } from './rts-bot';
import { loseIt } from './rts-stall';

export const FIRST_SEVEN = ['stamp', 'liberty', 'pittpacket', 'kingstreet', 'tea', 'salem', 'lexington'];

export const WAR = ['ticonderoga', 'siege', 'charlestown', 'guntrain', 'dorchester', 'northern', 'saratoga'];

/** one unhurried game, saved at the moment each war chapter opens */
export function openings(seed: number, level: Difficulty): Record<string, string> {
  let g = sim.create(seed, 3, level) as G;
  const saves: Record<string, string> = {};
  while (g.phase !== 'won' && g.time < 6 * 3600 && Object.keys(saves).length < WAR.length) {
    if (g.phase === 'lost') { const back = sim.retry(g) as G | null; if (!back) break; g = back; }
    sim.step(g, 4);
    goalBot(g);
    for (const id of Object.keys(g.chapters.open)) if (WAR.includes(id)) saves[id] ??= sim.save(g);
  }
  return saves;
}

export interface Report {
  seed: number; ok: boolean; minutes: number; recovery: number;
  /** where it stuck, if it did */
  stuck: string;
  /** goals whose tap did nothing, with how often */
  dead: Record<string, number>;
  lost: number;
  /** how often the town fell while he did as told */
  burned: number;
  /** chapter battles lost by the end, the opening save's included */
  defeats: number;
}

/** do what the goal says and say whether anything came of it */
function tap(g: G): string | null {
  const goal = sim.goal(g);
  if (!goal) return null;
  const before = sim.save(g);
  follow(g);
  const moved = sim.save(g) !== before;
  const acts = goal.lead && (goal.lead.open !== 'look') || goal.order || goal.act || goal.dig !== undefined || goal.skill;
  return !moved && acts ? `${goal.id}: ${goal.text}` : null;
}

/** `from` starts at a chapter's opening save, and then a lost town means going back to it */
export function chaos(seed: number, spell = 100 * 60, from?: string, targets: string[] = FIRST_SEVEN, faithful = 0.55): Report {
  const start = (): G => { const q = sim.load(from!) as G; q.rng = (q.rng + seed * 7919) % 2147483647 || 1; return q; };
  let g = from ? start() : (sim.create(seed) as G);
  let r = seed * 48271 + 7;
  const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647;
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)];
  const dead: Record<string, number> = {};
  let lost = 0, burned = 0;
  const done = () => targets.every((id) => g.chapters.done[id] !== undefined);
  const revive = () => {
    if (g.phase !== 'lost') return;
    lost++;
    const back = from && rnd() < 0.5 ? null : (sim.retry(g) as G | null);
    g = back ?? (from ? start() : (sim.create(seed + 1000) as G));
  };
  const step = (s: number) => {
    sim.step(g, s);
    if (g.event && rnd() < 0.5) sim.choose(g, g.event, int(0, 1));
    revive();
  };
  /** the spots the open steps care about */
  const spots = (): P[] => g.marks.map((m) => m.at);
  const anywhere = (): P => (rnd() < 0.5 && spots().length ? pick(spots()) : rnd() < 0.7 ? { x: int(95, 128), y: int(75, 115) } : { x: int(2, 157), y: int(2, 157) });
  const town = () => g.companies.filter((c) => c.side === 'town');

  const abuse: [number, () => void][] = [
    // send a company away in the middle of things
    [5, () => { const c = pick(town()); if (c) sim.order(g, { kind: 'company', id: c.id }, { kind: 'ground', ...anywhere() }); }],
    [5, () => { const v = pick(g.villagers); if (v) sim.order(g, { kind: 'villager', id: v.id }, { kind: 'ground', ...anywhere() }); }],
    [2, () => { const v = pick(g.villagers), b = pick(g.buildings); if (v) sim.order(g, { kind: 'villager', id: v.id }, { kind: 'building', id: b.id }); }],
    [3, () => { const s = pick(g.ships); if (s) sim.order(g, { kind: 'ship', id: s.id }, { kind: 'ground', ...anywhere() }); }],
    // houses, as many as the stores will bear
    [3, () => { for (let i = 0; i < 4; i++) sim.build(g, 'house'); }],
    [3, () => { sim.build(g, pick(sim.ORDER) as BuildingType); }],
    // on the very spot a step wants
    [5, () => { const p = spots().length ? pick(spots()) : null; if (p) sim.build(g, pick(['house', 'field', 'well', 'mill', 'tower'] as BuildingType[]), Math.floor(p.x) - int(0, 1), Math.floor(p.y) - int(0, 1)); }],
    [3, () => { const b = pick(g.buildings.filter((q) => q.built < 1)); if (b) sim.cancel(g, b.id); }],
    [1, () => { sim.cancel(g, 'ring'); }],
    [1, () => { sim.bell(g); }],
    [2, () => { sim.shift(g, pick(['food', 'timber', 'coin'] as const), pick([1, -1] as const)); }],
    [3, () => { const p = pick(g.places); const a = pick(sim.placeActs(g, p.id)); if (a) sim.placeDo(g, p.id as PlaceId, a.id); }],
    [2, () => { const t = pick(sim.TECH); sim.study(g, t.id); }],
    [2, () => { const b = pick(g.buildings.filter((q) => q.type === 'centre' || q.type === 'garrison')); if (b) sim.train(g, b.id, b.type === 'centre' ? 'villager' : 'company'); }],
    [2, () => { const b = pick(g.buildings); sim.upgrade?.(g, b.id); }],
    // losses: people, a company, the stores, a roof
    [2, () => { for (let i = int(1, 4); i > 0 && g.villagers.length; i--) g.villagers.splice(int(0, g.villagers.length - 1), 1); }],
    [0.15, () => { g.villagers.length = 0; }],
    [1, () => { const c = pick(town()); if (c) c.men = 0; }],
    [1, () => { g.stores[pick(['food', 'timber', 'coin', 'powder'] as const)] = 0; }],
    [0.4, () => { g.stores.food = g.stores.timber = g.stores.coin = 0; }],
    [1, () => { const b = pick(g.buildings.filter((q) => q.type !== 'centre' && q.built >= 1 && !q.ruin)); if (b) raze(g, b); }],
    [1, () => { const s = sim.save(g); g = sim.load(s) as G; }],
    // the town itself burns
    [from ? 0.25 : 0, () => { const b = g.buildings.find((q) => q.type === 'centre'); if (b) raze(g, b); }],
  ];
  const total = abuse.reduce((a, [w]) => a + w, 0);
  const abuseOne = () => { let x = rnd() * total; for (const [w, f] of abuse) if ((x -= w) <= 0) return f(); };

  const end = from ? g.time + spell : spell;
  // half of them throw every battle for the whole spell, and each of those loses the town once and starts the chapter over
  const loser = !!from && rnd() < 0.5;
  let burnAt = loser ? g.time + int(60, 600) : Infinity;
  const burn = () => { const b = g.buildings.find((q) => q.type === 'centre'); if (b) raze(g, b); lost++; g = start(); burnAt = Infinity; };
  while (g.phase === 'play' && g.time < end && !done()) {
    const mood = rnd();
    // now and then he throws every battle for a while
    const throwing = loser || (!!from && rnd() < 0.2);
    const until = g.time + (mood < faithful ? int(90, 300) : mood < 0.85 ? int(30, 100) : int(120, 600));
    while (g.time < until && g.phase === 'play' && !done()) {
      if (mood < faithful) { step(int(4, 15)); if (g.event) answer(g); else if (rnd() < 0.8) follow(g); else if (rnd() < 0.5) sim.shift(g, pick(['food', 'timber', 'coin'] as const), 1); }
      else if (mood < 0.85) { step(int(2, 6)); abuseOne(); revive(); }
      else step(20);
      if (throwing) loseIt(g);
      if (g.time > burnAt) burn();
    }
  }
  // now he does exactly as told, and nothing else: it must all still be possible
  const asked = g.time;
  if (g.bell) sim.bell(g);
  for (let turn = 0; g.phase === 'play' && g.time < asked + 90 * 60 && !done(); turn++) {
    sim.step(g, 6);
    // a town lost while doing as told is worth knowing about
    if ((g.phase as string) === 'lost') { burned++; if (burned > 3) break; revive(); continue; }
    if (g.event) { answer(g); continue; }
    if (turn % 3 === 2) goalBot(g);
    else { const what = tap(g); if (what) dead[what] = (dead[what] ?? 0) + 1; }
  }
  const stuck = done() ? '' : openDefs(g).filter((d) => targets.includes(d.id))
    .map((d) => `${d.id}#${g.chapters.open[d.id].step} "${d.steps[g.chapters.open[d.id].step ?? 0].text}" ${JSON.stringify(g.x.war.scene[d.id]?.v)}`).join('; ')
    + ` | goal ${JSON.stringify(sim.goal(g))} | stores ${Object.values(g.stores).map(Math.floor).join('/')} v${g.villagers.length} age${g.age} done ${Object.keys(g.chapters.done).join()} houses ${g.buildings.filter((b) => b.type === 'house').length} defeats ${g.x.war.flags.defeats ?? 0} phase ${g.phase}`
    + ` | own ${g.companies.filter((c) => c.side === 'town').map((c) => `${c.id}:${c.name.slice(0, 8)} ${c.x.toFixed(0)},${c.y.toFixed(0)}>${c.post.x.toFixed(0)},${c.post.y.toFixed(0)} ${c.doing} ${c.men.toFixed(0)}`).join('; ')}`
    + ` | foes ${g.companies.filter((c) => c.side === 'foe').map((c) => `${c.id}:${c.name.slice(0, 8)} ${c.x.toFixed(0)},${c.y.toFixed(0)} ${c.men.toFixed(0)} ${c.doing}`).join('; ')}`
    + ` | flags ${JSON.stringify(Object.fromEntries(Object.entries(g.x.war.flags).filter(([k]) => /^(co_|again|lost_|defeats|closed|quartered)/.test(k))))}`;
  return { seed, ok: done(), minutes: g.time / 60, recovery: (g.time - asked) / 60, stuck, dead, lost, burned, defeats: g.x.war.flags.defeats ?? 0 };
}
