/** Watches a playthrough for a chapter step that stops getting anywhere. */
import { sim } from '../../src/rts/sim';
import { CHAPTERS } from '../../src/rts/sim/chapters';
import type { G } from '../../src/rts/sim/state';
import { goalBot } from './rts-bot';

/** seconds a step may go without progress */
export const PATIENCE = 360;

/** the better of everything that can be counted as getting somewhere in one open chapter */
function measure(g: G, id: string, step: number): number[] {
  const scene = g.x.war.scene[id];
  const marks = (scene && CHAPTERS.find((c) => c.id === id)!.steps[step]?.marks?.(g, scene)) || [];
  const view = { marks };
  const foes = view.marks.filter((m) => m.kind === 'danger');
  const men = foes.reduce((a, m) => a + (g.companies.find((c) => m.id === `foe${c.id}`)?.men ?? 0), 0);
  const counts = Object.entries(scene?.v ?? {}).filter(([k]) => /^(n|loads|got|leg|m\d+|c\d+|f\d+|held)$/.test(k)).reduce((a, [, v]) => a + (v > 100 ? 0 : Math.floor(v)), 0);
  const carts = g.carts.filter((c) => c.side === 'town' && c.route === null).reduce((a, c) => a + Math.floor(c.x / 3) * 1000 + Math.floor(c.y / 3), 0);
  // a gate or wall being broken in is progress too
  const broken = g.places.reduce((a, p) => a + Math.floor((p.maxHp - p.hp) / 50), 0);
  return [step, view.marks.filter((m) => m.done).length + 100 * broken, counts + 1000 * (g.x.war.flags.defeats ?? 0), -Math.ceil(men), carts];
}

/** a player who loses every battle: whenever a chapter's foes are on the map, every company of foot is cut down */
export function loseIt(g: G): void {
  const ids = new Set(Object.values(g.x.war.scene).flatMap((s) => Object.values(s.v)));
  if (!g.companies.some((c) => c.side === 'foe' && c.band && !c.peace && ids.has(c.id))) return;
  for (const c of g.companies) if (c.side === 'town' && c.reform <= 0) c.men = 0;
}

export function watch(seed: number, act?: (g: G) => void, limit = 5 * 3600, patience = PATIENCE): { g: G; stalls: string[] } {
  const g = sim.create(seed) as G;
  const seen = new Map<string, { step: number; best: number[]; carts: number; at: number; told: boolean }>();
  const stalls: string[] = [];
  // the fewest men each foe on the map has been seen with
  const least = new Map<string, number>();
  while (g.phase === 'play' && g.time < limit) {
    sim.step(g, 2);
    goalBot(g);
    act?.(g);
    for (const [id, open] of Object.entries(g.chapters.open)) {
      const step = open.step ?? 0;
      const now = measure(g, id, step);
      const was = seen.get(id);
      if (!was || was.step !== step) { seen.set(id, { step, best: now.slice(1, 4), carts: now[4], at: g.time, told: false }); continue; }
      let better = now[4] !== was.carts;
      // a party being worn down is being got the better of, even if it arrived after the step began (foes never refill)
      const scene = g.x.war.scene[id];
      for (const m of (scene && CHAPTERS.find((c) => c.id === id)!.steps[step]?.marks?.(g, scene)) || []) {
        const foe = m.kind === 'danger' ? g.companies.find((c) => m.id === `foe${c.id}`) : undefined;
        if (!foe) continue;
        const men = Math.ceil(foe.men);
        if (men < (least.get(m.id) ?? foe.maxMen)) { least.set(m.id, men); better = true; }
      }
      was.carts = now[4];
      now.slice(1, 4).forEach((v, i) => { if (v > was.best[i]) { was.best[i] = v; better = true; } });
      if (better) was.at = g.time;
      else if (!was.told && g.time - was.at > patience) {
        was.told = true;
        const view = sim.chapters(g).find((c) => c.id === id)!;
        stalls.push(`seed ${seed} min ${(g.time / 60).toFixed(0)} ${id} step ${step} "${view.aim}" goal "${sim.goal(g)?.text}" now ${JSON.stringify(now)} | ${g.companies.filter((c) => c.side === 'town').map((c) => `${c.name.slice(0, 8)} ${c.x.toFixed(0)},${c.y.toFixed(0)}>${c.post.x.toFixed(0)},${c.post.y.toFixed(0)} ${c.doing} ${c.men.toFixed(0)}`).join('; ')} | foes ${g.companies.filter((c) => c.side === 'foe').map((c) => `${c.name.slice(0, 8)} ${c.x.toFixed(0)},${c.y.toFixed(0)} ${c.men.toFixed(0)}`).join('; ')} | v ${JSON.stringify(g.x.war.scene[id]?.v)}`);
      }
    }
  }
  if (g.phase !== 'won') stalls.push(`seed ${seed}: ${g.phase} at ${(g.time / 60).toFixed(0)} min, open ${Object.keys(g.chapters.open)}`);
  return { g, stalls };
}
