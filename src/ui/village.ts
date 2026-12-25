import type { Res } from '../types';
import { btn, cap, h, setAttr, setText } from './dom';
import { icon } from './icons';
import { RES } from './words';
import type { Ctx, Screen } from './ctx';

const GOALS: Record<string, string> = {
  'A meetinghouse': 'Raise a meetinghouse on the green.',
  'A stockade': 'Raise a stockade round the village.',
  'Two companies': 'Build a second homestead for a second company.',
  'A season to recover': 'Repair, and wait a season before the muster.',
};
function goalText(ctx: Ctx, need: string) {
  const { s } = ctx;
  if (need === 'A meetinghouse' && s.plots.some((p) => p.building?.type === 'meetinghouse')) return 'The meetinghouse is going up.';
  if (need === 'A stockade' && s.stockade.level > 0) return 'The stockade is going up.';
  if (need === 'Two companies' && s.plots.filter((p) => p.building?.type === 'homestead').length > 1) return 'A second homestead is going up.';
  return GOALS[need] ?? `Next: ${need}.`;
}
const NS = 'http://www.w3.org/2000/svg';
const R = 29;
const AROUND = 2 * Math.PI * R;
function seasonRing() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 66 66'); svg.setAttribute('class', 'ring'); svg.setAttribute('aria-hidden', 'true');
  const arc = document.createElementNS(NS, 'circle');
  for (const [k, v] of Object.entries({ cx: '33', cy: '33', r: String(R), fill: 'none', stroke: '#ffd873', 'stroke-width': '4', 'stroke-dasharray': `0 ${AROUND}` })) arc.setAttribute(k, v);
  svg.append(arc);
  return { svg, arc };
}
const SPEEDS = { 0: ['pause', 'paused'], 1: ['play', 'normal'], 3: ['fast', 'triple'] } as const;

export function villageScreen(ctx: Ctx, onMuster: () => void, onTitle: () => void): Screen {
  const ring = seasonRing();
  const year = h('span', { class: 'year' });
  const season = h('span', { class: 'season' });
  const date = btn([ring.svg as unknown as HTMLElement, h('span', { class: 'words' }, year, season)], onTitle, { class: 'date medal' });

  const cells = RES.map((r: Res) => {
    const amount = h('span', { class: 'amount' });
    const rate = h('span', {});
    return { r, amount, rate, el: h('span', { class: 'res', 'data-res': r }, icon(r), amount) };
  });
  const rates = h('div', { class: 'rates linen', hidden: true }, ...cells.map((c) => h('p', {}, icon(c.r), c.rate)));
  let ratesLeft = 0;
  const plaque = btn(cells.map((c) => c.el), () => { rates.hidden = !rates.hidden; ratesLeft = 6; }, { class: 'plaque wood nails' });

  const goal = h('span', { role: 'status' });
  let openLeft = 12;
  const ribbon = btn([icon('resolve'), goal], () => { openLeft = ribbon.classList.contains('folded') ? 9 : 0; fold(); }, { class: 'ribbon linen' });
  const fold = () => {
    ribbon.classList.toggle('folded', openLeft <= 0);
    setAttr(ribbon, 'aria-expanded', String(openLeft > 0));
    setAttr(ribbon, 'aria-label', `Goal: ${goal.textContent}`);
  };

  const speed = btn([], () => ctx.setSpeed(ctx.speed === 1 ? 3 : ctx.speed === 3 ? 0 : 1), { class: 'speed medal' });
  let shown = -1;
  const muster = btn([h('span', { class: 'medal' }, icon('drum')), h('span', { class: 'tag' }, 'Muster')], onMuster, { class: 'muster', 'aria-label': 'Muster' });
  const el = h('div', { class: 'screen village' }, plaque, date, ribbon, rates, speed, muster);

  let clock = 1;
  return {
    el,
    update(dt) {
      const { sim, s } = ctx;
      const cal = sim.calendar(s);
      setText(year, String(cal.year));
      setText(season, cap(cal.season));
      setAttr(date, 'aria-label', `${cap(cal.season)} ${cal.year}. Title screen`);
      setAttr(date, 'data-date', `${cap(cal.season)} ${cal.year}`);
      ring.arc.setAttribute('stroke-dasharray', `${(cal.t * AROUND).toFixed(1)} ${AROUND}`);
      const inc = sim.income(s); const max = sim.capacity(s);
      for (const c of cells) {
        setText(c.amount, `${Math.floor(s.res[c.r])}`);
        setText(c.rate, `${cap(c.r)}: ${Math.round(inc[c.r])} a minute, holds ${max}`);
        c.el.classList.toggle('full', s.res[c.r] >= max);
      }
      setAttr(plaque, 'aria-label', `${cells.map((c) => `${Math.floor(s.res[c.r])} ${c.r}`).join(', ')}. Show rates`);
      if (!rates.hidden && (ratesLeft -= dt) <= 0) rates.hidden = true;
      if (shown !== ctx.speed) {
        shown = ctx.speed;
        const [art, word] = SPEEDS[ctx.speed];
        speed.replaceChildren(icon(art));
        setAttr(speed, 'aria-label', `Speed: ${word}. Change`);
        setAttr(speed, 'data-speed', String(ctx.speed));
      }
      if (openLeft > 0 && (openLeft -= dt) <= 0) fold();
      clock += dt;
      if (clock < 0.25) return;
      clock = 0;
      const ready = sim.readiness(s);
      const need = ready.needs.find((n) => !n.done);
      muster.hidden = s.phase === 'won';
      muster.classList.toggle('ready', ready.ok);
      const text = !ctx.prefs.villageGuideDone ? 'Tap staked ground to build.'
        : s.phase === 'won' ? 'The raid is beaten. Build as you like.'
        : need ? goalText(ctx, need.text) : 'Ready to muster. Waiting brings a larger raid.';
      if (goal.textContent !== text) { setText(goal, text); openLeft = 10; fold(); }
    },
  };
}
