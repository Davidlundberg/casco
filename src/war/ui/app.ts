import { btn, h, setText } from '../../ui/dom';
import type { Army, Beat, Choice, PersonId, Season, Stores, Town, TownId, War, WarSim } from '../types';
import { createField, type Field } from './field';
import { createMap, type MapData } from './map';
import { battleSheet, endCard, mirrorCard, newsCard, num, ordersSheet, peopleSheet, personSheet, titleCard, told, townSheet, warSheet } from './sheets';

export const SAVE_KEY = 'casco.war.v1';

/** what the screen shows while a season plays: the state as it was, changed beat by beat */
interface Snap {
  season: Season; stores: Stores; men: number;
  towns: Record<string, { lean: number; held: Town['held']; built: string[]; route: boolean }>;
  armies: Army[];
  at: Record<string, TownId | null>;
}
/** one caption's worth: a few small happenings told together */
interface Unit { beats: Beat[]; text: string }
/** the season's last line: what it came to */
interface Sum { towns: [number, number]; men: [number, number]; coin: [number, number] }
interface Play { units: Unit[]; snap: Snap; from: number; per: number; sum: Sum | null }
const SUM_MS = 3000;
const isOurs = (lean: number) => lean >= 34;

/** join the small lines; money coming in is left for the season's last line */
export function units(beats: Beat[]): Unit[] {
  const out: Unit[] = [];
  const townOf = (b: Beat) => ('town' in b ? b.town : b.kind === 'ride' ? b.to : undefined);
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
type Open = { kind: 'town'; town: TownId; lit: string | null; hinted: boolean } | { kind: 'person'; town: TownId; person: PersonId; lit: string | null } | { kind: 'people'; expanded: string | null } | { kind: 'orders' } | { kind: 'war' };

const ourMen = (w: War) => w.armies.filter((a) => a.side === 'us').reduce((n, a) => n + a.men, 0);
const snapshot = (w: War): Snap => ({
  season: { ...w.season }, stores: { ...w.stores }, men: ourMen(w),
  towns: Object.fromEntries(Object.values(w.towns).map((t) => [t.id, { lean: t.lean, held: t.held, built: [...t.built], route: t.route }])),
  armies: w.armies.map((a) => ({ ...a })),
  at: Object.fromEntries(Object.values(w.people).map((p) => [p.id, p.at])),
});

export function createApp(root: HTMLElement, sim: WarSim, opts: { seed?: number } = {}) {
  let w: War | null = null;
  /** the map behind the title */
  const behind = sim.create(1, 'fair');
  let play: Play | null = null;
  let beat: { left: number } | null = null;
  let titled = true;
  let open: Open | null = null;
  let field: { key: string; f: Field } | null = null;
  let speed = 1;
  let shownSeason = -1;

  const map = createMap({
    town: (id) => {
      if (titled || !w) return;
      if (play) { hurry(); return; }
      if (w.phase === 'orders') openTown(id, null);
    },
    empty: () => {
      if (play) hurry();
      else if (open) { open = null; render(); }
    },
  });

  const cell = (label: string) => { const b = h('b'), small = h('small', {}, label); return { el: h('div', {}, b, small), b }; };
  const men = cell('men'), powder = cell('powder'), coin = cell('coin'), townsN = cell('towns');
  const seaName = h('span'), seaYear = h('b');
  const medal = btn([seaName, seaYear], () => { if (!play && w?.phase === 'orders') { open = { kind: 'war' }; render(); } else if (play) hurry(); }, { class: 'medal w-season' });
  const goalText = h('span');
  const goal = btn(goalText, () => {
    if (!w) return;
    const hint = sim.hint(w);
    if (hint) openChoice(hint.town, hint.key);
    else { nudge(playKey); toast(w.orders.length ? 'Nothing more to order. Play the season.' : 'Play the season.'); }
  }, { class: 'w-goal linen' });
  const top = h('div', { class: 'w-top' }, h('div', { class: 'w-toprow' }, h('div', { class: 'w-stores wood nailed' }, men.el, powder.el, coin.el, townsN.el), medal), goal);

  const peopleNote = h('small'), playNote = h('small');
  const peopleKey = btn([h('span', {}, 'People'), peopleNote], () => { open = { kind: 'people', expanded: null }; render(); }, { class: 'w-key wood', 'data-go': 'people' });
  const bostonKey = btn([h('span', {}, 'Boston'), h('small', {}, 'build')], () => openTown('boston', null), { class: 'w-key wood', 'data-go': 'boston' });
  const playKey = btn([h('span', {}, 'Play season'), playNote], () => playSeason(), { class: 'w-key brass', 'data-go': 'play' });
  const givenKey = btn('', () => { open = { kind: 'orders' }; render(); }, { class: 'w-given-key w-key wood', 'data-go': 'orders' });
  const keys = h('div', { class: 'w-keys' }, peopleKey, bostonKey, givenKey, playKey);
  const foot = h('div', { class: 'w-foot' }, keys);

  const caption = h('p', { class: 'w-caption linen', 'aria-live': 'polite' });
  caption.addEventListener('click', () => hurry());
  const skip = btn('Skip', () => skipAll(), { class: 'key iron', 'data-go': 'skip' });
  const faster = btn('Faster', () => hurry(), { class: 'key wood', 'data-go': 'faster' });
  const playbar = h('div', { class: 'w-playbar' }, caption, h('div', { class: 'w-btns' }, faster, skip));

  const layer = h('div', { class: 'w-layer' });
  const toastEl = h('div', { class: 'w-toast linen', role: 'status' });
  root.append(map.el, top, foot, playbar, layer, toastEl);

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
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ war: sim.save(w), play })); } catch { /* private mode: play on */ }
  }
  function read(): { war: War; play: Play | null } | null {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as { war: string; play: Play | null } | null;
      const war = s && sim.load(s.war);
      if (!war) return null;
      const p = s.play && Array.isArray(s.play.units) && s.play.snap?.towns ? s.play : null;
      return { war, play: p };
    } catch { return null; }
  }

  /** a panel about one town, with that town kept in sight above it */
  function panel(next: Open & { town: TownId }) {
    hush();
    if (!w || w.phase !== 'orders') return;
    open = next;
    render();
    map.look([next.town], layer.querySelector<HTMLElement>('.w-sheet')?.offsetHeight ?? 0);
  }
  const openTown = (town: TownId, lit: string | null, hinted = false) => panel({ kind: 'town', town, lit, hinted });
  function openPerson(town: TownId, person: PersonId, lit: string | null) {
    const terms = sim.choices(w!, town).filter((c) => c.person === person);
    panel({ kind: 'person', town, person, lit: lit ?? terms.find((c) => !c.blocked)?.key ?? null });
  }
  /** straight to a suggested choice, wherever it lives, with it lit */
  function openChoice(town: TownId, key: string) {
    const c = sim.choices(w!, town).find((x) => x.key === key);
    if (c?.person) openPerson(town, c.person, key);
    else openTown(town, key, true);
  }
  function give(key: string) {
    if (!w || !ask(sim.give(w, key))) return;
    save(); close();
    toast(`Ordered: ${w.orders.find((x) => x.key === key)?.title ?? 'done'}`);
  }
  const close = () => { open = null; render(); map.opening(true); };

  /** ask the rules to do something; say why when they refuse */
  function ask(why: string | null) {
    if (why) toast(why);
    return !why;
  }

  function dropField() { field?.f.dispose(); field = null; }

  function start(level: War['level']) {
    w = sim.create(opts.seed ?? (Date.now() % 2147483647), level);
    titled = false; play = null; beat = null; open = null; shownSeason = -1; dropField();
    save();
    render();
    map.opening(false);
  }
  function carry() {
    const s = read();
    if (!s) { toast('That saved game could not be read.'); return; }
    w = s.war; play = s.play; beat = null; titled = false; open = null; dropField();
    render();
    map.opening(false);
    if (play) nextBeat();
    else if (w.phase === 'playing') run(() => sim.go(w!));
  }
  function toTitle() { titled = true; open = null; play = null; beat = null; map.settle(); render(); map.opening(true); }
  function newGame(level: War['level']) {
    const old = read();
    if (!old || old.war.phase === 'end') { start(level); return; }
    const when = old.play?.snap.season ?? old.war.season;
    // in the middle of the screen, away from the buttons that asked: a second tap in the same place does nothing
    layer.replaceChildren(h('div', { class: 'w-scrim w-ask' }, h('section', { class: 'w-card wood nails', role: 'alertdialog', 'aria-label': 'Leave this war' },
      h('h1', {}, 'Leave this war?'), h('p', {}, `It is ${when.name.toLowerCase()} ${when.year}.`),
      btn('Keep playing', carry, { class: 'key brass' }), btn('Start again', () => start(level), { class: 'key iron' }))));
  }

  /** anything that can move the season on: remember how things stood, then show what changed */
  function run(act: () => Beat[]) {
    if (!w) return;
    hush();
    const snap = snapshot(w);
    const beats = act();
    open = null;
    if (beats.length) {
      const list = units(beats);
      const over = w.season.n !== snap.season.n || w.phase === 'end';
      const count = (lean: (t: Town) => number) => Object.values(w!.towns).filter((t) => isOurs(lean(t))).length;
      const sum: Sum | null = over ? { towns: [count((t) => snap.towns[t.id].lean), count((t) => t.lean)], men: [snap.men, ourMen(w)], coin: [snap.stores.coin, w.stores.coin] } : null;
      // the whole season in under twenty seconds, its last line included
      play = { units: list, snap, from: snap.season.n, per: Math.min(2800, 16_000 / Math.max(1, list.length)), sum };
      map.opening(true);
    }
    save();
    if (play) nextBeat();
    else { render(); if (snap.season.n !== w.season.n) turnMedal(); }
  }
  function playSeason() {
    if (!w || w.phase !== 'orders' || play) return;
    run(() => sim.play(w!));
  }

  function turnMedal() { medal.classList.remove('turn'); void medal.offsetWidth; medal.classList.add('turn'); }

  function nextBeat() {
    if (!w || !play) return;
    const u = play.units[0];
    if (!u) {
      if (!play.sum) { endPlay(); return; }
      beat = { left: SUM_MS };
      // the top bar turns over with the line: its figures are the rules' own, not sums of the captions
      play.snap.stores = { ...w.stores };
      play.snap.men = ourMen(w);
      recap(play.sum);
      render();
      return;
    }
    beat = { left: play.per };
    // never let one odd beat stop the game
    try { show(u); } catch (e) { console.error(e); }
    render();
  }
  /** towns, men and coin, the figures running from what they were to what they are */
  function recap(sum: Sum) {
    const rolls: { el: HTMLElement; from: number; to: number }[] = [];
    const part = (label: string, [from, to]: [number, number]) => {
      const el = h('b', {}, num(from));
      rolls.push({ el, from, to });
      return h('span', {}, el, ` ${label}${to === from ? '' : ` (${to > from ? '+' : ''}${num(to - from)})`}`);
    };
    caption.replaceChildren(part('towns', sum.towns), part('men', sum.men), part('coin', sum.coin));
    caption.classList.add('sum');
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
    caption.classList.remove('sum');
    setText(caption, told(u.text));
    const slide = Math.min(2200, play!.per * .8);
    const looked: TownId[] = [];
    for (const b of u.beats) {
      if (b.kind === 'move') {
        let a = snap.armies.find((x) => x.id === b.army);
        if (!a) {
          // raised this season, or a column that has already gone home: the rules may no longer list it
          const now = w!.armies.find((x) => x.id === b.army);
          a = now ? { ...now } : { id: b.army, side: 'crown', name: 'Regulars', leader: '', leaderId: null, men: 0, at: b.from, to: null, drill: 0, spirit: 0, guns: 0, dug: false, seen: true };
          snap.armies.push(a);
        }
        looked.push(b.from, b.to);
        map.march(a, b.from, b.to, slide);
      } else if (b.kind === 'ride') {
        looked.push(b.to);
        map.ride({ ...w!.people[b.person], at: snap.at[b.person] ?? null }, b.to, slide);
      } else if (b.kind !== 'stores' && b.town) {
        looked.push(b.town);
        map.flash(b.town);
        // the building goes up as the line is read
        if (b.kind === 'built') snap.towns[b.town].built = [...w!.towns[b.town].built];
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
    const turned = play.from !== w.season.n;
    play = null; beat = null;
    caption.classList.remove('sum');
    save();
    render();
    map.settle();
    map.opening(true);
    if (turned) turnMedal();
    if (w.phase === 'playing') run(() => sim.go(w!));
  }

  function mapData(war: War): MapData {
    const s = play?.snap;
    return {
      towns: Object.values(war.towns).map((t) => ({ id: t.id, name: t.name, at: t.at, edge: t.edge, roads: t.roads,
        lean: s?.towns[t.id]?.lean ?? t.lean, held: s ? s.towns[t.id].held : t.held, built: s ? s.towns[t.id].built : t.built, route: s ? s.towns[t.id].route : t.route })),
      armies: s ? s.armies : war.armies.filter((a) => a.men > 0),
      season: (s?.season ?? war.season).name,
      year: (s?.season ?? war.season).year,
      regulars: war.war,
    };
  }

  let layerKey = '';
  let bars = { top: 148, bottom: 76, head: 90 };
  function render() {
    const war = titled || !w ? behind : w;
    const snap = play?.snap;
    const stores = snap?.stores ?? war.stores;
    const season = snap?.season ?? war.season;
    setText(men.b, num(snap?.men ?? ourMen(war)));
    setText(powder.b, num(stores.powder));
    setText(coin.b, num(stores.coin));
    const ours = Object.values(war.towns).filter((t) => (snap?.towns[t.id]?.lean ?? t.lean) >= 34).length;
    setText(townsN.b, `${ours} of ${Object.keys(war.towns).length}`);
    setText(seaName, season.name);
    setText(seaYear, String(season.year));
    medal.setAttribute('aria-label', `${season.name} ${season.year}. Your war so far`);
    if (shownSeason !== season.n) { shownSeason = season.n; root.dataset.season = season.name.toLowerCase(); }

    const playing = !!play && !titled;
    const orders = !titled && !playing && war.phase === 'orders';
    top.hidden = titled;
    goal.hidden = !orders || !!open;
    foot.hidden = !orders || !!open;
    playbar.hidden = !playing;
    root.dataset.phase = titled ? 'title' : playing ? 'playing' : war.phase;
    if (orders) {
      setText(goalText, sim.hint(war)?.text ?? 'Nothing more to order. Play the season.');
      const can = Object.values(war.people).filter((p) => p.side === 'us' && p.here && p.alive && !p.spent).length;
      setText(peopleNote, `${can} can act`);
      const left = war.ordersMax - war.orders.length;
      setText(playNote, `${left} ${left === 1 ? 'order' : 'orders'} left`);
      givenKey.hidden = !war.orders.length;
      givenKey.replaceChildren(h('span', {}, 'Orders'), h('small', {}, `${war.orders.length} given`));
    }

    map.set(mapData(war));
    map.light(open && 'town' in open ? open.town : null);
    if (!titled) {
      // measured with every bar whole, whatever is showing, so the opening view is the same every time
      const was = [goal.hidden, foot.hidden];
      goal.hidden = foot.hidden = false;
      const head = top.offsetTop + goal.offsetTop;
      if (top.offsetHeight) bars = { head, top: head + goal.offsetHeight, bottom: root.clientHeight - foot.offsetTop - keys.offsetTop };
      [goal.hidden, foot.hidden] = was;
    }
    map.setFree(titled ? 0 : bars.top, titled ? 0 : bars.bottom, titled ? 0 : bars.head);
    renderLayer(war, playing);
  }

  function renderLayer(war: War, playing: boolean) {
    let el: HTMLElement | null = null;
    let key = '';
    if (titled) {
      key = 'title';
      el = titleCard({ saved: !!read(), carry, start: newGame });
    } else if (playing) {
      key = '';
    } else if (war.phase === 'news' && war.news[0]) {
      const n = war.news[0];
      key = `news ${n.id}`;
      el = newsCard({
        news: n, season: war.season, by: n.by ? war.people[n.by] : null, rumour: war.rumour,
        choose: (c) => { if (ask(sim.answer(war, c))) { save(); render(); map.opening(true); } },
      });
    } else if (war.phase === 'battle' && war.battle) {
      key = `battle ${war.battle.town}`;
      const battle = war.battle;
      // the one field lasts the whole battle: its fallen stay where they fell
      if (!field || field.key !== key) {
        field?.f.dispose();
        const coat = war.season.year >= 1775 && war.season.name !== 'Spring' ? 'continental' : 'minuteman';
        field = { key, f: createField(battle, coat, war.season.name) };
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
      el = townSheet({
        town: war.towns[o.town], choices: sim.choices(war, o.town), people: war.people, lit: o.lit, rumour: war.rumour, hinted: o.hinted,
        select: (k) => { o.lit = k; render(); },
        person: (id) => openPerson(o.town, id, null),
        refused: toast, back: close, give,
      });
    } else if (open?.kind === 'person') {
      const o = open;
      key = `person ${o.town} ${o.person}`;
      el = personSheet({
        town: war.towns[o.town], who: war.people[o.person], lit: o.lit,
        terms: sim.choices(war, o.town).filter((c) => c.person === o.person),
        select: (k) => { o.lit = k; render(); },
        refused: toast, back: () => openTown(o.town, null), give,
      });
    } else if (open?.kind === 'people') {
      const o = open;
      key = 'people';
      el = peopleSheet({
        people: Object.values(war.people), towns: war.towns, expanded: o.expanded,
        options: (p) => (Object.keys(war.towns) as TownId[]).flatMap((t) => sim.choices(war, t).filter((c: Choice) => c.person === p.id)),
        open: (town, person) => openPerson(town, person, null),
        expand: (id) => { o.expanded = id; render(); },
        refused: toast, back: close,
      });
    } else if (open?.kind === 'orders') {
      key = 'orders';
      el = ordersSheet(war.orders, war.ordersMax, (k) => { if (ask(sim.undo(war, k))) { save(); if (!war.orders.length) open = null; render(); } }, close);
    } else if (open?.kind === 'war') {
      key = 'war';
      el = warSheet({ rumour: war.rumour, chronicle: war.chronicle, back: close, title: toTitle });
    }
    // the same panel again keeps its place in the list and does not slide in twice
    const same = key === layerKey;
    const scrolls = same ? [...layer.querySelectorAll('.w-list, .w-scroll')].map((n) => n.scrollTop) : [];
    layerKey = key;
    if (el && same) el.classList.add('still');
    layer.replaceChildren(...(el ? [el] : []));
    layer.querySelectorAll('.w-list, .w-scroll').forEach((n, i) => { n.scrollTop = scrolls[i] ?? 0; });
    const told = layer.querySelector('.w-told');
    if (told) told.scrollTop = told.scrollHeight;
    if (el && !same) layer.querySelector<HTMLElement>('.w-opt.lit')?.scrollIntoView({ block: 'nearest' });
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
