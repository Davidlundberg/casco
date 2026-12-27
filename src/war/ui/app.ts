import { btn, h, setText } from '../../ui/dom';
import type { Army, Beat, Built, Choice, PersonId, Road, Stores, Town, TownId, Turn, War, WarSim } from '../types';
import { roadMark, seasonOf } from './art';
import { createField, type Field } from './field';
import { createHud } from './hud';
import { createMap, type MapData, type Reach } from './map';
import { battleSheet, causeSheet, endCard, mirrorCard, newsCard, num, ordersSheet, peopleSheet, pieceBar, askCard, titleCard, told, townSheet, warSheet, type Group } from './sheets';

export const SAVE_KEY = 'casco.war.v2';

/** what the screen shows while a turn plays: the state as it was, changed beat by beat */
interface TownSnap { lean: number; held: Town['held']; built: Built[]; route: boolean; size: Town['size']; spy: boolean }
interface Snap {
  when: Turn; stores: Stores; income: Stores; men: number; temper: number; roads: Road[];
  towns: Record<string, TownSnap>;
  armies: Army[];
  at: Record<string, TownId | null>;
}
/** one caption's worth: a few small happenings told together */
interface Unit { beats: Beat[]; text: string }
/** the turn's last line: what it came to */
interface Sum { coin: [number, number]; powder: [number, number]; influence: [number, number]; men: [number, number] }
interface Play { units: Unit[]; snap: Snap; from: number; per: number; sum: Sum | null }
/** what a piece was told to do this turn, so the map can show it there; piece is 'a:' or 'p:' and an id */
interface Sent { piece: string; town: TownId | null; from: TownId | null; title: string }
const UNDO_MS = 3000;
const SUM_MS = 3000;

/** join the small lines; money coming in is left for the turn's last line */
export function units(beats: Beat[]): Unit[] {
  const out: Unit[] = [];
  const townOf = (b: Beat) => ('town' in b ? b.town ?? undefined : b.kind === 'ride' ? b.to : undefined);
  let carried: Beat[] = [];
  for (const b of beats) {
    if (b.kind === 'stores' && !b.men) { carried.push(b); continue; }
    const last = out[out.length - 1];
    const head = last?.beats.find((x) => x.kind !== 'stores' || x.men);
    const small = b.kind === 'word' || b.kind === 'stores' || b.kind === 'built' || b.kind === 'town';
    // what a rider was sent to do is told as he rides
    if (last && head?.kind === 'ride' && small && townOf(b) === head.to && last.text.length + b.text.length < 110) {
      last.beats.push(b);
      last.text = last.beats.filter((x) => x.kind === 'ride').length === last.beats.length - 1 ? b.text : `${last.text} ${b.text}`;
    } else if (last && b.kind === 'meter' && head?.kind === 'meter') {
      // the meters move together at the end of a turn
      last.beats.push(b);
      last.text = `${last.text} ${b.text}`;
    } else if (last && small && (head?.kind === 'word' || head?.kind === 'stores') && b.kind !== 'town' && b.kind !== 'built'
      && (!townOf(b) || !townOf(head) || townOf(b) === townOf(head)) && last.text.length + b.text.length < 90) {
      last.beats.push(b);
      last.text = `${last.text} ${b.text}`;
    } else out.push({ beats: [...carried.splice(0), b], text: b.text });
  }
  if (carried.length) {
    if (out.length) out[out.length - 1].beats.push(...carried);
    else out.push({ beats: carried, text: carried.map((c) => c.text).join(' ') });
  }
  return out;
}
type Open =
  | { kind: 'town'; town: TownId; tab: Group; lit: string | null; hinted: boolean }
  | { kind: 'cause'; lit: string | null; group: string | null }
  | { kind: 'people' }
  | { kind: 'orders' } | { kind: 'war' };

const ourMen = (w: War) => w.armies.filter((a) => a.side === 'us').reduce((n, a) => n + a.men, 0);
const snapshot = (w: War): Snap => ({
  when: { ...w.when }, stores: { ...w.stores }, income: { ...w.income }, men: ourMen(w), temper: w.temper, roads: w.roads.map((r) => ({ ...r })),
  towns: Object.fromEntries(Object.values(w.towns).map((t) => [t.id, { lean: t.lean, held: t.held, built: t.built.map((b) => ({ ...b })), route: t.route, size: t.size, spy: t.spy }])),
  armies: w.armies.map((a) => ({ ...a })),
  at: Object.fromEntries(Object.values(w.people).map((p) => [p.id, p.at])),
});

/** who has not acted yet this turn, in a line */
export function idleLine(w: War): string {
  const people = Object.values(w.people).filter((p) => p.side === 'us' && p.here && p.alive && !p.held && !p.spent).length;
  const armies = w.armies.filter((a) => a.side === 'us' && !a.spent && !a.guarding).length;
  const parts = [people ? `${people} ${people === 1 ? 'person' : 'people'}` : '', armies ? `${armies} ${armies === 1 ? 'army' : 'armies'}` : ''].filter(Boolean);
  if (!parts.length) return 'Everyone has acted.';
  return `${parts.join(' and ')} ${people + armies === 1 ? 'has' : 'have'} not acted`;
}

