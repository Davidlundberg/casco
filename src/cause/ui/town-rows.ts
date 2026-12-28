/** The rows under the town: what to build, and what people, the secret men and the army can do here. */
import { btn, h } from '../../ui/dom';
import { put, sheet, sprite } from '../../war/ui/paint';
import type { BuildOption, Built, Game, Option, PersonId, Place } from '../types';
import type { TownOn, TownProps } from './parts';
import { artOf, LOOKS } from './town-picture';
import { surname } from './words';

export interface RowCtx {
  on: TownOn;
  /** who has been chosen for a secret job that several could do, by act and place */
  who: Map<string, string>;
  /** the rows under "Not now" are open */
  unfolded: boolean;
  unfold(): void;
  again(): void;
}

const GROUPS: Record<BuildOption['group'], string> = { trade: 'Trade', cause: 'The cause', war: 'War' };
const NOBODY = {
  people: 'Nobody can do anything here this season.',
  secret: 'There is no secret work here this season.',
  army: 'You have no company here and cannot raise one now.',
};

/** a picture for a row; `data-blank` while its painted sheet is still on the way */
function thumb(names: string[]): HTMLElement {
  const { c, g } = sheet(74, 60);
  c.className = 't-pic';
  const all = names.map((n) => sprite(n));
  if (all.every((s) => s)) {
    const soldiers = names.length > 1;
    all.forEach((s, i) => {
      const k = Math.min((soldiers ? 30 : 70) / (s!.w / s!.d), 54 / (s!.h / s!.d));
      const x = soldiers ? 17 + i * 20 : 37, base = soldiers ? 56 - (i % 2) * 4 : 30 + (s!.h / s!.d) * k / 2;
      put(g, s!, x + (s!.ax - s!.w / 2) / s!.d * k, base - (s!.h - s!.ay) / s!.d * k, k);
    });
  } else c.dataset.blank = '';
  return c;
}

interface Row { pic: HTMLElement; kicker?: string; title: string; does: string; warning?: string | null; caught?: string; side?: HTMLElement | null; blocked?: string | null; given?: boolean; note?: string; onTap(): void; attrs: Record<string, string> }
function row(o: Row): HTMLElement {
  const words = h('div', { class: 't-words' },
    o.kicker ? h('span', { class: 't-who' }, o.kicker) : null,
    h('b', {}, o.title), h('p', {}, o.does),
    o.warning ? h('p', { class: 't-warn' }, o.warning) : null,
    o.caught ? h('p', { class: 't-caught' }, o.caught) : null,
    o.note ? h('p', { class: 't-note' }, o.note) : null,
    o.blocked ? h('p', { class: 't-block' }, o.blocked) : null);
  return btn([o.pic, words, o.side], o.onTap, {
    class: `t-row${o.blocked ? ' t-no' : ''}${o.given ? ' t-given' : ''}`, disabled: !!o.blocked, 'aria-pressed': o.given ? 'true' : null, ...o.attrs,
  });
}

const given = (game: Game, o: Option) => game.orders.some((q) => q.key === o.key);
const portraitSrc = (id: string) => `${import.meta.env.BASE_URL}war/${id}.webp`;

/** `told`: the first risky row of a list says what being caught costs */
function orderRow(game: Game, o: Option, on: TownOn, told = false): HTMLElement {
  const person = game.people[o.piece as PersonId], force = game.forces.find((f) => f.id === o.piece);
  const set = given(game, o);
  const other = set ? undefined : game.orders.find((q) => q.piece === o.piece);
  const pic = person
    ? h('img', { class: 't-pic t-face', src: portraitSrc(person.id), alt: '' })
    : thumb(['militia_1_0', 'militia_0_0', 'militia_1_0']);
  const risk = o.risk ?? (o.fight ? 'a fight' : null);
  const price = o.price && !set ? [h('span', { class: 't-price' }, h('i', { class: 't-coin' }), String(o.price))] : [];
  const side = set
    ? h('span', { class: 't-side t-done' }, h('i', { class: 't-tick brass' }), h('small', {}, 'tap to undo'))
    : risk || price.length ? h('span', { class: `t-side${!risk || risk === 'safe' ? '' : ' t-risk'}` },
      ...(!risk ? [] : /caught/.test(risk) ? [risk.replace(/\s*caught.*/, ''), h('br'), 'caught'] : [risk]), ...price) : null;
  return row({
    pic, kicker: person?.name ?? (force ? `${force.name}, ${force.men.toLocaleString('en-US')} men` : undefined), title: o.title, does: o.does, side, given: set,
    warning: o.warning,
    caught: told ? 'Held three seasons if caught.' : undefined,
    blocked: set ? null : o.blocked,
    note: other ? `Instead of: ${other.title}` : undefined,
    onTap: () => (set ? on.undo(o.piece) : on.order(o.key)),
    attrs: { 'data-key': o.key },
  });
}

/** "safe" is 0, "25% caught" (or "1 in 4 caught") a quarter */
const odds = (o: Option) => {
  const m = /(\d+)(?:%| in (\d+))/.exec(o.risk ?? '');
  return m ? Number(m[1]) / (m[2] ? Number(m[2]) : 100) : 0;
};

