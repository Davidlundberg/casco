import type { Res } from '../types';
import { btn, cap, h, setAttr, setText } from './dom';
import { icon, type IconName } from './icons';
import { RES } from './words';
import type { Ctx, Screen } from './ctx';
import { affordableNow, goalFor, type Target } from './choose';

export type Command = 'build' | 'improve' | 'troops' | 'muster';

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
/** the key shows what a tap will do, like any player: pause while time runs, play while it stands */
const SPEEDS = { 0: ['play', 'Paused. Go on'], 1: ['pause', 'Time runs. Pause'], 3: ['pause', 'Time runs. Pause'] } as const;

export function villageScreen(ctx: Ctx, onTitle: () => void, on: { command(c: Command): void; go(to: Target): void }): Screen {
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

  const goal = h('span', { class: 'words', role: 'status' });
  let to: Target = { open: 'build' };
  const ribbon = btn([icon('resolve'), goal, icon('go')], () => (ctx.speed === 0 ? ctx.setSpeed(1) : on.go(to)), { class: 'ribbon linen' });

  const speed = btn([], () => ctx.setSpeed(ctx.speed === 0 ? 1 : 0), { class: 'speed medal' });
  let shown = -1;

  const command = (id: Command, name: string, art: IconName) => {
    const badge = h('span', { class: 'badge brass', 'aria-hidden': 'true', hidden: true });
    const el = btn([h('span', { class: 'medal' }, icon(art), badge), h('span', { class: 'tag' }, name)], () => on.command(id), { class: `cmd ${id}`, 'aria-label': name });
    return { el, badge };
  };
  const build = command('build', 'Build', 'build');
  const improve = command('improve', 'Improve', 'improve');
  const troops = command('troops', 'Troops', 'men');
  const muster = command('muster', 'Muster', 'drum');
  const bar = h('nav', { class: 'townbar', 'aria-label': 'Village orders' }, build.el, improve.el, troops.el, muster.el);
  const el = h('div', { class: 'screen village' }, plaque, date, speed, ribbon, rates, bar);

  const count = (c: ReturnType<typeof command>, n: number) => {
    c.badge.hidden = !n;
    setText(c.badge, String(n));
    setAttr(c.el, 'aria-description', n ? `${n} can be done now` : 'Nothing affordable yet');
  };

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
        clock = 1; // the ribbon says at once whether time stands
        const [art, word] = SPEEDS[ctx.speed];
        speed.replaceChildren(icon(art));
        setAttr(speed, 'aria-label', word);
        el.classList.toggle('paused', ctx.speed === 0);
        setAttr(speed, 'data-speed', String(ctx.speed));
      }
      clock += dt;
      if (clock < 0.25) return;
      clock = 0;
      const now = affordableNow(sim, s, ctx.repairCost);
      count(build, now.build);
      count(improve, now.improve);
      muster.el.classList.toggle('ready', sim.readiness(s).ok);
      muster.el.classList.toggle('over', s.phase === 'won');
      setAttr(muster.el, 'aria-disabled', String(s.phase === 'won'));
      const first = !ctx.prefs.villageGuideDone && s.phase === 'growing' && !s.plots.some((p) => p.building?.type === 'meetinghouse');
      build.el.classList.toggle('lead', first);
      const next = ctx.speed === 0 ? { text: 'Paused. Tap here to go on.', to } : first ? { text: 'Tap Build. Start with the meetinghouse.', to: { open: 'build', key: 'meetinghouse' } as Target } : goalFor(sim, s, ctx.repairCost);
      to = next.to;
      const words = next.text.replace(/(\d) more /g, '$1\u00a0more\u00a0'); // a count never parts from what it counts
      if (goal.textContent !== words) { setText(goal, words); setAttr(ribbon, 'aria-label', `Goal: ${next.text}`); }
    },
  };
}
