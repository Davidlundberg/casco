/** The screens of the 1774 slice: pick a piece, pick a place. The rules decide; this only shows and asks. */
import { btn, h } from '../../ui/dom';
import { storeIcon } from '../../war/ui/art';
import { loadPaint, put, sheet as canvas, shade, sprite } from '../../war/ui/paint';
import type { Beat, Force, Game, Intent, LeaderId, Option, PlaceId, Preview, Sim } from '../types';
import { createMap, type MapData, type MapPiece } from './map';
import { forceLine, goalOf, goes, intentLabel, isLeader, isWarrant, LEADERS, namesList, num, shortName, supportWords } from './words';

const SAVE_KEY = 'casco.roads.v1';
const WINTER = /^(December|January|February)/;
const SPRING = /^(March|April)/;
/** the longest the month's film runs before it is shortened evenly, and the shortest any step of it may be */
const FILM_MS = 5400, STEP_MS = 450;

type Sheet =
  | { kind: 'place'; id: PlaceId }
  | { kind: 'goal'; first?: boolean }
  | { kind: 'arrow'; key: string }
  | { kind: 'fight'; option: Option; preview: Preview };
/** what the map shows: the game itself, or, while a turn plays, the board as it was being brought up to date */
type Move = Extract<Beat, { kind: 'move' }>;
type Board = Pick<Game, 'places' | 'leaders' | 'forces' | 'intents' | 'month' | 'year' | 'turnsLeft' | 'goal'>;
interface Film { board: Board; intents: Game['intents']; caption: string; timers: number[] }
/** one moment of the film: everyone who walks at once, or one line; `quiet` takes a piece off with no words */
interface Step { beats: Beat[]; quiet?: boolean }
const sails = (b: Beat) => b.kind === 'word' && /\bsails?\b|by sea/i.test(b.text);