/** one job that several can do is one row: the best man for it, and small faces to send another */
function jobRow(game: Game, all: Option[], ctx: RowCtx, told: boolean): HTMLElement {
  const job = `${all[0]!.act}:${all[0]!.place}`;
  const open = all.filter((o) => given(game, o) || !o.blocked);
  const busy = (o: Option) => (game.orders.some((q) => q.piece === o.piece) ? 1 : 0);
  const best = [...open].sort((a, b) => odds(a) - odds(b) || busy(a) - busy(b))[0];
  const set = open.find((o) => given(game, o));
  const chosen = set ?? open.find((o) => o.piece === ctx.who.get(job)) ?? best ?? all[0]!;
  const main = orderRow(game, chosen, ctx.on, told);
  if (open.length < 2) return main;
  const faces = open.map((o) => {
    const name = game.people[o.piece as PersonId].name, lit = o === chosen;
    return btn([h('img', { src: portraitSrc(o.piece), alt: '' }), h('span', {}, surname(name))], () => {
      if (lit) return;
      ctx.who.set(job, o.piece);
      // an order already given goes with the change
      if (set) { ctx.on.undo(set.piece); ctx.on.order(o.key); } else ctx.again();
    }, { class: `t-who-goes${lit ? ' on' : ''}`, 'data-face': o.piece, 'aria-pressed': String(lit), 'aria-label': `Send ${name}: ${o.risk ?? ''}` });
  });
  return h('div', { class: 't-job' }, main, h('div', { class: 't-faces' }, ...faces));
}

/** possible rows first; the rest folded away under "Not now" */
function orderRows(game: Game, tab: 'people' | 'secret' | 'army', options: Option[], ctx: RowCtx): HTMLElement[] {
  if (!options.length) return [h('p', { class: 't-empty' }, NOBODY[tab])];
  if (tab === 'army') return options.map((o) => orderRow(game, o, ctx.on));
  const jobs = tab === 'secret'
    ? [...new Set(options.map((o) => `${o.act}:${o.place}`))].map((k) => options.filter((o) => `${o.act}:${o.place}` === k))
    : options.map((o) => [o]);
  const can = (j: Option[]) => j.some((o) => given(game, o) || !o.blocked);
  let told = false;
  const draw = (j: Option[]) => {
    const first = !told && j.some((o) => /caught/.test(o.risk ?? ''));
    told ||= first;
    return tab === 'secret' ? jobRow(game, j, ctx, first) : orderRow(game, j[0]!, ctx.on, first);
  };
  const out = jobs.filter(can).map(draw);
  const rest = jobs.filter((j) => !can(j));
  if (!out.length) out.push(h('p', { class: 't-empty' }, NOBODY[tab]));
  if (!rest.length) return out;
  out.push(btn([h('span', {}, `${rest.length} not possible now`), h('b', { 'aria-hidden': 'true' }, ctx.unfolded ? '▴' : '▾')], ctx.unfold,
    { class: 't-fold iron', 'data-fold': true, 'aria-expanded': String(ctx.unfolded) }));
  if (ctx.unfolded) out.push(...rest.map(draw));
  return out;
}

const price = (n: number) => h('span', { class: 't-side t-price' }, h('i', { class: 't-coin' }), String(n));
const buildThumb = (kind: Built['kind'], level: number) => thumb([artOf(kind, level)]);

function buildRows(game: Game, p: Place, options: BuildOption[], on: TownOn): HTMLElement[] {
  const fresh = p.built.filter((b: Built) => b.fresh).map((b) => row({
    pic: buildThumb(b.kind, b.level), kicker: 'Put up this season', title: `${LOOKS[b.kind].name}, level ${b.level}`,
    does: 'It works from the end of this season.',
    side: h('span', { class: 't-side t-done' }, h('i', { class: 't-tick brass' }), h('small', {}, 'Take back')),
    given: true, onTap: () => on.unbuild(b.kind), attrs: { 'data-unbuild': b.kind },
  }));
  const left = game.buildsLeft;
  // nothing left to pay for once it stands at its highest
  const top = (o: BuildOption) => p.built.some((b) => b.kind === o.kind && b.level === 3);
  const out: HTMLElement[] = [
    h('p', { class: 't-tally' }, `${left === 0 ? 'No buildings' : left === 1 ? '1 building' : `${left} buildings`} left this season. ${p.built.length} of ${p.plots} plots used.`),
    ...fresh,
  ];
  for (const group of Object.keys(GROUPS) as BuildOption['group'][]) {
    const mine = options.filter((o) => o.group === group);
    if (!mine.length) continue;
    out.push(h('h3', {}, GROUPS[group]), ...mine.map((o) => row({
      pic: buildThumb(o.kind, o.level), title: o.title, does: o.does, side: top(o) ? null : price(o.price), blocked: o.blocked,
      onTap: () => on.build(o.kind), attrs: { 'data-build': o.kind },
    })));
  }
  return out;
}

export function tabRows({ g, id, view, tab }: TownProps, ctx: RowCtx): HTMLElement[] {
  return tab === 'build' ? buildRows(g, g.places[id], view.build, ctx.on) : orderRows(g, tab, view[tab], ctx);
}
