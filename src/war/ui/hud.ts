/** The top of the screen: the date and the three stores, and under them the goal plate. */
import { btn, h, setText } from '../../ui/dom';
import type { Road, Stores, Turn } from '../types';
import { roadMark, storeIcon } from './art';
import { num } from './sheets';

/** where the Crown's temper changes what the Crown does; the sentence itself comes from the rules */
export const TICKS: [number, string][] = [[35, 'troops'], [60, 'arrests'], [85, 'war']];
const SHORT: Record<Road['id'], string> = { arms: 'Arms', purse: 'Purse', union: 'Union' };

/** a brass-framed gauge of 0 to 100, with the three marks of the Crown's temper when asked */
export function gauge(value: number, cls: string, ticks = false) {
  const fill = h('i', { class: 'w-fill' });
  fill.style.width = `${Math.max(0, Math.min(100, value))}%`;
  const el = h('span', { class: `w-gauge ${cls}` }, fill);
  if (ticks) for (const [at] of TICKS) { const t = h('i', { class: 'w-tick', 'data-at': String(at) }); t.style.left = `${at}%`; el.append(t); }
  return { el, set: (v: number) => { fill.style.width = `${Math.max(0, Math.min(100, v))}%`; } };
}

export interface Shown { when: Turn; stores: Stores; income: Stores; roads: Road[]; temper: number; temperSays: string;
  /** the next step of the road being served, or '' */
  next: string }

export interface Hud {
  el: HTMLElement;
  plate: HTMLElement;
  date: HTMLButtonElement;
  set(s: Shown): void;
  /** a meter has moved while the turn plays: show it moving */
  pulse(what: 'temper' | 'will' | 'union'): void;
  turn(): void;
}

export function createHud(on: { date(): void; plate(): void }): Hud {
  const month = h('span'), year = h('b');
  const date = btn([month, year], () => on.date(), { class: 'w-date medal-plate brass' });
  const cell = (kind: keyof Stores) => {
    const b = h('b'), inc = h('small');
    const name = h('em', {}, kind.charAt(0).toUpperCase() + kind.slice(1));
    return { el: h('div', { class: 'w-store', 'data-store': kind }, storeIcon(kind), h('span', {}, h('span', {}, b, ' ', inc), name)), b, inc };
  };
  const cells = { coin: cell('coin'), powder: cell('powder'), influence: cell('influence') };
  const bar = h('div', { class: 'w-toprow' }, date, h('div', { class: 'w-stores wood nailed' }, cells.coin.el, cells.powder.el, cells.influence.el));

  const roads = (['arms', 'purse', 'union'] as const).map((id) => {
    const g = gauge(0, id);
    const name = h('b', {}, SHORT[id]);
    const done = h('em', { class: 'w-done', hidden: '' }, '\u2605');
    return { id, g, name, done, el: h('span', { class: 'w-roadline', 'data-road': id }, h('span', { class: 'w-roadname' }, roadMark(id), name, done), g.el) };
  });
  const temper = gauge(0, 'temper', true);
  const temperN = h('b');
  const temperRow = h('span', { class: 'w-temperline' }, h('small', {}, "Crown's temper"), temper.el, temperN);
  const next = h('small', { class: 'w-next' });
  const plate = btn([h('span', { class: 'w-roadrow' }, ...roads.map((r) => r.el)), next, temperRow], () => on.plate(), { class: 'w-goal wood' });
  const el = h('div', { class: 'w-top' }, bar, plate);

  const signed = (n: number) => `${n >= 0 ? '+' : ''}${num(n)}`;
  return {
    el, plate, date,
    set(s) {
      setText(month, s.when.name);
      setText(year, String(s.when.year));
      date.setAttribute('aria-label', `${s.when.name} ${s.when.year}. Your war so far`);
      for (const k of ['coin', 'powder', 'influence'] as const) {
        setText(cells[k].b, num(s.stores[k]));
        setText(cells[k].inc, signed(s.income[k]));
        cells[k].inc.classList.toggle('neg', s.income[k] < 0);
        cells[k].el.setAttribute('aria-label', `${num(s.stores[k])} ${k}, ${signed(s.income[k])} a turn`);
      }
      for (const r of roads) {
        const road = s.roads.find((x) => x.id === r.id);
        if (!road) continue;
        r.g.set(road.part * 100);
        r.done.hidden = !road.done;
      }
      setText(next, s.next);
      temper.set(s.temper);
      setText(temperN, String(s.temper));
      plate.setAttribute('aria-label', `The cause. ${s.roads.map((r) => `${r.title}: ${r.now}`).join(' ')} The Crown's temper is ${s.temper}. ${s.temperSays}`);
    },
    pulse(what) {
      const node = what === 'temper' ? temperRow : roads[what === 'will' ? 1 : 2]!.el;
      node.classList.remove('pulse');
      void node.offsetWidth;
      node.classList.add('pulse');
    },
    turn() { date.classList.remove('turn'); void date.offsetWidth; date.classList.add('turn'); },
  };
}
