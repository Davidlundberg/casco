/** For a step that only waits: what is happening, and roughly how long. */
import type { Game, Goal, SimApi } from '../types';

/** speeds by eye, tiles a second; only for "about so long" */
const PACE = { company: 1.3, villager: 1.8, ship: 2 };

const about = (s: number) => (s < 8 ? 'a few seconds' : s < 90 ? `about ${Math.round(s / 5) * 5} seconds` : `about ${Math.round(s / 60)} minutes`);

/** the sim's own note of when a beaten chapter is fought again */
function formUp(g: Game): number {
  const flags = (g as unknown as { x?: { war?: { flags?: Record<string, number> } } }).x?.war?.flags ?? {};
  const at = Object.entries(flags).filter(([k]) => k.startsWith('again_')).map(([, v]) => v - g.time).filter((v) => v > 0);
  return at.length ? Math.min(...at) : 0;
}

export function createWaiting() {
  let seen: { key: string; built: number; at: number } | null = null;
  /** how long a site still needs, judged by how far it has come since it was first asked about */
  function building(g: Game, sim: SimApi, what: string): string {
    const stockade = what === 'stockade';
    const site = stockade ? (g.ring && g.ring.built < 1 ? g.ring : null) : g.buildings.find((b) => b.built < 1 && !b.ruin && sim.BUILDINGS[b.type].name === what);
    if (!site) return `The ${what.toLowerCase()} is going up.`;
    if (!seen || seen.key !== what || site.built < seen.built) seen = { key: what, built: site.built, at: g.time };
    const rate = (site.built - seen.built) / Math.max(0.1, g.time - seen.at);
    // no figure: the drawing already shows how far it is
    return rate > 0.0005 ? `Going up: ${about((1 - site.built) / rate)} more.` : 'Going up. The builders do it: nothing to press.';
  }
  return function words(g: Game, sim: SimApi, goal: Goal): string {
    if (goal.text === 'Form up again') { const s = formUp(g); return `Your men are forming up again${s ? `: ${about(s)}` : ''}. Then the fight is taken up where it was lost.`; }
    if (goal.id === 'hold') return building(g, sim, goal.text.startsWith('Building: ') ? goal.text.slice(10) : 'stockade');
    const at = goal.lead?.open === 'look' ? goal.lead.at : null;
    if (at) {
      const way = (p: { x: number; y: number }) => Math.hypot(p.x - at.x, p.y - at.y);
      const c = g.companies.find((q) => q.side === 'town' && q.doing === 'march' && !!q.goal && way(q.goal) < 5);
      if (c) return `${c.name} is on the way: ${about(way(c) / PACE.company)}.`;
      const v = g.villagers.find((q) => q.job.do === 'go' && way(q.job.to) < 2);
      if (v) return `${v.woman ? 'She' : 'He'} is walking there: ${about(way(v) / PACE.villager)}.`;
      return `${goal.text}. Watch the arrow: there is nothing to press yet.`;
    }
    return `${goal.text}. It happens by itself: wait a little.`;
  };
}
