/** Words for the player: replies to taps, the sim's notes, and the warning of an attack. */
import type { P } from '../types';
import { btn, h, setAttr, setText } from '../../ui/dom';
import type { Ctx, Tone } from './ctx';
import type { createLost } from './lost';

export function createNotes(ctx: Ctx, lost: ReturnType<typeof createLost>) {
  let until = 0;
  let place: P | null = null;
  let seen = 0;
  let was = false;
  let extra: (() => void) | null = null;
  let report: string | null = null;
  const words = h('p', { role: 'status' });
  const look = btn('Look', () => { toast.hidden = true; if (extra) extra(); else if (place) ctx.show(place); }, { class: 'key brass r-look' });
  const toast = h('div', { class: 'r-toast linen', hidden: true }, words, look);

  let from: P | null = null;
  const warnTitle = h('strong', {});
  const warnTime = h('span', {});
  // the whole line is the key: it shows where they are coming from
  const banner = btn([h('span', { class: 'r-warnwords' }, warnTitle, warnTime), h('span', { class: 'key brass r-look' }, 'Look')],
    () => { if (from) { ctx.show(from); ctx.mark(from, 'attack'); } }, { class: 'r-warn wood nails', hidden: true });
  const el = h('div', { class: 'r-mid' }, banner, toast);

  const say = (text: string, tone: Tone = 'plain', at?: P, act?: { label: string; run(): void }) => {
    setText(words, text);
    toast.dataset.tone = tone;
    place = at ?? null;
    look.hidden = !at && !act;
    extra = act?.run ?? null;
    setText(look, act?.label ?? 'Look');
    toast.hidden = false;
    until = performance.now() + (act ? 9000 : Math.min(6000, 2200 + text.length * 35));
  };

  return {
    el, say,
    /** something is being said just now: hints wait */
    get speaking() { return !toast.hidden; },
    /** the card on screen already says it */
    skip() { seen = ctx.g.notes.reduce((m, n) => Math.max(m, n.id), seen); },
    /** forget what was said before this game came up */
    reset() { toast.hidden = true; banner.hidden = true; report = ctx.g.spy.report; seen = ctx.g.notes.reduce((m, n) => Math.max(m, n.id), 0); },
    update(playing: boolean, stood: boolean) {
      // a new card clears old words; words said over a card sit at the very top
      if (stood && !was) toast.hidden = true;
      was = stood;
      el.classList.toggle('over', stood);
      if (!toast.hidden && performance.now() > until) toast.hidden = true;
      if (!playing) { banner.hidden = true; return; }
      for (const n of ctx.g.notes) {
        if (n.id <= seen) continue;
        seen = n.id;
        // the warning board already says an attack is coming
        if (ctx.g.attack && n.text.startsWith(ctx.g.attack.title)) continue;
        // a lost day says why, and what to do about it
        if (n.text.startsWith('The day is lost.')) say(`The day is lost. ${lost.say(ctx.g, /^The day is lost\. (.*?\.) (?:Form up|The neigh)/.exec(n.text)?.[1] ?? '')}`, 'bad', n.at, n.at ? { label: 'Look', run: () => ctx.show(n.at!) } : undefined);
        else say(n.text, n.tone, n.at);
      }
      const spy = ctx.g.spy;
      if (spy.report !== report) {
        report = spy.report;
        const at = spy.at;
        if (report) say(`Your spy is heard from: ${report}`, 'good', undefined, at ? { label: 'Read', run: () => { ctx.openChart(); ctx.openPlace(at); } } : undefined);
      }
      const a = ctx.g.attack;
      // `at` is the countdown in seconds
      const left = a ? a.at : 0;
      banner.hidden = !a || left > a.warn || left <= 0 || stood;
      if (a && !banner.hidden) {
        from = a.from;
        setText(warnTitle, a.title);
        setText(warnTime, `in ${Math.ceil(left)} seconds`);
        setAttr(banner, 'aria-label', `${a.title}. Look where they come from`);
      }
    },
  };
}