/** the standing order a guarding company is under, if it is */
const guardOrder = (w: War, id: string) => (w.armies.find((a) => a.id === id)?.guarding ? w.orders.find((o) => o.key.startsWith('guard|') && o.key.endsWith(`|${id}`)) : undefined);

/** the rules ask for the boycott before anything else, and it is still off */
const switchFirst = (w: War, hint: string) => hint.startsWith('Switch on the boycott') && w.policies.some((p) => p.id === 'boycott' && !p.on && !p.blocked);

export function createApp(root: HTMLElement, sim: WarSim, opts: { seed?: number } = {}) {
  let w: War | null = null;
  // the first version's war cannot be read by these rules
  try { localStorage.removeItem('casco.war.v1'); } catch { /* private mode */ }
  /** the map behind the title */
  const behind = sim.create(1, 'fair');
  let play: Play | null = null;
  let beat: { left: number } | null = null;
  let titled = true;
  let open: Open | null = null;
  /** an order that would begin the war, waiting for a yes */
  let asking: Choice | null = null;
  /** the piece picked up, the town it is pointed at, and the suggestion it was picked up for */
  let held: string | null = null;
  let aim: TownId | null = null;
  let unfolded = false;
  let suggested: { town: TownId | null; key: string } | null = null;
  let sent: Record<string, Sent> = {};
  let undoTimer = 0;
  let field: { key: string; f: Field } | null = null;
  let speed = 1;
  let shownSeason = -1;

  const map = createMap({
    town: (id) => {
      if (titled || !w) return;
      if (play) { hurry(); return; }
      if (w.phase !== 'orders') return;
      if (held && !open) pointAt(id);
      else openTown(id, null);
    },
    piece: (piece) => {
      if (play) { hurry(); return; }
      if (titled || w?.phase !== 'orders') return;
      if (held === piece) putDown();
      else pickUp(piece);
    },
    more: () => { if (play) hurry(); else if (w?.phase === 'orders') sheetOf({ kind: 'people' }); },
    empty: () => {
      if (play) hurry();
      else if (open) close();
      else if (held) putDown();
    },
  });

  const choiceAt = (town: TownId | null, key: string) => (town ? sim.choices(w!, town) : sim.abroad(w!)).find((x) => x.key === key);
  const pieceOf = (c: Choice) => (c.army ? `a:${c.army}` : c.person ? `p:${c.person}` : null);
  const townIds = () => Object.keys(w!.towns) as TownId[];
  /** everything the rules offer this piece, anywhere */
  function optionsFor(piece: string): Choice[] {
    return [...townIds().flatMap((t) => sim.choices(w!, t)), ...sim.abroad(w!)].filter((c) => pieceOf(c) === piece);
  }
  function pickUp(piece: string, hint: { town: TownId | null; key: string } | null = null) {
    hush(); hideUndo();
    open = null; asking = null; held = piece; aim = null; suggested = hint ?? hintFor(piece); unfolded = false;
    render();
    map.opening(true);
    // the town the player is told to tap must not lie under the piece's bar
    if (suggested?.town) map.reveal(suggested.town, dock.offsetHeight);
  }
  /** the rules' suggestion, when it is about this piece */
  function hintFor(piece: string): { town: TownId | null; key: string } | null {
    const hint = sim.hint(w!);
    const c = hint && choiceAt(hint.town, hint.key);
    return c && pieceOf(c) === piece ? { town: hint!.town, key: hint!.key } : null;
  }
  function putDown() { held = null; aim = null; suggested = null; asking = null; render(); map.opening(true); }
  /** the piece in hand is pointed at a town */
  function pointAt(town: TownId) {
    if (!held || !w) return;
    const piece = held;
    const here = optionsFor(piece).filter((c) => c.town === town && !c.blocked);
    // a march is the common thing to do with an army: one tap, and a moment to take it back
    const only = here.length === 1 ? here[0]! : null;
    if (only && only.army && only.kind === 'march' && !only.starts) {
      give(only);
      if (sent[only.key]) showUndo(only);
      return;
    }
    aim = town;
    render();
  }

  function takeBack(key: string) {
    if (!w) return;
    const s = sent[key];
    if (!ask(sim.undo(w, key))) return;
    hideUndo();
    delete sent[key];
    if (!w.orders.length && open?.kind === 'orders') open = null;
    save();
    render();
    if (s?.town && s.from && s.town !== s.from) map.travel(s.piece, s.town, s.from, 700);
  }

  const hud = createHud({
    date: () => { if (play) hurry(); else if (w?.phase === 'orders') sheetOf({ kind: 'war' }); },
    plate: () => { if (play) hurry(); else if (w?.phase === 'orders') sheetOf({ kind: 'cause', lit: null, group: null }); },
  });
  function sheetOf(next: Open) { hush(); asking = null; held = null; aim = null; suggested = null; open = next; render(); }

  const hintText = h('span'), hintMark = h('span', { class: 'w-hintmark' });
  const hintKey = btn([hintMark, hintText], () => {
    if (!w) return;
    const hint = sim.hint(w);
    if (hint && switchFirst(w, hint.text)) { sheetOf({ kind: 'cause', lit: 'policy:boycott', group: null }); return; }
    const c = hint && choiceAt(hint.town, hint.key);
    const piece = c && pieceOf(c);
    // a suggestion about a piece picks it up and shows where it should go
    if (hint && piece) pickUp(piece, { town: hint.town, key: hint.key });
    else if (hint) openChoice(hint.town, hint.key);
    else { nudge(playKey); toast(w.orders.length ? 'Nothing more to suggest. End the turn when ready.' : 'End the turn when ready.'); }
  }, { class: 'w-hint linen' });
  const idle = h('p', { class: 'w-idle' });

  const peopleKey = btn([h('span', {}, 'People')], () => sheetOf({ kind: 'people' }), { class: 'w-key wood', 'data-go': 'people' });
  const bostonKey = btn([h('span', {}, 'Boston')], () => openTown('boston', null), { class: 'w-key wood', 'data-go': 'boston' });
  const playText = h('span');
  const playKey = btn(playText, () => endTurn(), { class: 'w-key brass', 'data-go': 'play' });
  const givenN = h('small');
  const givenKey = btn([h('span', {}, 'Orders'), givenN], () => sheetOf({ kind: 'orders' }), { class: 'w-given-key w-key wood', 'data-go': 'orders' });
  const keys = h('div', { class: 'w-keys' }, peopleKey, bostonKey, givenKey, playKey);
  const undoText = h('span');
  let undoKeyOf = '';
  const undoBar = h('div', { class: 'w-undo linen', hidden: true }, undoText, btn('Undo', () => takeBack(undoKeyOf), { class: 'key iron', 'data-go': 'undo' }));
  function showUndo(c: Choice) {
    hush();
    undoKeyOf = c.key;
    setText(undoText, c.title);
    undoBar.hidden = false; hintKey.hidden = true;
    clearTimeout(undoTimer);
    undoTimer = window.setTimeout(hideUndo, UNDO_MS);
  }
  function hideUndo() { undoBar.hidden = true; hintKey.hidden = false; clearTimeout(undoTimer); }

  const foot = h('div', { class: 'w-foot' }, undoBar, hintKey, idle, keys);

  const caption = h('p', { class: 'w-caption linen', 'aria-live': 'polite' });
  caption.addEventListener('click', () => hurry());
  const skip = btn('Skip', () => skipAll(), { class: 'key iron', 'data-go': 'skip' });
  const faster = btn('Faster', () => hurry(), { class: 'key wood', 'data-go': 'faster' });
  const playbar = h('div', { class: 'w-playbar' }, caption, h('div', { class: 'w-btns' }, faster, skip));

  const layer = h('div', { class: 'w-layer' });
  const toastEl = h('div', { class: 'w-toast linen', role: 'status' });
  const dock = h('div', { class: 'w-dock' });
  root.append(map.el, hud.el, foot, dock, playbar, layer, toastEl);

  let toastTimer = 0;
  function toast(text: string) {
    setText(toastEl, text);
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('on'), 3000);
  }
  /** what was said about the last screen must not sit on the next one */
  const hush = () => toastEl.classList.remove('on');
  root.addEventListener('pointerdown', () => hush(), true);
  const nudge = (el: HTMLElement) => { el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); };

  function save() {
    if (!w) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ war: sim.save(w), play, sent })); } catch { /* private mode: play on */ }
  }
  function read(): { war: War; play: Play | null; sent: Record<string, Sent> } | null {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as { war: string; play: Play | null; sent?: Record<string, Sent> } | null;
      const war = s && sim.load(s.war);
      if (!war) return null;
      const p = s.play && Array.isArray(s.play.units) && s.play.snap?.towns && s.play.snap.roads ? s.play : null;
      return { war, play: p, sent: s.sent ?? {} };
    } catch { return null; }
  }

  /** a panel about one town, with that town kept in sight above it */
  function openTown(town: TownId, lit: string | null, hinted = false, tab: Group = 'Build') {
    if (!w || w.phase !== 'orders') return;
    sheetOf({ kind: 'town', town, tab, lit, hinted });
    map.look([town], layer.querySelector<HTMLElement>('.w-sheet')?.offsetHeight ?? 0);
  }
  /** straight to a suggested choice, wherever it lives, with it lit */
  function openChoice(town: TownId | null, key: string) {
    if (!w) return;
    if (!town) { sheetOf({ kind: 'cause', lit: key, group: null }); return; }
    const c = sim.choices(w, town).find((x) => x.key === key);
    openTown(town, key, true, c?.group ?? 'Build');
  }
  function give(c: Choice, sure = false) {
    if (!w) return;
    if ((c.starts || c.risk) && !sure) { asking = c; render(); return; }
    asking = null;
    const piece = pieceOf(c);
    const from = c.army ? w.armies.find((a) => a.id === c.army)?.at ?? null : c.person ? w.people[c.person].at : null;
    if (!ask(sim.give(w, c.key))) { render(); return; }
    if (piece) sent[c.key] = { piece, town: c.town, from, title: w.orders.find((x) => x.key === c.key)?.title ?? c.title };
    held = null; aim = null; suggested = null;
    save();
    toast(`Ordered: ${w.orders.find((x) => x.key === c.key)?.title ?? c.title}`);
    // a suggestion taken goes back to the map for the next; a town being worked stays open
    if (open?.kind === 'town' && !open.hinted) render();
    else if (open) close();
    else render();
    map.opening(true);
    if (piece && c.town && from && c.town !== from) map.travel(piece, from, c.town, 900);
  }
  function close() {
    const town = open?.kind === 'town';
    open = null; asking = null;
    render();
    if (town) map.opening(true);
  }

  /** ask the rules to do something; say why when they refuse */
  function ask(why: string | null) {
    if (why) toast(why);
    return !why;
  }

  function dropField() { field?.f.dispose(); field = null; }

  function start(level: War['level']) {
    w = sim.create(opts.seed ?? (Date.now() % 2147483647), level);
    titled = false; play = null; beat = null; open = null; asking = null; shownSeason = -1; dropField();
    held = null; aim = null; suggested = null; sent = {}; hideUndo();
    save();
    render();
    map.opening(false);
  }
  function carry() {
    const s = read();
    if (!s) { toast('That saved game could not be read.'); return; }
    w = s.war; play = s.play; sent = s.sent; beat = null; titled = false; open = null; asking = null; held = null; aim = null; suggested = null; dropField(); hideUndo();
    render();
    map.opening(false);
    if (play) nextBeat();
    else if (w.phase === 'playing') run(() => sim.go(w!));
  }
  function toTitle() { titled = true; held = null; aim = null; hideUndo(); open = null; asking = null; play = null; beat = null; map.settle(); render(); map.opening(true); }
  function newGame(level: War['level']) {
    const old = read();
    if (!old || old.war.phase === 'end') { start(level); return; }
    const when = old.play?.snap.when ?? old.war.when;
    // in the middle of the screen, away from the buttons that asked: a second tap in the same place does nothing
    layer.replaceChildren(h('div', { class: 'w-scrim w-ask' }, h('section', { class: 'w-card wood nails', role: 'alertdialog', 'aria-label': 'Leave this war' },
      h('h1', {}, 'Leave this war?'), h('p', {}, `It is ${when.name.toLowerCase()} ${when.year}.`),
      btn('Keep playing', carry, { class: 'key brass' }), btn('Start again', () => start(level), { class: 'key iron' }))));
  }

  /** anything that can move the turn on: remember how things stood, then show what changed */
  function run(act: () => Beat[]) {
    if (!w) return;
    hush();
    const snap = snapshot(w);
    const beats = act();
    open = null; asking = null; held = null; aim = null; suggested = null; hideUndo();
    if (beats.length) {
      const list = units(beats);
      const over = w.when.n !== snap.when.n || w.phase === 'end';
      const sum: Sum | null = over ? { coin: [snap.stores.coin, w.stores.coin], powder: [snap.stores.powder, w.stores.powder], influence: [snap.stores.influence, w.stores.influence], men: [snap.men, ourMen(w)] } : null;
      // the whole turn in under twenty seconds, its last line included
      play = { units: list, snap, from: snap.when.n, per: Math.min(2800, 16_000 / Math.max(1, list.length)), sum };
      map.opening(true);
    }
    save();
    if (play) nextBeat();
    else { render(); if (snap.when.n !== w.when.n) hud.turn(); }
  }
  function endTurn() {
    if (!w || w.phase !== 'orders' || play) return;
    run(() => sim.play(w!));
  }

  function nextBeat() {
    if (!w || !play) return;
    const u = play.units[0];
    if (!u) {
      if (!play.sum) { endPlay(); return; }
      beat = { left: SUM_MS };
      // the top bar turns over with the line: its figures are the rules' own, not sums of the captions
      Object.assign(play.snap, { stores: { ...w.stores }, income: { ...w.income }, men: ourMen(w), temper: w.temper, roads: w.roads });
      recap(play.sum);
      render();
      return;
    }
    beat = { left: play.per };
    // never let one odd beat stop the game
    try { show(u); } catch (e) { console.error(e); }
    render();
  }
  /** coin, powder, influence and men, the figures running from what they were to what they are */
  function recap(sum: Sum) {
    const rolls: { el: HTMLElement; from: number; to: number }[] = [];
    const part = (label: string, [from, to]: [number, number]) => {
      const el = h('b', {}, num(from));
      rolls.push({ el, from, to });
      return h('span', {}, el, ` ${label}${to === from ? '' : ` (${to > from ? '+' : ''}${num(to - from)})`}`);
    };
    caption.replaceChildren(part('coin', sum.coin), part('powder', sum.powder), part('influence', sum.influence), part('men', sum.men));
    caption.className = 'w-caption linen sum';
    const t0 = performance.now();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const roll = (now: number) => {
      const k = still ? 1 : Math.min(1, ((now - t0) * speed) / 1400);
      for (const r of rolls) setText(r.el, num(Math.round(r.from + (r.to - r.from) * k)));
      if (k < 1 && caption.classList.contains('sum')) requestAnimationFrame(roll);
    };
    requestAnimationFrame(roll);
  }
  function show(u: Unit) {
    const snap = play!.snap;
    const secret = u.beats.find((b) => b.kind === 'secret');
    caption.className = `w-caption linen${secret?.kind === 'secret' ? (secret.ok ? ' good' : ' bad') : u.beats.some((b) => b.kind === 'meter') ? ' meter' : ''}`;
    setText(caption, told(u.text));
    const slide = Math.min(2200, play!.per * .8);
    const looked: TownId[] = [];
    for (const b of u.beats) {
      if (b.kind === 'move') {
        let a = snap.armies.find((x) => x.id === b.army);
        if (!a) {
          // raised this turn, or a column that has already gone home: the rules may no longer list it
          const now = w!.armies.find((x) => x.id === b.army);
          a = now ? { ...now } : { id: b.army, side: 'crown', name: 'Regulars', leader: '', leaderId: null, men: 0, at: b.from, to: null, drill: 0, spirit: 0, guns: 0, dug: false, seen: true, spent: true };
          snap.armies.push(a);
        }
        looked.push(b.from, b.to);
        map.march(a, b.from, b.to, slide);
      } else if (b.kind === 'ride') {
        looked.push(b.to);
        map.ride({ ...w!.people[b.person], at: snap.at[b.person] ?? null }, b.to, slide);
      } else if (b.kind === 'meter') {
        // the gauge slides from what it was to what it is, in the rules' own figures
        if (b.what === 'temper') snap.temper = b.to;
        else {
          const id = b.what === 'will' ? 'purse' : 'union';
          const now = w!.roads.find((r) => r.id === id);
          snap.roads = snap.roads.map((r) => (r.id === id && now ? { ...now } : r));
        }
        hud.pulse(b.what);
      } else if (b.kind === 'secret') {
        if (b.town) {
          looked.push(b.town);
          map.flash(b.town);
          snap.towns[b.town].spy = w!.towns[b.town].spy;
        }
      } else if (b.kind !== 'stores' && b.town) {
        looked.push(b.town);
        map.flash(b.town);
        // the building goes up, and the town with it, as the line is read
        if (b.kind === 'built') Object.assign(snap.towns[b.town], { built: w!.towns[b.town].built.map((x) => ({ ...x })), route: w!.towns[b.town].route });
        if (b.kind === 'grow') snap.towns[b.town].size = b.size;
      }
    }
    if (looked.length) map.look(looked.slice(0, 2));
  }
  /** make the snapshot agree with the beat just shown */
  function settleBeat(b: Beat) {
    const snap = play!.snap;
    if (b.kind === 'move') {
      const a = snap.armies.find((x) => x.id === b.army);
      if (a) { a.at = b.to; a.to = null; }
    } else if (b.kind === 'ride') {
      snap.at[b.person] = b.to;
    } else if (b.kind === 'town') {
      const t = snap.towns[b.town];
      if (t) t.lean = b.to;
    } else if (b.kind === 'grow') {
      snap.towns[b.town].size = b.size;
    }
  }
  function hurry() {
    if (!play || !beat) return;
    beat = null;
    const u = play.units.shift();
    if (!u) { endPlay(); return; }
    try { u.beats.forEach(settleBeat); } catch (e) { console.error(e); }
    map.settle();
    save();
    nextBeat();
  }
  function skipAll() { if (play) { play.units = []; play.sum = null; map.settle(); endPlay(); } }
  function endPlay() {
    if (!w || !play) return;
    const turned = play.from !== w.when.n;
    play = null; beat = null;
    caption.className = 'w-caption linen';
    save();
    render();
    map.settle();
    map.opening(true);
    if (turned) hud.turn();
    if (w.phase === 'playing') run(() => sim.go(w!));
  }

  function mapData(war: War): MapData {
    const s = play?.snap;
    const when = s?.when ?? war.when;
    const orders = !play && war.phase === 'orders';
    const live = !titled && !play;
    // what each piece has been told this turn; an order taken back or played out is forgotten
    const tags = new Map(live ? war.orders.flatMap((o) => (sent[o.key] ? [[sent[o.key]!.piece, { key: o.key, ...sent[o.key]! }] as const] : [])) : []);
    if (live) for (const x of war.armies) {
      const o = !tags.has(`a:${x.id}`) && guardOrder(war, x.id);
      if (o) tags.set(`a:${x.id}`, { key: o.key, title: o.title, piece: `a:${x.id}`, town: null, from: null });
    }
    let reach: MapData['reach'] = null;
    let inHand: Choice[] = [];
    if (orders && held && w) {
      inHand = optionsFor(held);
      reach = {};
      for (const t of townIds()) {
        const here = inHand.filter((c) => c.town === t);
        // a town is lit only where something can be done; a tap on any other says why not
        const r: Reach = here.some((c) => !c.blocked) ? 'can' : 'dim';
        reach[t] = r;
      }
    }
    // those the player needs to see come first, for a town with more people than room
    const first = (id: string) => (held === id ? 0 : tags.has(id) ? 1 : 2);
    const hinted = orders && w && !held ? sim.hint(w) : null;
    const lead = hinted?.town ? sim.choices(w!, hinted.town).find((c) => c.key === hinted.key)?.person : undefined;
    const people = titled || play ? [] : Object.values(war.people)
      .filter((p) => p.side === 'us' && p.here && p.alive && !p.held)
      .flatMap((p) => {
        const key = `p:${p.id}`, tag = tags.get(key), at = tag?.town ?? p.at;
        return at ? [{ person: p, at, ready: !p.spent, picked: held === key, tag: tag && { key: tag.key, title: tag.title } }] : [];
      })
      .sort((a, b) => first(`p:${a.person.id}`) - first(`p:${b.person.id}`) || Number(b.person.id === lead) - Number(a.person.id === lead) || Number(b.ready) - Number(a.ready));
    return {
      people,
      reach,
      aim: aim ?? suggested?.town ?? null,
      towns: Object.values(war.towns).map((t) => {
        const was = s?.towns[t.id];
        return { id: t.id, name: t.name, at: t.at, edge: t.edge, roads: t.roads,
          lean: was?.lean ?? t.lean, held: was ? was.held : t.held, built: was?.built ?? t.built, route: was ? was.route : t.route,
          size: was?.size ?? t.size, spy: was?.spy ?? t.spy };
      }),
      armies: (s ? s.armies : war.armies.filter((a) => a.men > 0)).map((a) => {
        const tag = tags.get(`a:${a.id}`);
        return { ...a, at: tag?.town ?? a.at, ready: orders && a.side === 'us' && !a.spent && !a.guarding, picked: held === `a:${a.id}`, tag: tag && { key: tag.key, title: tag.title } };
      }),
      season: seasonOf(when),
      year: when.year,
      live: !!play,
    };
  }

  let layerKey = '';
  let bars = { top: 148, bottom: 140, head: 62 };
  /** the next step of the road the hint is serving, as the rules tell it */
  function nextStep(war: War) {
    const hint = sim.hint(war);
    const road = war.roads.find((r) => r.id === hint?.road) ?? war.roads.find((r) => !r.done);
    const at = road?.now.indexOf('Next:') ?? -1;
    return road && at >= 0 ? road.now.slice(at) : '';
  }
  function render() {
    const war = titled || !w ? behind : w;
    const snap = play?.snap;
    const when = snap?.when ?? war.when;
    hud.set({
      when, stores: snap?.stores ?? war.stores, income: snap?.income ?? war.income, roads: snap?.roads ?? war.roads,
      temper: snap?.temper ?? war.temper, temperSays: war.temperSays,
      next: !titled && !play && war.phase === 'orders' ? nextStep(war) : '',
    });
    if (shownSeason !== when.n) { shownSeason = when.n; root.dataset.season = seasonOf(when).toLowerCase(); }

    const playing = !!play && !titled;
    const orders = !titled && !playing && war.phase === 'orders';
    hud.el.hidden = titled;
    foot.hidden = !orders || !!open || !!held;
    if (!orders || open) hideUndo();
    playbar.hidden = !playing;
    root.dataset.phase = titled ? 'title' : playing ? 'playing' : war.phase;
    if (orders) {
      const hint = sim.hint(war);
      // the first turn teaches the gesture
      const c = hint && war.when.n === 0 && !war.orders.length && !switchFirst(war, hint.text) ? choiceAt(hint.town, hint.key) : null;
      const who = c?.person ? war.people[c.person].name : c?.army ? war.armies.find((a) => a.id === c.army)?.name : null;
      const gesture = !who ? '' : hint!.town ? `Tap ${who}, then tap ${war.towns[hint!.town].name}.` : `Tap People, then ${who}.`;
      // the road is told by the mark beside it; said again in words it costs a line of the map
      setText(hintText, hint ? hint.text.replace(/ \(By [^)]*\)$/, '') : `Nothing more is pressing. End the ${war.when.pace === 'month' ? 'month' : 'season'} when you are ready.`);
      playKey.classList.toggle('glow', !hint);
      hintMark.replaceChildren(...(hint ? [roadMark(hint.road)] : []));
      // the gesture stands in the quiet line's place, so the map never shrinks for it
      setText(idle, gesture || idleLine(war));
      idle.classList.toggle('teach', !!gesture);
      setText(playText, war.when.pace === 'month' ? 'End the month' : 'End the season');
      givenKey.hidden = !war.orders.length;
      setText(givenN, String(war.orders.length));
      givenKey.setAttribute('aria-label', `Orders, ${war.orders.length} given`);
    }

    const said = orders ? sim.hint(war)?.text.replace(/ \(By [^)]*\)$/, '') ?? '' : '';
    const rest = said ? shorten(said) : false;
    map.set(mapData(war));
    renderBar(war, orders && !open);
    map.light(open?.kind === 'town' ? open.town : null);
    if (!titled) {
      // measured with every bar whole, whatever is showing, so the opening view is the same every time
      const was = foot.hidden;
      foot.hidden = false;
      const head = hud.el.offsetTop + hud.plate.offsetTop;
      if (hud.el.offsetHeight) bars = { head, top: head + hud.plate.offsetHeight, bottom: root.clientHeight - foot.offsetTop };
      foot.hidden = was;
    }
    map.setFree(titled ? 0 : bars.top, titled ? 0 : bars.bottom, titled ? 0 : bars.head);
    renderLayer(war, playing);
    const suggestedHere = open ? (open.kind === 'town' && open.hinted) || (open.kind === 'cause' && !!open.lit) : !!suggested;
    if (rest && suggestedHere) (open ? layer : dock).querySelector('.w-list')?.before(h('p', { class: 'w-suggest' }, said));
  }

  /** where the sentence would run past two lines, keep the first one; true when some was left off */
  function shorten(said: string): boolean {
    const line = parseFloat(getComputedStyle(hintText).lineHeight);
    const first = said.match(/^.*?[.!?](?=\s|$)/)?.[0];
    if (!first || first === said || !hintText.offsetHeight || hintText.offsetHeight <= line * 2 + 2) return false;
    setText(hintText, first);
    return true;
  }

  /** the suggested order at the top of its list, so it is the first thing read; only the list moves */
  function toTop(list: HTMLElement) {
    const row = list.querySelector<HTMLElement>('.w-opt.lit, .w-policy.lit');
    if (row) list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - 4;
  }
  let barFor = '';
  function renderBar(war: War, showing: boolean) {
    if (!showing || !held) { dock.replaceChildren(); barFor = ''; return; }
    const piece = held;
    const person = piece.startsWith('p:') ? war.people[piece.slice(2) as PersonId] : null;
    const army = piece.startsWith('a:') ? war.armies.find((a) => a.id === piece.slice(2)) ?? null : null;
    if (!person && !army) { held = null; dock.replaceChildren(); return; }
    const all = optionsFor(piece);
    // a company standing guard that the suggestion wants moved shows where it can go, not its guard
    const moving = !!suggested && !suggested.key.startsWith('guard|') && sim.hint(war)?.key === suggested.key;
    const order = war.orders.find((o) => sent[o.key]?.piece === piece) ?? (piece.startsWith('a:') && !moving ? guardOrder(war, piece.slice(2)) : undefined) ?? null;
    const key = `${piece} ${aim}`;
    const scroll = key === barFor ? dock.querySelector('.w-list')?.scrollTop ?? 0 : 0;
    barFor = key;
    dock.replaceChildren(pieceBar({
      person, army, town: aim ? war.towns[aim] : null, choices: aim ? all.filter((c) => c.town === aim) : [],
      away: all.filter((c) => !c.town), anywhere: all.some((c) => c.town && !c.blocked), people: war.people, sent: order, sentTo: order && sent[order.key]?.town && sent[order.key]!.town !== sent[order.key]!.from ? war.towns[sent[order.key]!.town!].name : null,
      lit: (suggested ?? sim.hint(war))?.key ?? null, goTo: suggested?.town && !aim && !order ? war.towns[suggested.town].name : null,
      give: (c) => give(c), undo: takeBack, refused: toast, drop: putDown, unfolded, unfold: () => { unfolded = true; render(); },
    }));
    const list = dock.querySelector<HTMLElement>('.w-list')!;
    list.scrollTop = scroll;
    if (!scroll) toTop(list);
  }

  function renderLayer(war: War, playing: boolean) {
    let el: HTMLElement | null = null;
    let key = '';
    /** a change of tab keeps the panel but not the place in its list */
    let place = '';
    if (titled) {
      key = 'title';
      el = titleCard({ saved: !!read(), carry, start: newGame });
    } else if (playing) {
      key = '';
    } else if (war.phase === 'news' && war.news[0]) {
      const n = war.news[0];
      key = `news ${n.id}`;
      el = newsCard({
        news: n, when: war.when, by: n.by ? war.people[n.by] : null, rumour: '',
        choose: (c) => { if (ask(sim.answer(war, c))) { save(); render(); map.opening(true); } },
      });
    } else if (war.phase === 'battle' && war.battle) {
      key = `battle ${war.battle.town}`;
      const battle = war.battle;
      // the one field lasts the whole battle: its fallen stay where they fell
      if (!field || field.key !== key) {
        field?.f.dispose();
        const season = seasonOf(war.when);
        const coat = war.when.year >= 1775 && season !== 'Spring' ? 'continental' : 'minuteman';
        field = { key, f: createField(battle, coat, season) };
      }
      const f = field.f;
      el = battleSheet({
        battle, field: f.el, refused: toast,
        order: (t) => { if (ask(sim.tactic(war, t))) { save(); if (war.battle) f.update(war.battle, t); render(); } },
        go: () => run(() => sim.go(war)),
      });
    } else if (war.phase === 'mirror' && war.mirrors.length) {
      const m = war.mirrors[war.mirrors.length - 1];
      key = `mirror ${m.id}`;
      el = mirrorCard(m, () => run(() => sim.go(war)));
    } else if (war.phase === 'end' && war.ending) {
      key = 'end';
      el = endCard(war.ending, war.chronicle, toTitle);
    } else if (war.phase !== 'orders') {
      // nothing to show for where the rules are: never leave the player stuck
      key = 'stuck';
      el = h('div', { class: 'w-scrim' }, h('section', { class: 'w-card linen' }, btn('Go on', () => run(() => sim.go(war)), { class: 'key brass' })));
    } else if (open?.kind === 'town') {
      const o = open;
      key = `town ${o.town}`;
      place = o.tab;
      el = townSheet({
        town: war.towns[o.town], choices: sim.choices(war, o.town), people: war.people, lit: o.lit, tab: o.tab, rumour: war.rumour, orders: war.orders,
        show: (tab) => { o.tab = tab; o.lit = null; render(); },
        select: (k) => { o.lit = k; render(); },
        refused: toast, back: close, give: (c) => give(c),
      });
    } else if (open?.kind === 'cause') {
      const o = open;
      key = 'cause';
      el = causeSheet({
        war, choices: sim.abroad(war), lit: o.lit, open: o.group,
        policy: (id) => { if (ask(sim.policy(war, id))) { save(); render(); } },
        select: (k) => { o.lit = k; render(); },
        expand: (t) => { o.group = t; o.lit = null; render(); layer.querySelector('[aria-expanded="true"]')?.scrollIntoView({ block: 'nearest' }); },
        refused: toast, back: close, give: (c) => give(c),
      });
    } else if (open?.kind === 'people') {
      key = 'people';
      el = peopleSheet({
        people: Object.values(war.people), armies: war.armies.filter((a) => a.side === 'us' && a.men > 0), towns: war.towns,
        pick: (piece) => pickUp(piece), refused: toast, back: close,
      });
    } else if (open?.kind === 'orders') {
      key = 'orders';
      el = ordersSheet(war.orders, takeBack, close);
    } else if (open?.kind === 'war') {
      key = 'war';
      el = warSheet({ rumour: war.rumour, chronicle: war.chronicle, back: close, title: toTitle });
    }
    // the same panel again keeps its place in the list and does not slide in twice
    const same = key === layerKey.split('|')[0];
    const keep = `${key}|${place}` === layerKey;
    const scrolls = keep ? [...layer.querySelectorAll('.w-list, .w-scroll')].map((n) => n.scrollTop) : [];
    layerKey = `${key}|${place}`;
    if (el && same) el.classList.add('still');
    const nodes: HTMLElement[] = el ? [el] : [];
    if (asking && !titled) {
      const c = asking;
      nodes.push(askCard({ title: c.title, risk: c.risk ?? '', starts: !!c.starts, yes: () => give(c, true), no: () => { asking = null; render(); } }));
    }
    layer.replaceChildren(...nodes);
    layer.querySelectorAll('.w-list, .w-scroll').forEach((n, i) => { n.scrollTop = scrolls[i] ?? 0; });
    const battleTold = layer.querySelector('.w-told');
    if (battleTold) battleTold.scrollTop = battleTold.scrollHeight;
    const inList = el && !keep ? layer.querySelector<HTMLElement>('.w-list') : null;
    if (inList) toTop(inList);
  }

  let last = 0;
  function frame(now: number) {
    requestAnimationFrame(frame);
    const dt = Math.min(100, last ? now - last : 16) * speed;
    last = now;
    try {
      if (beat) {
        beat.left -= dt;
        if (beat.left <= 0) hurry();
      }
      map.frame(dt);
    } catch (e) { console.error(e); }
  }

  addEventListener('resize', () => { render(); map.opening(false); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  render();
  map.opening(false);
  void document.fonts?.ready.then(() => { render(); map.opening(false); });
  requestAnimationFrame(frame);

  return {
    get w() { return w; },
    sim,
    speed(n: number) { speed = n; },
  };
}
