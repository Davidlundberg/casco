/** What a tap on the map means. */
import type { Game, P, Target, Villager } from '../types';
import type { Ctx } from './ctx';
import { markAt, markWords } from './marks';
import { hostile, sendable } from './words';

export function placeOf(g: Game, t: Target): P | null {
  if (t.kind === 'ground') return { x: t.x, y: t.y };
  if (t.kind === 'ring') return g.ring?.pieces[0] ?? null;
  if (t.kind === 'place') return g.places.find((x) => x.id === t.id) ?? null;
  if (t.kind === 'building') { const b = g.buildings.find((x) => x.id === t.id); return b ? { x: b.x + b.size / 2, y: b.y + b.size / 2 } : null; }
  const list: { id: number; x: number; y: number }[] = t.kind === 'villager' ? g.villagers : t.kind === 'company' ? g.companies : t.kind === 'res' ? g.res : t.kind === 'cart' ? g.carts : g.ships;
  return list.find((x) => x.id === t.id) ?? null;
}

const WHAT = { pine: 'Pine: timber', spruce: 'Spruce: timber', maple: 'Maple: timber', berries: 'Berries: food', fish: 'Fish: food', deer: 'Deer: food' } as const;

/** true if the order was taken */
function order(ctx: Ctx, who: { kind: 'villager' | 'company' | 'ship'; id: number }, to: Target, tile: P): boolean {
  const said = ctx.sim.order(ctx.g, who, to);
  if (!said) return false;
  const target = to.kind === 'company' ? ctx.g.companies.find((c) => c.id === to.id) : to.kind === 'ship' ? ctx.g.ships.find((s) => s.id === to.id) : undefined;
  const foe = !!target && ('kind' in target && 'resolve' in target ? hostile(target) : target.side === 'foe');
  ctx.mark(to.kind === 'ground' ? tile : placeOf(ctx.g, to) ?? tile, foe ? 'attack' : to.kind === 'ground' ? 'go' : 'work');
  ctx.toast(said);
  ctx.did('order');
  return true;
}

