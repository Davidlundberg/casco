import type { Lane, Placement } from '../types';
import { btn, h, setAttr, setText } from './dom';
import { createStandards } from './standards';
import type { Ctx, Screen } from './ctx';

export const LANES: { id: Lane; name: string }[] = [{ id: 'wall', name: 'Stone wall' }, { id: 'road', name: 'Road' }, { id: 'woods', name: 'Woods' }];
export const shortName = (n: string) => n.replace(/^Captain /, '');
export const laneName = (l: Lane) => LANES.find((x) => x.id === l)!.name;

export function placementScreen(ctx: Ctx, forced: boolean, on: { start(): void; back(): void }): Screen & { pickLane(l: Lane): void; pickCompany(id: string): void; placement: Placement } {
  const companies = ctx.s.companies;
  const spread: Lane[] = ['road', 'wall', 'woods'];
  const placement: Placement = Object.fromEntries(companies.map((c, i) => [c.id, spread[i % 3]!]));
  let selected = companies[0]!.id;

  const lanes = LANES.map((l) => btn(l.name, () => api.pickLane(l.id), { class: 'key wood', 'data-lane': l.id }));
  const hint = h('p', { role: 'status' });
  const command = h('div', { class: 'command' },
    h('div', { class: 'lanes', role: 'group', 'aria-label': 'Lane for the chosen company' }, ...lanes),
    h('div', { class: 'row' }, forced ? null : btn('Back', on.back, { class: 'key iron' }), btn('Sound the alarm', on.start, { class: 'key brass' })));
  const el = h('div', { class: 'screen placement' }, h('header', { class: 'placing linen' }, h('h2', {}, 'Place your companies'), hint), command);

  function preview() {
    const phase = ctx.s.phase;
    ctx.b = ctx.sim.newBattle(ctx.s, placement);
    ctx.s.phase = phase; // only a preview: the raid has not been met yet
    ctx.b.events.length = 0;
  }
  preview();
  const flags = createStandards(ctx, (id) => api.pickCompany(id));
  el.append(...flags.els);

  function paint() {
    lanes.forEach((b, i) => setAttr(b, 'aria-pressed', String(placement[selected] === LANES[i]!.id)));
    const c = companies.find((x) => x.id === selected)!;
    setText(hint, `${shortName(c.name)}: choose a lane`);
  }
  const api = {
    el, placement,
    update() { ctx.world.select(selected); flags.update(ctx.b!, selected); },
    pickCompany(id: string) { if (companies.some((c) => c.id === id)) { selected = id; paint(); } },
    pickLane(l: Lane) { placement[selected] = l; preview(); paint(); },
  };
  paint();
  return api;
}