export function createApp(root: HTMLElement, sim: Sim, opts: { seed?: number } = {}) {
  let g: Game | null = null;
  let screen: 'title' | 'play' = 'title';
  let held: string | null = null;
  let open: Sheet | null = null;
  let news = false;
  let film: Film | null = null;
  let lit: PlaceId[] = [];
  /** the keg switch: the company in hand takes its powder where it is sent */
  let carry = false;
  let speed = 1;
  let toastTimer = 0;
  let layerKey = '';
  /** when the card or sheet on top last changed: a tap meant for the one before it is let pass */
  let shownAt = 0;
  const settled = (ms = 400) => performance.now() - shownAt >= ms;
  /** the title is asking how hard the new game should be */
  let picking = false;
  /** the bottom keys of cards */
  const cardKey = (label: string, act: () => void, attrs: Record<string, string | boolean>) => btn(label, () => { if (settled()) act(); }, attrs);

  const map = createMap({ place: tapPlace, piece: tapPiece, arrow: (key) => { if (live()) { open = { kind: 'arrow', key }; render(); } }, empty: tapEmpty });
  const top = h('div', { class: 'r-top' });
  const foot = h('div', { class: 'r-foot' });
  const layer = h('div', { class: 'r-layer' });
  const toast = h('div', { class: 'r-toast linen', role: 'status' });
  root.append(map.el, top, foot, layer, toast);
  // the map is drawn for a phone held upright
  root.ownerDocument.body.append(h('div', { class: 'r-turn linen' }, h('p', {}, 'Turn your phone upright')));

  const live = () => !!g && screen === 'play' && g.phase === 'orders' && !news && !film;

  // ---------- saving ----------
  function save() {
    if (!g) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ g: sim.save(g), news })); } catch { /* private mode: play on */ }
  }
  function saved(): { g: Game; news: boolean } | null {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as { g: string; news: boolean } | null;
      const game = s && sim.load(s.g);
      return game ? { g: game, news: !!s!.news } : null;
    } catch { return null; }
  }

  function say(text: string) {
    toast.textContent = text;
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('on'), 3200);
  }

  // ---------- what the taps do ----------
  const ours = () => (g?.forces ?? []).filter((f) => f.side === 'us' && f.men > 0);
  const force = (id: string) => g!.forces.find((f) => f.id === id);
  const orderOf = (piece: string) => g?.orders.find((o) => o.piece === piece) ?? null;
  const optionOf = (piece: string, key: string) => sim.options(g!, piece).find((o) => o.key === key) ?? null;

  /** carrying the powder is offered only to a company that stands on a store */
  const carries = (piece: string) => sim.options(g!, piece).filter((o) => o.key.startsWith('carry:'));
  /** where the piece in hand can be sent, as the keg switch stands */
  const movesOf = (piece: string) => sim.options(g!, piece).filter((o) => o.kind === 'move' && o.key.startsWith('carry:') === carry);
  /** the places a piece passes on its way, keeping off towns the regulars hold as the rules do */
  function wayTo(piece: string, to: PlaceId): PlaceId[] {
    const from = isLeader(piece) ? g!.leaders[piece].at : force(piece)!.at;
    const shut = (p: PlaceId) => (p === 'boston' ? !isLeader(piece) : g!.forces.some((f) => f.side === 'crown' && f.at === p));
    const back = new Map<PlaceId, PlaceId>();
    const queue: PlaceId[] = [from];
    for (let i = 0; i < queue.length; i++) {
      for (const next of g!.places[queue[i]!].roads) {
        if (next === from || back.has(next) || (next !== to && shut(next))) continue;
        back.set(next, queue[i]!);
        queue.push(next);
      }
    }
    if (!back.has(to)) return [from, to];
    const way = [to];
    while (way[0] !== from) way.unshift(back.get(way[0]!)!);
    return way;
  }
  function pick(piece: string) {
    if (isLeader(piece) && g!.leaders[piece].held) { say(`${g!.leaders[piece].name} is held by the Crown.`); return; }
    held = held === piece ? null : piece;
    carry = false;
    open = null; lit = [];
    render();
  }
  function tapPiece(id: string) {
    if (!live()) return;
    if (isLeader(id) || force(id)?.side === 'us') { pick(id); return; }
    const f = force(id);
    if (!f) return;
    // a tap on the men standing at a place we can go to is a tap on the place
    if (held && movesOf(held).some((o) => o.place === f.at)) { tapPlace(f.at); return; }
    held = null; lit = []; open = { kind: 'place', id: f.at };
    render();
  }
  function tapPlace(id: PlaceId) {
    if (!live()) return;
    lit = [];
    if (held) {
      const moves = movesOf(held).filter((o) => o.place === id);
      const can = moves.find((o) => !o.blocked);
      if (can) { choose(can); return; }
      if (moves.length) { say(moves[0]!.blocked!); return; }
      const at = isLeader(held) ? g!.leaders[held].at : force(held)?.at;
      if (carry && at !== id) { say('The powder can only go one road at a time.'); return; }
      held = null;
      if (at === id) { open = null; render(); return; }
    }
    open = { kind: 'place', id };
    render();
  }
  function tapEmpty() {
    if (!live()) return;
    held = null; open = null; lit = [];
    render();
  }
  function choose(o: Option) {
    // a march into the way of the regulars is weighed like a strike
    const into = o.kind === 'move' && !o.fight && !isLeader(o.piece) && g!.intents.some((i) => goes(i) && i.path.includes(o.place));
    const preview = o.fight || into ? sim.preview(g!, o.place, [o.piece]) : null;
    if (preview && (o.fight || preview.ours > 0)) { open = { kind: 'fight', option: o, preview }; render(); return; }
    give(o);
  }
  /** where a coming march first meets men of ours: the key, the arrow and the places all say the same */
  function meeting(i: Intent): { at: PlaceId; p: Preview } | null {
    if (!goes(i)) return null;
    for (const at of i.path) {
      const p = sim.preview(g!, at, []);
      if (p?.ours) return { at, p };
    }
    return null;
  }
  const outlook = (p: Preview) => `${p.verdict.charAt(0).toLowerCase()}${p.verdict.slice(1).replace(/\.$/, '')}`;
  /** how many companies of ours would be at a place when the month ends, `extra` counted in */
  const companiesFor = (at: PlaceId, extra?: string) => ours().filter((f) => {
    if (f.id === extra) return true;
    const order = orderOf(f.id);
    const to = order ? optionOf(f.id, order.key) : null;
    return to?.kind === 'move' ? to.place === at : f.at === at;
  }).length;
  function give(o: Option) {
    const no = sim.give(g!, o.key);
    open = null;
    if (no) say(no);
    else { held = null; save(); }
    render();
  }
  function takeBack(piece: string) {
    sim.undo(g!, piece);
    held = null;
    save();
    render();
  }

  // ---------- the turn ----------
  function endMonth() {
    if (!live()) return;
    held = null; open = null; lit = [];
    const { places, leaders, forces, intents, month, year, turnsLeft, goal } = g!;
    const before: Board = structuredClone({ places, leaders, forces, intents, month, year, turnsLeft, goal });
    sim.play(g!);
    news = true;
    save();
    playFilm(before);
  }
  /** the story in the order it happened; those who walk with no line between them walk at once */
  function reel(beats: Beat[]): Step[] {
    const out: Step[] = [];
    let waves: Move[][] = [];
    const flush = () => { out.push(...waves.map((w) => ({ beats: w }))); waves = []; };
    for (const b of beats) {
      if (b.kind === 'move') {
        const k = waves.filter((w) => w.some((m) => m.piece === b.piece)).length;
        (waves[k] ??= []).push(b);
        continue;
      }
      // support and talk are left to the news card
      const shown = b.kind === 'fight' || b.kind === 'store' || b.kind === 'taken' || sails(b);
      if (!shown && !(b.kind === 'word' && b.gone)) continue;
      flush();
      out.push({ beats: [b], quiet: !shown });
    }
    flush();
    return out;
  }
  /** how many set out: what the story says, else what was forecast, else who is left and who fell */
  function menOf(m: Move): number {
    if (m.men) return m.men;
    const told = film!.intents.find((i) => i.force === m.piece) ?? film!.intents.find((i) => i.force === 'new' && i.path.includes(m.to));
    if (told?.men) return told.men;
    const left = g!.forces.find((x) => x.id === m.piece)?.men ?? 0;
    return left + g!.beats.reduce((n, b) => (b.kind === 'fight' && !b.won ? n : b.kind === 'fight' && b.place === m.to ? n + b.theirLoss : n), 0);
  }
  /** men who have marched into Boston are part of the garrison from the next line on */
  const arriveHome = (board: Board) => { board.forces = board.forces.filter((f) => f.side === 'us' || f.role === 'garrison' || f.at !== 'boston'); };
  function march(board: Board, moves: Move[], ms: number) {
    arriveHome(board);
    for (const m of moves) {
      if (isLeader(m.piece)) { board.leaders[m.piece].at = m.to; continue; }
      let f = board.forces.find((x) => x.id === m.piece);
      if (!f) {
        // a column or post that did not exist when the month began sets out from where the story says
        const fresh = g!.forces.find((x) => x.id === m.piece);
        f = { ...(fresh ?? { id: m.piece, side: 'crown', name: 'The regulars', leader: '', training: 0, tired: false, supplied: true, role: 'column' }), at: m.from, men: menOf(m) };
        board.forces.push(f);
        render();
      } else if (m.men) f.men = m.men;
      f.at = m.to;
    }
    film!.caption = moves.length === 1 ? moves[0]!.text : 'Everyone moves at once.';
    render();
    for (const m of moves) map.travel(m.piece, m.from, m.to, ms);
  }
  function tell(board: Board, b: Beat, quiet: boolean) {
    arriveHome(board);
    if (!quiet) film!.caption = b.text;
    if (b.kind === 'store') for (const p of Object.values(board.places)) p.store = g!.places[p.id].store;
    if (b.kind === 'taken') board.leaders[b.leader].held = true;
    if (b.kind === 'word' && b.gone) board.forces = board.forces.filter((f) => f.id !== b.gone);
    if (b.kind === 'fight') {
      for (const f of board.forces) {
        if (f.at !== b.place || f.role === 'garrison') continue;
        const now = g!.forces.find((x) => x.id === f.id);
        // one that leaves later in the story stands until the line that says so
        const leaves = g!.beats.slice(g!.beats.indexOf(b) + 1).some((x) => x.kind === 'word' && x.gone === f.id);
        f.men = now?.men ?? (leaves ? Math.max(1, f.men - (f.side === 'crown' ? b.theirLoss : 0)) : 0);
      }
    }
    render();
    if ('place' in b && b.place && !quiet) map.flash(b.place);
  }
  function playFilm(board: Board) {
    const intents = board.intents;
    board.intents = [];
    film = { board, intents, caption: 'The month goes by.', timers: [] };
    const steps = reel(g!.beats);
    const want = steps.map((s) => (s.quiet ? 0 : s.beats[0]!.kind === 'move' ? 900 : s.beats[0]!.kind === 'fight' ? 1200 : 700));
    // the whole film is a few seconds, however much happened
    const shorten = Math.min(1, FILM_MS / Math.max(1, want.reduce<number>((n, ms) => n + ms, 0)));
    render();
    let t = 250;
    steps.forEach((step, n) => {
      const ms = want[n] ? Math.max(STEP_MS, want[n]! * shorten) : 0;
      film!.timers.push(window.setTimeout(() => {
        const first = step.beats[0]!;
        if (first.kind === 'move') march(board, step.beats as Move[], Math.min(850, ms - 60) / speed);
        else tell(board, first, !!step.quiet);
      }, t / speed));
      t += ms;
    });
    film.timers.push(window.setTimeout(endFilm, (t + (steps.length ? 250 : 700)) / speed));
  }
  function endFilm() {
    if (!film) return;
    for (const t of film.timers) clearTimeout(t);
    film = null;
    map.settle();
    render();
  }

  // ---------- the map ----------
  function mapData(board: Board): MapData {
    const inHand = live() && held ? held : null;
    const orders = film ? [] : g!.orders;
    const pieces: MapPiece[] = [];
    for (const f of board.forces) {
      if (f.men <= 0) continue;
      const kind = f.side === 'us' ? 'company' : f.role === 'garrison' ? 'garrison' : 'crown';
      pieces.push({ id: f.id, kind, at: f.at, name: f.side === 'us' ? shortName(f.leader) : f.name, men: f.men, tick: orders.some((o) => o.piece === f.id), picked: held === f.id });
    }
    for (const id of LEADERS) {
      const l = board.leaders[id];
      if (!l.held) pieces.push({ id, kind: 'leader', at: l.at, name: l.name, men: 0, tick: orders.some((o) => o.piece === id), picked: held === id });
    }
    const lines: MapData['lines'] = [];
    for (const o of orders) {
      const opt = optionOf(o.piece, o.key);
      if (opt?.kind === 'move') lines.push({ piece: o.piece, path: wayTo(o.piece, opt.place) });
    }
    // a strike being weighed lights its road before it is ordered
    if (open?.kind === 'fight') lines.push({ piece: open.option.piece, path: wayTo(open.option.piece, open.option.place) });
    const targets = inHand ? movesOf(inHand).filter((o) => !o.blocked) : [];
    const quiet = !film && g!.phase === 'orders';
    const arrows: MapData['arrows'] = board.intents.map((i, n) => ({ key: `i${n}`, path: !goes(i) ? [i.from] : i.bySea ? [i.from, goalOf(i)] : [i.from, ...i.path.filter((p) => p !== i.from)], label: intentLabel(g!, i), sure: i.sure, bySea: i.bySea, text: i.text }));
    return {
      here: inHand ? (isLeader(inHand) ? g!.leaders[inHand].at : force(inHand)!.at) : null,
      places: Object.values(board.places),
      pieces,
      arrows: quiet ? arrows : [],
      lines,
      can: targets.map((o) => o.place),
      far: targets.filter((o) => o.far && force(o.piece)).map((o) => o.place),
      lit,
      season: WINTER.test(board.month) ? 'winter' : SPRING.test(board.month) ? 'summer' : 'autumn',
    };
  }

  // ---------- small parts ----------
  /** a militia man, for a company's plate */
  function figure(cls = 'r-fig') {
    const { c, g: ctx } = canvas(44, 48);
    c.className = cls;
    c.setAttribute('aria-hidden', 'true');
    let tries = 0;
    const draw = () => {
      const s = sprite('minuteman_1_0');
      // no more tries for a picture that has left the page, or one that never comes
      if (!s) { if (++tries < 40 && (tries < 2 || c.isConnected)) window.setTimeout(draw, 250); return; }
      shade(ctx, 22, 43, 10, 3.4);
      put(ctx, s, 22, 43, .78, false);
    };
    void loadPaint().then(draw);
    return c;
  }
  const portrait = (id: string, cls = 'r-face') => h('img', { class: cls, src: `./war/${id}.webp`, alt: '', draggable: 'false' });
  const faceOf = (piece: string) => (isLeader(piece) ? portrait(piece) : figure());
  const pips = (n: number) => h('span', { class: 'r-pips big', 'aria-hidden': 'true' }, ...[0, 1, 2].map((i) => h('i', { class: i < Math.abs(n) ? (n > 0 ? 'us' : 'crown') : '' })));
  const closeKey = () => btn('\u2715', () => { open = null; render(); }, { class: 'r-close iron', 'aria-label': 'Close' });

  // ---------- the bars ----------
  function renderTop() {
    const when = film?.board ?? g!;
    const goal = when.goal;
    const left = !when.turnsLeft ? 'The end' : when.turnsLeft === 1 ? '1 month left' : `${when.turnsLeft} months left`;
    top.replaceChildren(h('button', { type: 'button', class: 'r-goal wood nailed', onclick: () => { if (live()) { open = open?.kind === 'goal' ? null : { kind: 'goal' }; held = null; render(); } } },
      h('span', { class: 'r-goalrow' }, h('b', { class: 'r-date' }, `${when.month.replace(/ \d{4}$/, '')} ${when.year}`), h('span', { class: 'r-left' }, left)),
      h('span', { class: 'r-goaltitle' }, goal.title),
      h('span', { class: 'r-now' }, goal.now),
      h('i', { class: 'r-chevron', 'aria-hidden': 'true' })));
    // where things stand stays on one row
    const now = top.querySelector<HTMLElement>('.r-now')!;
    for (let size = 13; size >= 12 && now.scrollWidth > now.clientWidth; size -= .5) now.style.setProperty('font-size', `${size}px`);
  }

  function forecast(): string {
    const quiet = g!.intents.length ? '' : 'No word of any march. ';
    // of all that is coming, the line names the worst: a place with nobody on it before a fight, a bad fight before a good one
    let worst = null as { bad: number; text: string } | null;
    const weigh = (one: { bad: number; text: string }) => { if (!worst || one.bad > worst.bad) worst = one; };
    for (const i of g!.intents) {
      if (!goes(i)) {
        if (!isWarrant(i)) continue;
        // whoever is still in the city, and not ordered out of it, can be taken
        const left = LEADERS.filter((id) => !g!.leaders[id].held && g!.leaders[id].at === 'boston' && !g!.orders.some((o) => o.piece === id && optionOf(id, o.key)?.kind === 'move'));
        if (left.length) weigh({ bad: 2.5, text: `${namesList(left.map((id) => shortName(g!.leaders[id].name)))} could be arrested in Boston` });
        continue;
      }
      const to = goalOf(i), place = g!.places[to];
      const mine = ours().some((f) => f.at === to) || g!.orders.some((o) => ours().some((f) => f.id === o.piece) && optionOf(o.piece, o.key)?.place === to);
      // the fight may come on the road, before they reach the place they march on
      const met = meeting(i);
      if (met) weigh({ bad: 1 - met.p.chance, text: `${g!.places[met.at].name}: ${outlook(met.p)}` });
      else if (!mine && (place.store || place.support > 0)) weigh({ bad: place.store ? 3 : 2, text: `Nobody stands in their way at ${place.name}` });
    }
    if (worst) return worst.text;
    const idle = sim.idle(g!).map((id) => shortName(isLeader(id) ? g!.leaders[id].name : force(id)?.leader ?? id));
    if (!idle.length) return `${quiet}Everyone has orders`;
    if (idle.length === LEADERS.length + ours().length) return `${quiet}Nobody has orders yet`;
    if (idle.length > 3) return `${quiet}${idle.length} still have no orders`;
    return `${quiet}${namesList(idle)} ${idle.length === 1 ? 'has' : 'have'} no orders`;
  }

  const dangerLine = (text: string) => h('small', { class: 'r-danger' }, h('i', { 'aria-hidden': 'true' }, '!'), h('span', {}, text));

  function plate(id: string, name: string, at: PlaceId | null) {
    const sent = !!orderOf(id);
    return h('button', { type: 'button', class: `r-plate wood${at ? '' : ' gone'}${sent ? ' sent' : ''}`, 'data-plate': id, 'aria-label': `${name}, ${at ? g!.places[at].name : 'held by the Crown'}${sent ? ', has orders' : ''}`, onclick: () => tapPiece(id) },
      faceOf(id), h('b', {}, shortName(name)), h('small', {}, at ? g!.places[at].name : 'Held'),
      sent ? h('i', { class: 'r-tick', 'aria-hidden': 'true' }, '\u2713') : null);
  }

  function renderFoot() {
    if (held) { foot.replaceChildren(dock(held)); return; }
    const plates = [
      ...LEADERS.map((id: LeaderId) => plate(id, g!.leaders[id].name, g!.leaders[id].held ? null : g!.leaders[id].at)),
      ...ours().map((f) => plate(f.id, f.leader, f.at)),
    ];
    foot.replaceChildren(
      h('div', { class: 'r-plates' }, ...plates),
      h('button', { type: 'button', class: `r-end ${sim.idle(g!).length ? 'wood waiting' : 'brass ready'}`, 'data-end': true, onclick: endMonth }, h('b', {}, 'End the month'),
        g!.goal.danger ? dangerLine(g!.goal.danger) : h('small', {}, forecast())),
      ...(g!.turn === 0 ? [h('p', { class: 'r-teach' }, 'Tap a piece, then tap where it should go.')] : []),
    );
  }

  function dock(piece: string) {
    const leader = isLeader(piece) ? g!.leaders[piece] : null;
    const f = leader ? null : force(piece)!;
    const order = orderOf(piece);
    const where = g!.places[leader ? leader.at : f!.at].name;
    const line = leader ? `At ${where}. ${leader.gift}` : `At ${where}. ${forceLine(f!)}`;
    const stores = leader || order ? [] : carries(piece);
    const keg = stores.length
      ? h('button', { type: 'button', class: `r-keg ${carry ? 'brass on' : 'iron'}`, 'data-carry': true, role: 'switch', 'aria-checked': String(carry), onclick: () => { carry = !carry; render(); } },
        storeIcon('powder', 'r-mk'), h('span', {}, 'Take the powder along'), h('i', { 'aria-hidden': 'true' }))
      : null;
    const head = h('header', {}, keg ? null : faceOf(piece),
      h('h2', {}, leader ? leader.name : f!.name, h('small', {}, order ? `Ordered: ${order.title}` : line)),
      keg,
      btn('\u2715', () => { held = null; render(); }, { class: 'r-close iron', 'aria-label': 'Put down' }));
    if (order) {
      return h('section', { class: 'r-dock wood' }, head,
        h('div', { class: 'r-acts' }, btn([h('b', {}, 'Take it back')], () => takeBack(piece), { class: 'r-act brass', 'data-undo': true })));
    }
    const acts = sim.options(g!, piece).filter((o) => o.kind === 'act').slice(0, 3);
    return h('section', { class: 'r-dock wood' }, head, h('div', { class: 'r-acts' },
      ...acts.map((o) => {
        const key = btn([h('b', {}, o.title), h('small', {}, o.blocked ?? o.does)], () => (o.blocked ? say(o.blocked) : choose(o)),
          { class: `r-act ${o.blocked ? 'iron blocked' : 'brass'}`, 'data-key': o.key, 'aria-disabled': o.blocked ? 'true' : null });
        key.style.setProperty('flex-grow', String(Math.max(34, (o.blocked ?? o.does).length)));
        return key;
      }),
      ...(acts.length ? [] : [h('p', { class: 'r-none' }, 'Nothing to do here but travel.')])));
  }

  // ---------- sheets and cards ----------
  /** what each side is worth once everything is counted, on one scale, so the verdict follows from what is seen */
  function strengthBars([mine, theirs]: [number, number]) {
    const most = Math.max(mine, theirs, 1);
    const row = (who: string, n: number, cls: string) => {
      const fill = h('i');
      fill.style.setProperty('width', `${Math.round((100 * n) / most)}%`);
      return h('div', { class: `r-worth ${cls}` }, h('b', {}, who), h('span', { class: 'r-bar' }, fill), h('small', {}, `Worth ${num(n)} in this fight`));
    };
    return h('div', { class: 'r-strength' }, row('You', mine, 'us'), row('Them', theirs, 'them'));
  }
  function fightBody(p: Preview, companies: number) {
    const range = ([a, b]: [number, number]) => (a === b ? num(a) : `${num(a)} to ${num(b)}`);
    const list = (title: string, items: string[], cls: string) => h('div', { class: cls }, h('h4', {}, title), h('ul', {}, ...(items.length ? items : ['Nothing']).map((t) => h('li', {}, t))));
    return h('div', { class: 'r-fight' },
      h('p', { class: 'r-sides' }, `You ${num(p.ours)}, them ${num(p.theirs)}.`),
      p.strength ? strengthBars(p.strength) : null,
      h('p', { class: `r-verdict ${p.chance >= .75 ? 'good' : p.chance >= .4 ? 'even' : 'bad'}` }, p.verdict),
      h('p', {}, !companies && !p.ourLoss[1] ? `They lose ${range(p.theirLoss)}.`
        : `${companies > 1 ? 'Your companies lose' : 'Your company loses'} ${range(p.ourLoss)} men. They lose ${range(p.theirLoss)}.`),
      h('p', {}, p.after),
      h('div', { class: 'r-forlists' }, list('For you', p.for, 'r-for'), list('Against', p.against, 'r-against')),
      p.better ? h('p', { class: 'r-better' }, p.better) : null);
  }

  function placeSheet(id: PlaceId) {
    const t = g!.places[id];
    const men = g!.forces.filter((f) => f.at === id && f.men > 0);
    const people = LEADERS.filter((l) => !g!.leaders[l].held && g!.leaders[l].at === id).map((l) => g!.leaders[l].name);
    const coming = g!.intents.filter((i) => (goes(i) ? goalOf(i) === id : i.from === id));
    const passing = g!.intents.filter((i) => goes(i) && goalOf(i) !== id && i.path.includes(id));
    const threat = men.some((f) => f.side === 'crown' && f.role !== 'garrison') || coming.some(goes) || passing.length > 0;
    const preview = threat ? sim.preview(g!, id, []) : null;
    // a march that is met before it gets here
    const before = [...coming, ...passing].map((i) => ({ i, met: meeting(i) }))
      .find((x) => x.met && x.met.at !== id && x.i.path.indexOf(x.met.at) < x.i.path.indexOf(id))?.met ?? null;
    const own = companiesFor(id);
    const show = !!preview?.ours && !(before && !own);
    const facts = [
      t.store ? h('p', { class: 'r-fact' }, storeIcon('powder', 'r-mk'), ' A powder store stands here.') : null,
      t.committee ? h('p', { class: 'r-fact' }, 'A committee sits here.') : null,
      t.works ? h('p', { class: 'r-fact' }, `Earthworks, ${t.works} of 2.`) : null,
      t.port ? h('p', { class: 'r-fact' }, 'A port: the regulars can come by sea.') : null,
    ];
    return [
      h('h2', {}, t.name),
      h('p', { class: 'r-support' }, pips(t.support), ` ${supportWords(t.support)}`),
      id === 'boston' ? h('p', { class: 'r-big' }, 'Boston is too strong to storm.') : null,
      id === 'boston' ? h('p', {}, 'The garrison holds the town behind its lines and never leaves it. Our people can still slip in and out.') : null,
      ...facts,
      ...men.map((f: Force) => h('p', { class: `r-men ${f.side}` }, h('b', {}, f.name), `: ${forceLine(f)}`)),
      people.length ? h('p', { class: 'r-men' }, h('b', {}, namesList(people)), people.length === 1 ? ' is here.' : ' are here.') : null,
      ...coming.map((i) => h('div', { class: 'r-coming' }, h('p', {}, h('b', {}, i.text), i.sure ? '' : ' Most likely.'), h('p', { class: 'r-why' }, i.why))),
      ...passing.map((i) => h('div', { class: 'r-coming' }, h('p', {}, h('b', {}, `${i.men ? `${num(i.men)} regulars` : 'Regulars'} pass here on the way to ${g!.places[goalOf(i)].name}.`), i.sure ? '' : ' Most likely.'))),
      show || (preview && !before) ? h('h3', {}, 'If it comes to a fight') : null,
      show ? fightBody(preview!, own) : null,
      !show && threat ? h('p', {}, before ? `They must first pass ${g!.places[before.at].name}: ${outlook(before.p)} there.` : 'None of your men are there or ordered there.') : null,
    ];
  }

  function sheetBody(s: Sheet): HTMLElement {
    const panel = (...kids: (Node | null)[]) => h('section', { class: 'r-sheet linen' }, closeKey(), h('div', { class: 'r-scroll' }, ...kids));
    if (s.kind === 'place') return panel(...placeSheet(s.id));
    if (s.kind === 'goal') {
      return panel(h('h2', {}, s.first ? 'How to win' : g!.goal.title),
        s.first ? h('p', { class: 'r-big' }, g!.goal.title) : null,
        g!.goal.danger ? h('p', { class: 'r-peril' }, g!.goal.danger) : null,
        ...g!.goal.needs.map((n) => h('button', { type: 'button', class: `r-need wood${n.done ? ' done' : ''}`, onclick: () => { lit = n.places; open = null; render(); } },
          h('i', { 'aria-hidden': 'true' }, n.done ? '\u2713' : ''), h('span', {}, n.text))),
        h('p', { class: 'r-lose' }, 'You lose if two of your three leaders are taken, or both companies are broken.'),
        s.first ? cardKey('Got it', () => { open = null; render(); }, { class: 'key brass', 'data-got': true })
          : btn('Title screen', () => { screen = 'title'; picking = false; open = null; render(); }, { class: 'key iron' }));
    }
    if (s.kind === 'arrow') {
      const i = g!.intents[Number(s.key.slice(1))]!;
      const met = meeting(i);
      return panel(h('h2', {}, 'The Crown this month'), h('p', { class: 'r-big' }, i.text), h('p', { class: 'r-why' }, i.why),
        h('p', {}, i.sure ? 'This is confirmed.' : 'This is most likely. The Crown may yet change its mind.'),
        met ? h('p', { class: 'r-big' }, `They meet your men at ${g!.places[met.at].name}: ${outlook(met.p)}.`) : null,
        met ? btn('Look at the fight', () => { open = { kind: 'place', id: met.at }; render(); }, { class: 'key brass', 'data-look': true }) : null);
    }
    const { option, preview } = s;
    const at = g!.places[option.place].name;
    return h('div', { class: 'r-scrim' }, h('section', { class: 'r-card linen r-strike' },
      h('h1', {}, option.fight ? `A fight at ${at}` : `The regulars are coming to ${at}`),
      h('div', { class: 'r-scroll' }, fightBody(preview, companiesFor(option.place, option.piece)), option.far ? h('p', { class: 'r-why' }, 'Two roads in one month: the men arrive tired.') : null),
      h('div', { class: 'r-btns' }, cardKey('Not now', () => { open = null; render(); }, { class: 'key iron', 'data-no': true }),
        cardKey(option.fight ? 'Strike' : 'March', () => give(option), { class: 'key brass', [option.fight ? 'data-strike' : 'data-march']: true }))));
  }

  /** towns that moved the same way for the same reason share one line */
  function gathered(beats: Beat[]): Beat[] {
    const same = new Map<string, { names: string[]; rest: string; at: number }>();
    const out: Beat[] = [];
    for (const b of beats) {
      const name = b.kind === 'support' ? g!.places[b.place].name : '';
      if (b.kind !== 'support' || !b.text.startsWith(`${name} `)) { out.push(b); continue; }
      const rest = b.text.slice(name.length + 1);
      const had = same.get(rest);
      if (!had) { same.set(rest, { names: [name], rest, at: out.length }); out.push(b); continue; }
      had.names.push(name);
      const many = had.rest.replace(/^comes /, 'come ').replace(/^leans /, 'lean ').replace(/^cools/, 'cool').replace(/^warms /, 'warm ').replace(/^is /, 'are ').replace(/\bbut is\b/, 'but are');
      out[had.at] = { ...b, text: `${namesList(had.names)} ${many}` };
    }
    return out;
  }
  function newsCard() {
    const list = gathered(g!.beats).map((b) => {
      // what matters stands out: fights, arrests and powder lost, each marked won or lost
      const good = b.kind === 'fight' ? b.won : b.kind === 'taken' || (b.kind === 'store' && !g!.places[b.place].store) ? false : null;
      return h('li', { class: `${b.kind}${good === null ? ' minor' : good ? ' major good' : ' major bad'}` },
        good === null ? null : h('i', { role: 'img', 'aria-label': good ? 'Won' : 'Lost' }, good ? '\u2713' : '\u2715'),
        h('div', {}, h('p', {}, b.text), b.kind === 'fight' ? h('p', { class: 'r-why' }, b.why) : null));
    });
    return h('div', { class: 'r-scrim' }, h('section', { class: 'r-card linen r-news' },
      h('h1', {}, 'What happened'),
      h('div', { class: 'r-scroll' }, list.length ? h('ul', {}, ...list) : h('p', {}, 'A quiet month.')),
      cardKey('Go on', () => { news = false; save(); render(); }, { class: 'key brass', 'data-goon': true })));
  }
  function readCard() {
    return h('div', { class: 'r-scrim' }, h('section', { class: 'r-card linen r-story' },
      h('h1', {}, g!.card!.title),
      h('div', { class: 'r-scroll' }, h('p', {}, g!.card!.text)),
      cardKey('Go on', () => {
        sim.read(g!);
        // the first thing in a new game is what it takes to win it
        if (g!.turn === 0) open = { kind: 'goal', first: true };
        save(); render();
      }, { class: 'key brass', 'data-goon': true })));
  }
  function endingCard() {
    const e = g!.ending!;
    return h('div', { class: 'r-scrim' }, h('section', { class: `r-card linen r-ending ${e.id}` },
      e.result ? h('p', { class: 'r-result' }, e.result) : null,
      h('h1', {}, e.title),
      h('div', { class: 'r-scroll' },
        h('p', {}, e.text),
        h('h2', {}, 'What you did'), h('p', {}, e.you),
        h('h2', {}, 'What really happened'), h('p', {}, e.history),
        g!.story.length ? h('h2', {}, 'Month by month') : null,
        g!.story.length ? h('ul', {}, ...g!.story.map((s) => h('li', {}, s))) : null),
      cardKey('Play again', () => { drop(); render(); }, { class: 'key brass', 'data-again': true })));
  }

  /** forget the game, in storage and in memory, so that nothing writes it back */
  function drop() {
    g = null; news = false; screen = 'title'; picking = false; held = null; open = null; lit = [];
    try { localStorage.removeItem(SAVE_KEY); } catch { /* private mode */ }
  }
  function resume(s: { g: Game; news: boolean }) {
    try {
      // a damaged save is not shown as a map with no way on
      if ((s.g.phase === 'card' && !s.g.card) || (s.g.phase === 'end' && !s.g.ending)) throw new Error('damaged save');
      g = s.g; news = s.news; screen = 'play'; held = null; open = null; lit = [];
      render(); map.home();
    } catch {
      drop(); render();
    }
  }
  function titleCard() {
    // where storage is refused the game is still in memory
    const s = saved() ?? (g ? { g, news } : null);
    const start = (level: Game['level']) => {
      g = sim.create(opts.seed ?? (Math.random() * 2 ** 31) | 0, level);
      screen = 'play'; news = false; held = null; open = null; lit = [];
      save(); render(); map.home();
    };
    const levels = h('div', { class: 'r-levels' }, ...(['easy', 'fair', 'hard'] as const).map((l) => btn(l === 'easy' ? 'Easy' : l === 'fair' ? 'Fair' : 'Hard', () => start(l), { class: `key ${l === 'fair' ? 'brass' : 'iron'}`, 'data-level': l })));
    const keys = !s ? [levels] : picking
      // Back stands where New game stood, so a second tap starts nothing
      ? [levels, btn('Back', () => { picking = false; render(); }, { class: 'key iron', 'data-back': true })]
      : [btn(s.g.ending ? 'See how it ended' : 'Continue', () => resume(s), { class: 'key brass', 'data-continue': true }),
        btn('New game', () => { picking = true; render(); }, { class: 'key iron', 'data-new': true })];
    return h('div', { class: 'r-title' },
      h('header', {}, h('h1', {}, 'Boston, 1774'), h('p', {}, 'A slice of the new game: move your people and your men.')),
      h('div', { class: 'r-titlebox wood nailed' }, ...keys, h('a', { class: 'r-old', href: './' }, 'Back to Boston, 1765')));
  }

  // ---------- putting it together ----------
  const phase = () => (screen === 'title' || !g ? 'title' : film ? 'film' : news ? 'news' : g.phase);

  function render() {
    const now = phase();
    root.dataset.phase = now;
    if (now !== 'orders') { held = null; open = null; }
    const playing = now !== 'title';
    top.hidden = !playing;
    foot.hidden = now !== 'orders';
    if (playing) { renderTop(); if (!foot.hidden) renderFoot(); }

    let el: HTMLElement | null = null, key: string = now;
    if (now === 'title') el = titleCard();
    else if (now === 'film') el = h('button', { type: 'button', class: 'r-skip', 'aria-label': `${film!.caption} Tap to skip.`, onclick: () => { if (settled(600)) endFilm(); } }, h('span', { class: 'r-caption linen' }, film!.caption, h('small', {}, 'Tap to skip')));
    else if (now === 'news') el = newsCard();
    else if (now === 'card' && g!.card) el = readCard();
    else if (now === 'end' && g!.ending) el = endingCard();
    else if (open) { el = sheetBody(open); key = `${now} ${JSON.stringify(open.kind === 'fight' ? open.option.key : open)}`; }
    // the same panel again does not slide in twice
    if (el && key === layerKey) el.classList.add('still');
    if (key !== layerKey) shownAt = performance.now();
    layerKey = key;
    layer.replaceChildren(...(el ? [el] : []));

    if (g) {
      map.set(mapData(film?.board ?? g));
      measureBars();
    } else {
      // the painting behind the title
      map.set(EMPTY);
      map.setFree(0, 0);
    }
  }
  function measureBars() {
    if (!g || screen === 'title') { map.setFree(0, 0); return; }
    const r = root.getBoundingClientRect();
    const head = top.getBoundingClientRect().bottom - r.top;
    // the foot is one height whatever it holds, so the map never jumps
    const low = parseFloat(getComputedStyle(root).getPropertyValue('--foot-h')) || 0;
    const sab = parseFloat(getComputedStyle(root).getPropertyValue('--sab')) || 0;
    map.setFree(Math.ceil(head), Math.ceil(low + sab));
  }

  const EMPTY: MapData = { places: [], pieces: [], arrows: [], lines: [], can: [], far: [], lit: [], here: null, season: 'autumn' };

  let last = 0;
  function frame(t: number) {
    requestAnimationFrame(frame);
    const dt = Math.min(100, last ? t - last : 16) * speed;
    last = t;
    map.frame(dt);
  }
  addEventListener('resize', () => { render(); map.home(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  render();
  void document.fonts?.ready.then(() => { render(); map.home(); });
  requestAnimationFrame(frame);

  return {
    get g() { return g; },
    sim,
    speed(n: number) { speed = n; },
  };
}
