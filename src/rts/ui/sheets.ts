/** The cards that stop the game: age, events, the end, settings. */
import type { Age, EventCard, Game } from '../types';
import { btn, h } from '../../ui/dom';
import { art } from './icons';
import { costRow, shortWords, yearOf } from './words';
import type { Ctx } from './ctx';

const painting = (name: string) => {
  const box = h('div', { class: 'r-art' });
  const img = h('img', { alt: '', src: `./art/${name}.webp` });
  img.addEventListener('error', () => box.remove());
  box.append(img);
  return box;
};
/** choices that matter ignore a tap that was already on its way when the card came up */
export const settled = () => { const t = performance.now(); return () => performance.now() - t > 400; };
/** the town centre as it will stand in that age, painted large */
function heading(ctx: Ctx, age: number) {
  const c = h('canvas', { width: 640, height: 360, 'aria-hidden': 'true' });
  ctx.view.portrait(c, 'centre', age as Age);
  return h('div', { class: 'r-art r-agehead' }, c);
}

export function ageSheet(ctx: Ctx) {
  const info = ctx.sim.advanceInfo(ctx.g);
  if (!info) { ctx.toast('There is no later time to move on to.'); return; }
  if (ctx.g.advancing) { ctx.toast(`Already advancing: ${Math.ceil(ctx.g.advancing.left)} s to go.`); return; }
  const go = btn('Advance', () => {
    const r = ctx.sim.advance(ctx.g);
    if (r.ok) { close(); ctx.toast(`Advancing to ${info.name}.`, 'good'); ctx.refresh(); }
    else ctx.toast((/^Not enough/.test(r.why) && shortWords(ctx.sim, ctx.g, info.cost)) || r.why, 'bad');
  }, { class: `key ${info.can.ok ? 'brass' : 'iron'}`, 'aria-disabled': String(!info.can.ok) });
  const close = ctx.modals.show(`${info.name}, ${info.year}`, [
    h('h2', {}, `${info.name}, ${info.year}`),
    h('ul', { class: 'r-needs' }, ...info.needs.map((n) => h('li', {}, art(n.done ? 'tick' : 'todo'), h('span', {}, n.text, h('span', { class: 'sr' }, n.done ? ' (done)' : ' (not yet)'))))),
    h('p', { class: 'r-costline' }, 'Cost ', costRow(ctx.g, info.cost)),
    h('div', { class: 'row' }, btn('Not yet', () => close(), { class: 'key iron' }), go),
  ], 'r-sheet', heading(ctx, info.to));
}

export function celebrate(ctx: Ctx) {
  const age = ctx.g.age;
  const words = (ctx.sim.STORY as Record<string, string>)[`age${age}`];
  const ok = settled();
  const close = ctx.modals.show('A new time', [
    h('p', { class: 'r-date' }, 'A new time'),
    h('h1', {}, String(yearOf(age))),
    words ? h('p', { class: 'r-center' }, words) : h('p', { class: 'r-center' }, 'The town grows.'),
    btn('Carry on', () => { if (ok()) close(); }, { class: 'key brass' }),
  ], 'r-sheet r-fanfare', heading(ctx, age));
}

export function eventCard(ctx: Ctx, e: EventCard, chosen: () => void, done: () => void) {
  const body = h('div', { class: 'r-body' });
  const ok = settled();
  const close = ctx.modals.show(e.title, [body], `r-sheet${e.art ? '' : ' r-plain'}`, e.art ? painting(e.art) : null);
  body.append(
    h('p', { class: 'r-date' }, e.date), h('h2', {}, e.title), h('p', {}, e.body),
    ...e.choices.map((c, i) => btn([h('strong', {}, c.label), h('span', {}, c.effectText)], () => {
      if (!ok()) return;
      ctx.sim.choose(ctx.g, e.id, i);
      chosen();
      const next = settled();
      body.replaceChildren(h('h2', {}, e.title), h('p', {}, c.result), btn('Carry on', () => { if (next()) { close(); done(); } }, { class: 'key brass' }));
    }, { class: 'key wood r-choice' })));
}

export function endScreen(ctx: Ctx, g: Game, again: boolean, on: { carry(): void; retry(): void; fresh(): void }) {
  const won = g.phase === 'won';
  const stats: [string, number | string][] = [
    ['Minutes played', Math.round(g.time / 60)], ['Trees felled', g.stats.felled], ['Raids met', g.stats.raids],
    ['Buildings burned', g.stats.burned], ['Your men who fell', g.stats.fallen], ['Enemy who fell', g.stats.foes],
  ];
  const ok = settled();
  const key = (label: string, fn: () => void, cls: string) => btn(label, () => { if (ok()) { close(); fn(); } }, { class: `key ${cls}` });
  const close = ctx.modals.show(won ? 'The town holds' : 'The town house burned', ([
    h('h1', {}, won ? 'The town holds' : 'The town is lost'),
    h('p', {}, won ? ctx.sim.STORY.won : ctx.sim.STORY.lost),
    h('dl', { class: 'r-stats' }, ...stats.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))])),
    won ? key('Carry on', on.carry, 'brass') : again ? key('Start the chapter again', on.retry, 'brass') : null,
    key('New game', on.fresh, won || again ? 'wood' : 'brass'),
    h('p', { class: 'r-date' }, 'Your townspeople and many of the fights are invented; the history on the cards is real.'),
  ] as (HTMLElement | null)[]).filter((e): e is HTMLElement => !!e), 'r-sheet', painting(won ? 'win' : 'loss'));
}

export function settingsSheet(ctx: Ctx, apply: () => void, extra: { label: string; act(): void }[] = []) {
  const toggle = (label: string, key: 'sound' | 'big' | 'still') => {
    const el = btn('', () => { ctx.prefs[key] = !ctx.prefs[key]; draw(); apply(); }, { class: 'key wood r-toggle', role: 'switch' });
    const draw = () => {
      el.replaceChildren(h('span', {}, label), h('strong', {}, ctx.prefs[key] ? 'On' : 'Off'));
      el.setAttribute('aria-checked', String(ctx.prefs[key]));
    };
    draw();
    return el;
  };
  const close = ctx.modals.show('Settings', [
    h('h2', {}, 'Settings'),
    toggle('Sound', 'sound'), toggle('Larger text', 'big'), toggle('Reduced motion', 'still'),
    ...extra.map((x) => btn(x.label, () => { close(); x.act(); }, { class: 'key iron' })),
    btn('Done', () => close(), { class: 'key brass' }),
  ], 'r-sheet');
}
