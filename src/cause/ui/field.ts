/**
 * The battle screen: the forecast, then three wings as three lanes across a painted field, then the result.
 * The soldiers standing and fallen follow from the men in each wing, so a reload shows the same field.
 */
import { btn, h } from '../../ui/dom';
import { svg } from '../../war/ui/art';
import { loadPaint, sheet, sprite } from '../../war/ui/paint';
import { FIGHT_HISTORY } from '../sim/cards';
import type { Battle, Game, Tactic, Wing } from '../types';
import { guard } from './cards-base';
import { draw, picture, total, WINGS, type Side } from './field-paint';
import type { CreateField } from './parts';
import './field.css';

type N = 0 | 1 | 2;
const ROUND_MS = 2000;
const TACTICS: Tactic[] = ['volley', 'hold', 'charge'];
const WORD: Record<Tactic, string> = { volley: 'Volley', hold: 'Hold', charge: 'Charge' };
const BEATS: Record<Tactic, string> = { charge: 'Holding beats their charge.', volley: 'Charging beats their volley.', hold: 'A volley beats their holding.' };
const ALL_BEATS = ['Hold beats Charge.', 'Charge beats Volley.', 'Volley beats Hold.'];
/** what each order wins against */
const WINS: Record<Tactic, Tactic> = { hold: 'charge', charge: 'volley', volley: 'hold' };
/** the round just fought on a wing, order against order */
const why = (ours: Tactic, theirs: Tactic) => (ours === theirs ? `${WORD[ours]} against ${WORD[theirs].toLowerCase()}. Even.`
  : WINS[ours] === theirs ? `Your ${ours} beat their ${theirs}.` : `Their ${theirs} beat your ${ours}.`);
const ICON: Record<Tactic, string> = {
  volley: 'M2 17 14 8l2 2.6L6 18.5 3.5 20zM17.5 4.5l1 2.8 2.9-.7-2 2.2 2.2 2.1-3-.3-.8 2.900-1.2-2.800-2.600 1.4 1.3-2.700z',
  hold: 'M12 2.500 20 5.500v6c0 5-3.500 8.300-8 10-4.500-1.700-8-5-8-10v-6z',
  charge: 'M3 4h5.500l8 8-8 8H3l8-8zM12.500 4H18l4.500 8-4.500 8h-5.500l8-8z',
};


const num = (n: number) => Math.round(n).toLocaleString('en-US');
const icon = (t: Tactic) => svg('svg', { viewBox: '0 0 24 24', class: 'f-ic', 'aria-hidden': 'true' }, svg('path', { d: ICON[t] }));
const lostOf = (b: Battle, side: Side) => Math.max(0, side === 'us' ? total(b, 'oursAtFirst') - total(b, 'ours') : total(b, 'theirsAtFirst') - total(b, 'theirs'));
/** we lost with rounds left and fewer than two wings broken: we left the field. So it is after a reload too */
const fellBack = (b: Battle) => b.stage === 'over' && !b.over!.won && b.round < b.rounds && b.wings.filter((w) => w.broken === 'us').length < 2;

