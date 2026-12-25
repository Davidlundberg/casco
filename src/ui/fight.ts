import type { BattleEvent, Company, Order } from '../types';
import { btn, h, setAttr, setText } from './dom';
import { icon, type IconName } from './icons';
import { shortName } from './placement';
import { GOOD } from './quality';
import { createRangefinder } from './rangefinder';
import { createStandards, STANDARD_HEIGHT } from './standards';
import type { Ctx, Screen } from './ctx';

export interface Fight extends Screen { consume(ev: BattleEvent[]): void; select(id: string | null): void; readonly paused: boolean }

/** the sim's reason, short enough to sit on a medallion */
const SHORT: Record<string, string> = {
  'Still loading': 'Still loading', 'Nothing to shoot at': 'No target', 'Nobody close enough': 'None in reach', 'On the move': 'On the move',
  'They are charging': 'Now charging', 'The company has broken': 'Company broke', 'Already at the rear': 'At the rear', 'Already forward': 'Already forward', 'The fight is over': 'Fight over',
};

const COACH = [
  'Press Hold, or they fire at once.',
  'Wait until the arc says close.',
  'Now press Volley.',
  'Reloading. Keep holding.',
];

export function fightScreen(ctx: Ctx): Fight {
  let selected: string | null = ctx.b!.companies[0]!.id;
  let paused = false;
  let captionLeft = 0;
  let coach = ctx.prefs.battleCoachDone ? -1 : 0;

  const caption = h('p', { class: 'caption linen', role: 'status' });
  const wave = h('span', {});
  const will = h('progress', { max: '100', 'aria-label': 'Raiders\' will to fight' });
  const pauseBtn = btn(icon('pause'), () => { paused = !paused; paintPause(); }, { class: 'pause medal', 'aria-label': 'Pause' });
  const paintPause = () => {
    pauseBtn.replaceChildren(icon(paused ? 'play' : 'pause'));
    setAttr(pauseBtn, 'aria-label', paused ? 'Resume' : 'Pause');
    el.classList.toggle('paused', paused);
    if (paused) say('Paused. Orders still carry.', Infinity); else say('', 0);
  };
  const say = (text: string, secs = 3.5) => { setText(caption, text); captionLeft = secs; };

  const orderBtn = (name: IconName, run: () => Order) => {
    const label = h('span', { class: 'tag' });
    const art = h('span', { class: 'medal' });
    const why = h('span', { class: 'why' });
    art.append(icon(name), why);
    const el = btn([art, label], () => give(run()), { class: 'order' });
    return { el, label, art, why, run };
  };
  const hold = orderBtn('hold', () => 'hold');
  const volley = orderBtn('volley', () => 'volley');
  const charge = orderBtn('charge', () => 'charge');
  const move = orderBtn('fallback', () => (current()?.post === 'rear' ? 'advance' : 'fallback'));
  const whose = h('p', { class: 'whose tag' });
  const command = h('div', { class: 'command' }, whose, h('div', { class: 'orders', role: 'group', 'aria-label': 'Orders' }, hold.el, volley.el, charge.el, move.el));

  const coachText = h('p', {});
  const coachBox = h('div', { class: 'coach linen', hidden: coach < 0 }, coachText, btn('Skip', () => endCoach(), { class: 'key iron' }));
  const endCoach = () => { coach = -1; coachBox.hidden = true; ctx.prefs.battleCoachDone = true; ctx.savePrefs(); };

  const finder = createRangefinder();
  const flags = createStandards(ctx, (id) => api.select(id));
  const el = h('div', { class: 'screen fight' },
    finder.el, ...flags.els,
    h('header', { class: 'willbar wood' }, h('div', { class: 'willrow' }, h('span', {}, 'Raiders\' will'), wave), will),
    pauseBtn, caption, coachBox, command);

  const current = (): Company | undefined => ctx.b!.companies.find((c) => c.id === selected);

  function give(o: Order) {
    const b = ctx.b!;
    const c = current();
    if (!c) return;
    const can = ctx.sim.canOrder(b, c.id, o);
    if (!can.ok || !ctx.sim.order(b, c.id, o)) {
      const unheld = o === 'volley' && !c.holding && c.status === 'line' && c.loaded < 1;
      ctx.toast(unheld ? 'Tell them to hold first.' : can.why ?? 'Not possible just now.');
      return;
    }
    if (coach >= 0 && o === 'volley') endCoach();
    paint();
  }

  function paint() {
    const b = ctx.b!;
    will.value = b.raidWill;
    setText(wave, b.wave ? `Wave ${Math.min(b.wave, b.waves)} of ${b.waves}` : 'They are coming');
    const hung = flags.update(b, selected ?? '');
    const c = current();
    command.hidden = !c;
    caption.hidden = coach >= 0;
    coachBox.hidden = coach < 0;
    if (!c) { ctx.world.select(null); finder.update(0, null); return; }
    setText(whose, shortName(c.name));
    setText(hold.label, c.holding ? 'Holding' : 'Hold');
    setAttr(hold.el, 'aria-pressed', String(c.holding));
    setAttr(hold.el, 'aria-label', c.holding ? 'Holding fire. Fire at will' : 'Hold fire');
    setText(volley.label, 'Volley');
    setText(charge.label, 'Charge');
    const rear = c.post === 'rear';
    setText(move.label, rear ? 'Advance' : 'Fall back');
    if (move.art.dataset.dir !== String(rear)) { move.art.dataset.dir = String(rear); move.art.replaceChildren(icon(rear ? 'advance' : 'fallback'), move.why); }
    for (const o of [hold, volley, charge, move]) {
      const can = ctx.sim.canOrder(b, c.id, o.run());
      setAttr(o.el, 'aria-disabled', String(!can.ok));
      const unheld = o === volley && !c.holding && can.why === 'Still loading';
      setText(o.why, can.ok ? '' : unheld ? 'Hold fire first' : SHORT[can.why ?? ''] ?? 'Not now');
    }
    ctx.world.select(c.status === 'broken' ? null : c.id);
    const q = c.status === 'broken' ? 0 : ctx.sim.volleyQuality(b, c.id);
    const at = hung.get(c.id);
    finder.update(q, q <= 0 || !at ? null : { x: at.x, y: at.y + STANDARD_HEIGHT });
    if (coach >= 0) setText(coachText, COACH[!c.holding ? 0 : c.loaded < 1 ? 3 : q >= GOOD ? 2 : 1]!);
  }

  const name = (id: string) => ctx.b!.companies.find((c) => c.id === id)?.name;
  const api: Fight = {
    el,
    get paused() { return paused; },
    select(id) {
      if (id !== null && !ctx.b!.companies.some((c) => c.id === id)) return;
      selected = id; paint();
    },
    consume(events) {
      for (const e of events) {
        if (e.t === 'wave') say(e.text);
        else if (e.t === 'break') say(name(e.unit) ? `${shortName(name(e.unit)!)} broke and ran.` : 'A band of raiders breaks.', 3);
        else if (e.t === 'withdraw' && !name(e.unit)) say('A band of raiders falls back.', 3);
        else if (e.t === 'burn') say('Raiders are through. A building burns.');
      }
    },
    update(dt) {
      if (!paused && captionLeft > 0 && (captionLeft -= dt) <= 0) setText(caption, '');
      // move on from a broken company so the medallions stay useful
      if (current()?.status === 'broken') selected = ctx.b!.companies.find((c) => c.status !== 'broken')?.id ?? selected;
      paint();
    },
  };
  paint();
  return api;
}
