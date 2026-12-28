/** Inside a town: the painted picture with what you built standing in it, and the sheet of Build, People, Secret and Army. */
import type { BuildKind, Game, Place } from '../types';
import type { CreateTown, Tab, TownProps } from './parts';
import { btn, h, setText } from '../../ui/dom';
import { loadPaint } from '../../war/ui/paint';
import { drawTown, menAt, paintTown, RISE, still, type Chimney, type Easel } from './town-picture';
import { tabRows } from './town-rows';
import './town.css';

const TABS: [Tab, string][] = [['build', 'Build'], ['people', 'People'], ['secret', 'Secret'], ['army', 'Army']];

/** the two lines on the board: whether it is yours and why, and what would make it so */
function standing(g: Game, p: Place): [string, string] {
  const regulars = menAt(g, p.id, 'crown') > 0, company = menAt(g, p.id, 'us') > 0;
  const short = 2 - p.support, steps = short === 1 ? 'one step' : `${short} steps`;
  if (regulars) {
    if (p.fort) return ['A Crown fort, held against you.', 'Take it with a company and it is yours.'];
    return ['Regulars hold the town.', short > 0 ? `Drive them out, then win ${steps} more.` : 'Drive them out and it is yours.'];
  }
  if (p.held) {
    if (short > 0) return ['Yours while your company stands here.', `Win ${steps} more and it stays yours without them.`];
    return ['You hold it.', ''];
  }
  if (p.fort) return ['The fort is not yours yet.', 'March a company here to hold it.'];
  return ['Not yours yet.', company ? 'Your company makes it yours this season.' : `Win ${steps} more, or stand a company here.`];
}

export const createTown: CreateTown = (on) => {
  const canvas = h('canvas', { class: 't-canvas', 'aria-hidden': 'true' });
  const name = h('h2', {}), pips = h('span', { class: 't-pips', role: 'img' });
  const about = h('p', { class: 't-about' }), why = h('p', { class: 't-why' }), next = h('p', { class: 't-next' });
  const threat = h('p', { class: 't-threat' });
  const close = btn('', () => on.close(), { class: 't-close iron', 'data-close': true, 'aria-label': 'Back to the map' });
  const board = h('div', { class: 't-board' }, h('div', { class: 't-title' }, name, pips), about, why, next, threat, close);
  const marks = h('div', { class: 't-marks' });
  const stage = h('div', { class: 't-stage' }, canvas, marks, board);
  const tabs = new Map(TABS.map(([t, label]) => [t, btn(label, () => on.tab(t), { class: 't-tab iron', 'data-tab': t, role: 'tab' })]));
  const list = h('div', { class: 't-list' });
  const panel = h('div', { class: 't-sheet wood' }, h('div', { class: 't-tabs', role: 'tablist' }, ...tabs.values()), list);
  const el = h('div', { class: 't-town' }, stage, panel);

  const base = document.createElement('canvas');
  const pictures = new Map<string, HTMLImageElement>();
  let props: TownProps | null = null;
  let chimneys: Chimney[] = [];
  /** levels seen at the last drawing of this town, to tell what has just been put up */
  let seen: { id: string; levels: Map<BuildKind, number> } | null = null;
  const rising = new Map<BuildKind, number>();
  /** a painted sheet had not arrived when the picture or a row was drawn */
  let waiting = false, thumbsWaiting = false;
  let shown = '', frame = 0, retry = 0, retries = 0;
  const who = new Map<string, string>();
  let unfolded = false;

  const easel = (to: TownProps): Easel => ({ stage, canvas, base, board, marks, pictures, rising, props: to, redraw: () => draw(), build: () => on.tab('build') });
  function draw(): void {
    if (!props) return;
    const done = drawTown(easel(props));
    if (!done) return;
    chimneys = done.chimneys;
    paintTown(easel(props), chimneys, performance.now());
    waiting = done.missing;
    again();
  }

  /** some painted sheets arrive after the first ones: draw again until they have */
  function again(): void {
    clearTimeout(retry);
    if ((!waiting && !thumbsWaiting) || retries++ >= 60) return;
    retry = window.setTimeout(() => { if (thumbsWaiting) fill(); draw(); }, 500);
  }

  let last = 0;
  function tick(time: number): void {
    if (!el.isConnected) { frame = 0; return; }
    frame = requestAnimationFrame(tick);
    if (rising.size) {
      for (const [k, t] of rising) if (time - t >= RISE) rising.delete(k);
      draw();
    } else if (chimneys.length && !still.matches && time - last > 120) { last = time; if (props) paintTown(easel(props), chimneys, time); }
  }

  function fill(): void {
    if (!props) return;
    const { id, tab } = props;
    for (const [t, b] of tabs) {
      b.classList.toggle('brass', t === tab);
      b.classList.toggle('iron', t !== tab);
      b.setAttribute('aria-selected', String(t === tab));
    }
    if (shown !== `${id}:${tab}`) unfolded = false;
    const rows = tabRows(props, { on, who, unfolded, unfold: () => { unfolded = !unfolded; fill(); }, again: fill });
    const scroll = shown === `${id}:${tab}` ? list.scrollTop : 0;
    shown = `${id}:${tab}`;
    list.replaceChildren(...rows);
    list.scrollTop = scroll;
    thumbsWaiting = !!list.querySelector('[data-blank]');
    again();
  }

  function set(to: TownProps): void {
    props = to;
    const p = to.g.places[to.id];
    el.dataset.town = to.id;
    setText(name, p.name);
    const n = Math.abs(p.support);
    pips.replaceChildren(...[0, 1, 2].map((i) => h('i', { class: i < n ? (p.support > 0 ? 't-us' : 't-crown') : null })));
    pips.setAttribute('aria-label', n ? `${n} of 3 steps ${p.support > 0 ? 'with you' : 'with the Crown'}` : 'No steps either way');
    const [first, second] = standing(to.g, p);
    setText(about, p.about); setText(why, first); setText(next, second);
    // what the Crown will do here when the season ends
    const coming = to.g.intents.filter((i) => i.path[i.path.length - 1] === to.id).map((i) => i.text);
    threat.hidden = !coming.length;
    setText(threat, coming.join(' '));
    board.classList.toggle('t-held', menAt(to.g, to.id, 'crown') > 0);
    const levels = new Map(p.built.map((b) => [b.kind, b.level]));
    if (seen?.id === to.id && !still.matches) {
      for (const b of p.built) if (b.fresh && b.level > (seen.levels.get(b.kind) ?? 0)) rising.set(b.kind, performance.now());
    } else rising.clear();
    seen = { id: to.id, levels };
    retries = 0;
    fill();
    draw();
    if (!frame) frame = requestAnimationFrame(tick);
  }

  // the screen may be put on the page after its first set, or change size
  const watch = new ResizeObserver(() => {
    draw();
    if (!frame && el.isConnected) frame = requestAnimationFrame(tick);
  });
  watch.observe(stage);
  void loadPaint().then(() => { fill(); draw(); });

  return {
    el,
    set,
    dispose() {
      watch.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(retry);
      el.remove();
    },
  };
};