export const createField: CreateField = (on) => {
  const canvas = h('canvas', { class: 'f-ground', 'aria-hidden': 'true' });
  const head = h('header', { class: 'f-head wood nailed' });
  const lanes = WINGS.map((i) => h('section', { class: 'f-lane', 'data-lane': i }));
  const dock = h('footer', { class: 'f-dock wood' });
  const over = h('div', { class: 'f-over' });
  const el = h('div', { class: 'f-root' }, canvas, head, h('div', { class: 'f-lanes' }, ...lanes), dock, over);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let b: Battle | null = null;
  /** the battle as it stood before the round being played; null when nothing plays */
  let was: Battle | null = null;
  let picked: N | null = null;
  let season: Game['season'] = 'summer';
  /** one line for each wing on the last round */
  let lines: (string | null)[] = [null, null, null];
  let fleeing = false;
  /** Fall back was tapped once: the next tap leaves */
  let sure = false, sureTimer = 0;
  const unsure = () => { clearTimeout(sureTimer); if (sure) { sure = false; render(); } };
  let t = 0, clock = 0, last = 0, raf = 0;

  const playing = () => was !== null;
  const run = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };

  // ---------- words and keys ----------
  function chip(t: Tactic | null, side: Side, turns = false) {
    return h('span', { class: `f-chip ${side}${turns ? ' turns' : ''}` }, t ? icon(t) : null, t ? WORD[t] : '?',
      turns ? h('i', { 'aria-hidden': 'true' }, '↻') : null);
  }
  function lane(s: Battle, i: N) {
    const w = s.wings[i];
    const men = (side: Side) => h('strong', { class: `f-men ${side}` }, num(side === 'us' ? w.ours : w.theirs));
    const state = w.broken === 'us' ? h('span', { class: 'f-broke us' }, 'Your men broke and ran')
      : w.broken === 'them' ? h('span', { class: 'f-broke them' }, 'They gave way') : null;
    const board = btn([
      h('span', { class: 'f-names' }, h('em', {}, state ? 'Yours' : 'Your order'), h('b', {}, w.name), h('em', {}, state ? 'Theirs' : 'They will')),
      h('span', { class: 'f-row' }, men('us'), ...(state ? [state] : [chip(w.order, 'us', s.stage === 'fight'), chip(w.seen ? w.plan : null, 'them')]), men('them')),
    ], () => pick(i), { class: `f-board wood${picked === i ? ' on' : ''}`, 'data-wing': i, 'aria-pressed': String(picked === i) });
    // a tap on our own order changes it; a tap anywhere else on the board only picks the wing
    board.addEventListener('click', (e) => {
      if (!(e.target as Element).closest('.f-chip.turns')) return;
      e.stopImmediatePropagation();
      cycle(i);
    }, true);
    const body = h('div', { class: 'f-body', onclick: () => pick(i) });
    if (s.round > 0) {
      for (const [k, side] of [[0, 'us'], [1, 'them']] as const) if (w.fell[k] > 0) body.append(h('span', { class: `f-fell ${side}` }, `${num(w.fell[k])} fell`));
      if (lines[i] && picked !== i) body.append(h('p', { class: 'f-why' }, lines[i]!));
    }
    if (picked === i) {
      for (const to of [i - 1, i + 1]) {
        if (to < 0 || to > 2 || s.wings[to as N].broken || w.ours < 3) continue;
        const up = to < i;
        body.append(btn(`${up ? '▲' : '▼'} Send ⅓`, () => on.shift(i, to as N), {
          class: `f-shift iron ${up ? 'up' : 'down'}`, 'data-shift': `${i}-${to}`, 'aria-label': `Send a third of these men to ${s.wings[to as N].name}`,
        }));
      }
    }
    lanes[i]!.classList.toggle('on', picked === i);
    lanes[i]!.replaceChildren(board, body);
  }
  function pick(i: N) {
    if (!b || b.stage !== 'fight' || b.wings[i].broken === 'us') return;
    sure = false;
    picked = picked === i ? null : i;
    render();
  }
  function cycle(i: N) {
    if (!b || was || b.stage !== 'fight' || b.wings[i].broken) return;
    sure = false;
    picked = i;
    on.order(i, TACTICS[(TACTICS.indexOf(b.wings[i].order) + 1) % TACTICS.length]!);
  }
  function give(tactic: Tactic) {
    if (!b) return;
    sure = false;
    if (picked !== null) on.order(picked, tactic);
    else for (const i of WINGS) if (b && !b.wings[i].broken) on.order(i, tactic);
  }
  function orders(s: Battle) {
    const w: Wing | null = picked === null ? null : s.wings[picked];
    const standing = s.wings.filter((x) => !x.broken);
    const keys = TACTICS.map((k) => {
      const set = w ? !w.broken && w.order === k : standing.length > 0 && standing.every((x) => x.order === k);
      const key = btn([icon(k), h('span', {}, WORD[k])], () => give(k), { class: `f-order ${set ? 'brass set' : 'iron'}`, 'data-tactic': k, 'aria-pressed': String(set) });
      key.disabled = w?.broken != null;
      return key;
    });
    const teach = !w ? ALL_BEATS.flatMap((x) => [h('span', {}, x), ' '])
      : [w.broken === 'them' ? 'They gave way here. Your men can help the next wing.' : w.seen ? `${w.name}: ${BEATS[w.plan]}` : `${w.name}: you do not know their order.`];
    const blind = s.stage === 'fight' && s.wings.some((x) => !x.seen && !x.broken);
    dock.replaceChildren(
      ...(blind ? [h('p', { class: 'f-blind' }, 'Send a scout or build a committee room to see it.')] : []),
      h('div', { class: 'f-who' }, w ? `Order for ${w.name.replace(/^The /, 'the ')}` : 'Order for all three wings'),
      h('div', { class: 'f-orders' }, ...keys),
      h('p', { class: 'f-teach' }, h('span', {}, ...teach)),
      h('div', { class: 'f-go' },
        btn(sure ? 'Tap again to leave the field' : 'Fall back', () => {
          if (!sure) {
            sure = true;
            sureTimer = window.setTimeout(unsure, 4000);
            render();
            return;
          }
          clearTimeout(sureTimer);
          sure = false; fleeing = true;
          on.retreat();
        }, { class: `f-back iron${sure ? ' sure' : ''}`, 'data-retreat': true }),
        btn('Fight this round', () => { sure = false; on.round(); }, { class: 'f-fire brass', 'data-round': true })),
    );
  }
  function header(s: Battle) {
    // the boards already count the fallen: lead with who gave way or moved
    const news = s.told.filter((x) => !/we lost \d/.test(x));
    const told = (news.length ? news : s.told).slice(-2).join(' ');
    head.replaceChildren(
      h('div', { class: 'f-title' }, h('h2', {}, s.title),
        s.stage === 'fight' ? h('span', {}, `Round ${Math.min(s.round + 1, s.rounds)} of ${s.rounds}`) : null),
      s.stage === 'fight' ? h('p', {}, told || (s.attacker === 'us' ? 'You attack. Break two of their three wings.' : 'You defend. Do not lose two wings.')) : '',
    );
  }

  function ask(s: Battle) {
    const p = s.preview, most = Math.max(p.worth[0], p.worth[1], 1);
    const side = (who: Side, label: string, men: number, worth: number, note: string) => {
      const fill = h('i', {});
      fill.style.width = `${Math.round((100 * worth) / most)}%`;
      return h('div', { class: `f-side ${who}` }, h('span', {}, label), h('strong', {}, num(men)), h('small', {}, note), h('span', { class: 'f-bar' }, fill));
    };
    const reasons = (list: string[], cls: string, sign: string) => list.map((x) => h('li', { class: cls }, h('b', {}, sign), h('span', {}, x)));
    return h('div', { class: 'f-card linen' },
      h('div', { class: 'f-scroll' },
        h('h1', {}, s.title),
        h('div', { class: 'f-sides' },
          side('us', 'Yours', p.ours, p.worth[0], p.militia > 0 ? `${num(p.militia)} are townsmen` : 'men'),
          side('them', 'Theirs', p.theirs, p.worth[1], 'men')),
        h('p', { class: 'f-cap' }, 'The bars show what each side is worth.'),
        h('div', { class: 'f-verdict' }, h('b', {}, p.verdict),
          h('span', {}, `Chance to win if you let your men fight it out: ${Math.round(p.chance * 100)}%`),
          h('span', {}, `You lose about ${range(p.ourLoss)}.`), h('span', {}, `They lose about ${range(p.theirLoss)}.`)),
        h('dl', {}, h('dt', {}, 'If you win'), h('dd', {}, p.ifWon), h('dt', {}, 'If you lose'), h('dd', {}, p.ifLost)),
        h('ul', {}, ...reasons(p.for, 'for', '+'), ...reasons(p.against, 'against', '−'))),
      h('div', { class: 'f-keys' },
        btn('Take command', () => on.command(), { class: 'brass', 'data-command': true }),
        btn('Let your men fight it out', () => on.leave(), { class: 'iron', 'data-leave': true })));
  }
  const range = ([lo, hi]: [number, number]) => (Math.round(lo) === Math.round(hi) ? `${num(lo)} men` : `${num(lo)} to ${num(hi)} men`);

  function result(s: Battle, won: boolean, text: string) {
    const stat = (side: Side, label: string) => h('div', { class: `f-side ${side}` }, h('span', {}, label), h('strong', {}, num(lostOf(s, side))), h('small', {}, 'men lost'));
    return h('div', { class: 'f-card f-end linen' },
      h('div', { class: 'f-scroll' },
        h('h1', { class: won ? 'won' : 'lost' }, won ? 'You won' : 'You lost'),
        // the tally below says the losses
        h('p', {}, text.replace(/\s*We lost \d.*$/, '')),
        h('div', { class: 'f-sides' }, stat('us', 'Yours'), stat('them', 'Theirs')),
        h('p', { class: 'f-next' }, won ? s.preview.ifWon : s.preview.ifLost),
        h('div', { class: 'f-history' }, h('h2', {}, 'What really happened'), h('p', {}, FIGHT_HISTORY[s.place]))),
      h('div', { class: 'f-keys' }, btn('Go on', () => on.close(), { class: 'brass', 'data-close': true })));
  }

  /** draws the words and keys for what is on show: during a round, the battle as it was */
  function render() {
    const s = was ?? b;
    if (!s) return;
    if (picked !== null && (s.stage !== 'fight' || s.wings[picked].broken === 'us')) picked = null;
    el.dataset.stage = s.stage;
    el.dataset.playing = String(playing());
    header(s);
    for (const i of WINGS) lane(s, i);
    orders(s);
    // a sheet that has just appeared takes no tap for a moment: the second of a double tap must not fight the battle
    over.replaceChildren(...(s.stage === 'ask' ? [guard(ask(s))] : s.stage === 'over' && s.over ? [guard(result(s, s.over.won, s.over.text))] : []));
  }

  // ---------- time ----------
  let cv: { w: number; h: number; g: CanvasRenderingContext2D } | null = null;
  function paintFrame() {
    const w = el.clientWidth, hh = el.clientHeight;
    if (!w || !hh || !b) return false;
    if (!cv || cv.w !== w || cv.h !== hh) {
      const s = sheet(w, hh);
      canvas.width = s.c.width; canvas.height = s.c.height;
      const g = canvas.getContext('2d')!;
      g.setTransform(s.c.width / w, 0, 0, s.c.height / hh, 0, 0);
      cv = { w, h: hh, g };
    }
    draw(cv.g, w, hh, { s: b, season, was, t, clock, fleeing, still: reduced.matches, el, lanes });
    return picture(b.ground, season).complete && !!sprite('regular_2_0') && !!sprite('militia_2_0');
  }
  function settle() {
    was = null;
    render();
    run();
  }
  /** a round runs at full speed; after it the men only stir */
  function tick(now: number) {
    raf = 0;
    if (!el.isConnected) return;
    // by the clock, so that a slow phone drops pictures rather than drawing the round out
    const dt = last ? Math.min(250, now - last) : 16;
    let ready = true;
    if (playing() || !last || now - last >= 90) {
      last = now;
      t += dt; clock += playing() ? dt : 90;
      if (playing() && t >= ROUND_MS) settle();
      ready = paintFrame();
    }
    if (playing() || !ready || !reduced.matches) raf = requestAnimationFrame(tick);
  }

  /** a tap while a round plays only skips it */
  el.addEventListener('click', (e) => {
    if (!playing()) return;
    e.stopPropagation(); e.preventDefault();
    settle();
  }, true);
  void loadPaint();
  const watch = new ResizeObserver(() => { cv = null; run(); });
  watch.observe(el);

  return {
    el,
    set(next, when) {
      season = when;
      // the rules change the battle in place, so keep our own copy of what has been shown
      const prev = b && b.place === next.place && b.title === next.title ? b : null;
      b = structuredClone(next);
      const played = prev !== null && prev.stage !== 'over' && (b.round !== prev.round || total(b, 'theirs') !== total(prev, 'theirs')
        || total(b, 'ours') !== total(prev, 'ours') || b.stage === 'over');
      if (!prev) { picked = null; was = null; sure = false; fleeing = fellBack(b); lines = [null, null, null]; }
      // exactly one round since we last looked, with the orders both sides went in with
      if (prev && b.round !== prev.round) {
        lines = WINGS.map((i) => {
          const before = prev.wings[i];
          return b!.round === prev.round + 1 && !before.broken ? why(before.order, before.plan) : null;
        });
      }
      el.dataset.fled = String(fleeing);
      if (played && !reduced.matches) {
        // the numbers and keys stay as they were until the round is over
        was = prev.stage === 'ask' ? { ...prev, stage: 'fight' } : prev;
        picked = null;
        t = 0;
      } else if (played) was = null;
      el.setAttribute('aria-label', `${b.title}: ${total(b, 'ours')} of yours against ${total(b, 'theirs')}`);
      render();
      last = 0;
      run();
    },
    dispose() { clearTimeout(sureTimer); watch.disconnect(); cancelAnimationFrame(raf); raf = 0; },
  };
};