export function tapMap(ctx: Ctx, t: Target, tile: P) {
  const { g, sim, sel } = ctx;
  // the picture gives buildings the first claim; a boat under the finger is wanted more, moored by a wharf or not
  if (t.kind === 'building' || t.kind === 'res' || t.kind === 'ground') {
    const at = ctx.view.toScreen(tile);
    const near = g.ships.filter(sendable).map((s) => { const p = ctx.view.toScreen(s); return { id: s.id, d: Math.hypot(p.x - at.x, p.y - 8 - at.y) }; }).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 24 && !(sel?.kind === 'ship' && sel.id === near.id)) t = { kind: 'ship', id: near.id };
  }
  const company = t.kind === 'company' ? g.companies.find((c) => c.id === t.id) : undefined;
  const building = t.kind === 'building' ? g.buildings.find((b) => b.id === t.id) : undefined;
  const mine = company?.side === 'town';
  const boat = t.kind === 'ship' ? g.ships.find((s) => s.id === t.id) : undefined;
  const myBoat = !!boat && sendable(boat);
  // a chapter's mark: whoever is chosen goes to it; with nobody chosen it says who to choose
  const mark = !myBoat && !mine && t.kind !== 'villager' && t.kind !== 'building' ? markAt(ctx, tile) : null;
  if (mark && !mark.done) {
    const who = sel && (sel.kind === 'ship' || sel.kind === 'villager' || (sel.kind === 'company' && g.companies.find((c) => c.id === sel.id)?.side === 'town')) ? { kind: sel.kind as 'ship' | 'villager' | 'company', id: sel.id } : null;
    // a foe under the mark is attacked; open ground is marched or sailed to
    if (who && !(who.kind === 'company' && company) && order(ctx, who, { kind: 'ground', x: mark.at.x, y: mark.at.y }, mark.at)) return;
    if (!who && t.kind !== 'place') { ctx.select(null); ctx.toast(markWords(mark)); return; }
  }
  if (sel?.kind === 'ship' && g.ships.some((s) => s.id === sel.id && sendable(s))) {
    if (myBoat || mine || t.kind === 'villager') { ctx.select(t); return; }
    if (order(ctx, { kind: 'ship', id: sel.id }, t, tile)) return;
    ctx.toast('A boat cannot go there. Tap the water.', 'bad');
    return;
  }
  // a place has its own sheet; a chosen company goes or fights from there
  if (t.kind === 'place') { ctx.openPlace(t.id); return; }

  if (sel?.kind === 'villager') {
    if (t.kind === 'villager' || mine) { ctx.select(t); return; }
    if (building) {
      const work = building.ruin || building.waiting || building.built < 1 || building.fire > 0 || building.hp < building.maxHp || !!sim.BUILDINGS[building.type].jobs;
      if (work && order(ctx, { kind: 'villager', id: sel.id }, t, tile)) return;
      ctx.select(t); return;
    }
    if (order(ctx, { kind: 'villager', id: sel.id }, t, tile)) return;
    if (t.kind === 'ring') { ctx.select(t); return; }
    const fish = t.kind === 'res' && g.res.find((r) => r.id === t.id)?.kind === 'fish';
    ctx.toast(fish ? 'Fish need a wharf. Build one on the shore.' : t.kind === 'company' ? 'Villagers do not fight. Send a company.' : 'Nothing to do there.', 'bad');
    return;
  }
  if (sel?.kind === 'company' && g.companies.find((c) => c.id === sel.id)?.side === 'town') {
    if (mine || t.kind === 'villager') { ctx.select(t); return; }
    if (building && building.type !== 'garrison') { ctx.select(t); return; }
    if (order(ctx, { kind: 'company', id: sel.id }, t, tile)) return;
    if (building) { ctx.select(t); return; }
    ctx.toast(t.kind === 'res' ? 'Soldiers do not gather. Pick a villager for that.' : 'The company cannot go there.', 'bad');
    return;
  }

  if (t.kind === 'villager' || t.kind === 'company' || t.kind === 'building' || t.kind === 'ring') { ctx.select(t); return; }
  if (t.kind === 'res') {
    const r = g.res.find((x) => x.id === t.id);
    ctx.select(null);
    if (r) ctx.toast(`${WHAT[r.kind]}. Tap a villager, then here.`);
    return;
  }
  if (t.kind === 'cart' || t.kind === 'ship') {
    ctx.select(t);
    if (myBoat) ctx.toast('Your boat. Tap the water to send it.');
    return;
  }
  ctx.select(null);
}

/** send this villager to whatever wants doing: a site first, else the thinnest store */
export function findWork(ctx: Ctx, v: Villager) {
  const { g, sim } = ctx;
  const who = { kind: 'villager' as const, id: v.id };
  const near = <T extends { x: number; y: number }>(l: T[]) => [...l].sort((a, b) => Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(b.x - v.x, b.y - v.y))[0];
  const tile = { x: v.x, y: v.y };
  const site = near(g.buildings.filter((b) => !b.waiting && !b.ruin && (b.built < 1 || b.hp < b.maxHp)));
  if (site && order(ctx, who, { kind: 'building', id: site.id }, tile)) return;
  const stores = (['food', 'timber'] as const).slice().sort((a, b) => g.stores[a] - g.stores[b]);
  for (const s of stores) {
    const res = near(g.res.filter((r) => r.left > 0 && (s === 'food' ? r.kind === 'berries' || r.kind === 'deer' : r.kind === 'pine' || r.kind === 'spruce' || r.kind === 'maple')));
    if (res && order(ctx, who, { kind: 'res', id: res.id }, tile)) return;
  }
  if (!sim.shift(g, stores[0], 1)) ctx.toast('No work to be found just now.', 'bad');
}
