/** The screens of The Cause: tap a piece, tap where it goes. The rules decide; this only shows and asks. */
import { h } from '../../ui/dom';
import { createFieldSlot } from './app-field';
import type { Game, PlaceId, Sim, SiteId } from '../types';
import { actsInHand, banner, currentAct, dock, pickBanner, picker, plates, type FootOn, type Hand as InHand } from './app-foot';
import { overlayFor, titleOver, type Over, type Sheet } from './app-over';
import { createTable } from './app-table';
import { topBoard } from './app-top';
import { drop, fresh, keep, restore, type Screens } from './app-save';
import { createFilm, movedOf, walksOf } from './film';
import { createMap } from './map';
import type { Tab, TownScreen } from './parts';
import { createTown } from './town';
import { endRisk, isHeld, isPerson, mapData, roster, tipOf, type Hand } from './words';

/** the first Congress met in September 1774, which is turn 5 */
const congressLine = (g: Game) => (g.turn < 5 ? 'The first Congress will meet here in autumn 1774.'
  : g.war ? 'The Congress meets here. Send someone to raise men for your army.' : 'The Congress meets here. Send someone to raise coin.');

export function createApp(root: HTMLElement, sim: Sim, opts: { seed?: number } = {}) {
  let g: Game | null = null;
  let screen: 'title' | 'play' = 'title';
  let picking = false;
  /** beats of this season already filmed */
  let seen = 0;
  /** what is kept beside the game: whether the rules were shown, the chairs, the table's last change */
  let kept: Screens = fresh();
  /** the first minute of a new game: the map and the goal before the first card */
  let intro = false;
  /** the card is folded to the foot, to see the map */
  let folded = false;
  /** End the season was tapped once: until then the next tap ends it */
  let sure = 0, sureTimer = 0;
  /** the browser would not store the game, and that has been said */
  let unkept = false;
  /** the piece and act whose places the map was last moved for */
  let broughtFor = '';
  let held: string | null = null;
  /** the act chosen for the piece in hand; null for the first that can be done */
  let chosen: string | null = null;
  /** the secret acts of the person in hand are open */
  let secret = false;
  /** a fan was tapped: those to pick from */
  let among: string[] | null = null;
  /** which towns were ours when the season ended, to flag those that have changed hands since */
  let heldWas: Record<string, boolean> | null = null;
  let sheet: Sheet | null = null;
  let town: { id: PlaceId; tab: Tab; screen: TownScreen } | null = null;
  let over: { key: string; el: HTMLElement } | null = null;
  let lit: SiteId[] = [];
  let speed = 1;
  /** the map has been told how much room the bars leave */
  let freed = false;
  let toastTimer = 0;
  /** until then the map takes no tap: the second of a double tap on the last town asked for would open it */
  let deafUntil = 0;

  const map = createMap({
    spot: tapSpot, piece: tapPiece, empty: putDown,
    arrow: (id) => { if (live()) show({ kind: 'intent', id }); },
    fleet: () => { if (live()) show({ kind: 'fleet' }); },
  });
  const film = createFilm(map, () => render());
  const top = h('div', { class: 'a-top' });
  const foot = h('div', { class: 'a-foot' });
  const toast = h('div', { class: 'a-toast linen', role: 'status' });
  root.append(map.el, top, foot, toast);
  root.ownerDocument.body.append(h('div', { class: 'a-turn linen' }, h('p', {}, 'Turn your phone upright')));
  map.el.addEventListener('pointerup', () => { if (film.running) film.skip(); });

  const live = () => !!g && screen === 'play' && g.phase === 'orders' && !film.running;

  function save() {
    if (!g || keep(sim, g, seen, kept) || unkept) return;
    unkept = true;
    say('This browser cannot keep the game. Do not close this page.');
  }
  /** the game to go on with: the stored one, or the one still in memory when nothing can be stored */
  const saved = () => restore(sim) ?? (unkept && g && g.phase !== 'end' ? { ...kept, g, seen } : null);
  /** after anything that changed the game */
  function changed() { unsure(); save(); render(); }
  function unsure() { clearTimeout(sureTimer); sure = 0; }

  function say(text: string) {
    toast.textContent = text;
    // over the foot, so that no town is hidden
    toast.style.top = !foot.hidden && foot.offsetHeight ? `${foot.offsetTop}px` : '';
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('on'), 3200);
  }

  // ---------- what the taps do ----------
  function show(s: Sheet | null) { unsure(); sheet = s; held = null; render(); }
  function putDown() {
    if (!live()) return;
    unsure();
    held = null; chosen = null; among = null; lit = [];
    render();
  }
  function pick(piece: string) {
    if (isPerson(g!, piece) && isHeld(g!, piece)) { say(`${g!.people[piece].name} is held by the Crown.`); return; }
    // a piece taken up is a deliberate tap, so the map listens again at once
    deafUntil = 0;
    unsure();
    held = held === piece ? null : piece;
    chosen = null; among = null; lit = [];
    const ordered = g!.orders.find((o) => o.piece === held)?.act;
    secret = !!held && actsInHand(g!, sim, held).secret.some((a) => a.act === ordered);
    closeTown();
    render();
    const at = held ? currentAct(hand())?.places : null;
    if (at?.length === 1) map.show(at[0]!);
  }
  const hand = (): InHand => ({ g: g!, sim, piece: held!, chosen, secret });
  function crownSheet(id: string) { among = null; show({ kind: 'crown', id }); }
  /** a piece was tapped on the map; `stack` is everyone in its fan */
  function tapPiece(id: string, stack: string[]) {
    if (!live() || performance.now() < deafUntil) return;
    // with something in hand, a fan standing where it can go means the place
    if (held && !stack.includes(held) && currentAct(hand())?.places.includes(pieceAt(id))) tapSpot(pieceAt(id));
    else if (stack.length > 1) { among = stack; held = null; lit = []; render(); }
    else if (roster(g!).includes(id)) pick(id);
    else crownSheet(id);
  }
  function tapSpot(id: SiteId) {
    if (!g || screen !== 'play' || film.running || performance.now() < deafUntil) return;
    if (g.phase === 'pick') {
      if (!(id in g.places)) return;
      const no = sim.choose(g, id as PlaceId);
      if (no) say(no);
      if (g.phase !== 'pick') deafUntil = performance.now() + 400;
      changed();
      return;
    }
    if (!live()) return;
    lit = []; among = null;
    if (held) {
      const act = currentAct(hand());
      if (!act) return;
      const o = sim.options(g, held).find((x) => x.act === act.act && x.place === id);
      if (o && !o.blocked) order(o.key);
      else if (o) say(o.blocked!);
      else if (pieceAt(held) === id) putDown();
      else say('That cannot be done there.');
      return;
    }
    if (id === 'london') show({ kind: 'london' });
    else if (id === 'stockbridge' || id === 'oneida') show({ kind: 'nation', id });
    else if (id === 'philadelphia') say(congressLine(g));
    else openTown(id);
  }
  const pieceAt = (piece: string): SiteId => (isPerson(g!, piece) ? g!.people[piece].at : g!.forces.find((f) => f.id === piece)!.at);

  /** give an order; a march into a fight is weighed first */
  function order(key: string) {
    const [piece, , place] = key.split(':') as [string, string, PlaceId];
    const o = sim.options(g!, piece).find((x) => x.key === key);
    if (o?.fight) {
      const preview = sim.preview(g!, place, [piece]);
      if (preview) { sheet = { kind: 'strike', key, place, preview }; render(); return; }
    }
    give(key);
  }
  function give(key: string) {
    const no = sim.give(g!, key);
    sheet = null;
    if (no) say(no);
    else { held = null; chosen = null; }
    changed();
  }
  function takeBack(piece: string) {
    sim.undo(g!, piece);
    changed();
  }

  function openTown(id: PlaceId) {
    closeTown();
    const screenOf = createTown({
      tab: (t) => { town!.tab = t; render(); },
      build: (k) => { const no = sim.build(g!, town!.id, k); if (no) say(no); changed(); },
      unbuild: (k) => { sim.unbuild(g!, town!.id, k); changed(); },
      order,
      undo: takeBack,
      close: () => { closeTown(); render(); },
    });
    town = { id, tab: 'build', screen: screenOf };
    root.insertBefore(screenOf.el, top);
    render();
  }
  function closeTown() {
    town?.screen.dispose();
    town = null;
  }

  // ---------- the season ----------
  /** play what has not been shown yet, then whatever comes next */
  function tell() {
    const news = g!.beats.slice(seen);
    const walks = walksOf(news), moved = movedOf(news);
    seen = g!.beats.length;
    held = null; chosen = null; among = null; sheet = null; lit = [];
    closeTown();
    save();
    const now = ownership();
    const flips = heldWas ? Object.values(g!.places).filter((p) => p.held !== heldWas![p.id]).map((p) => ({ place: p.id, ours: p.held })) : [];
    heldWas = now;
    if (!walks.length && !flips.length && !moved.length) { render(); return; }
    film.play(mapData(g!, { piece: null, can: null, lit: [] }), walks, flips, moved, speed);
    render();
  }
  const ownership = () => Object.fromEntries(Object.values(g!.places).map((p) => [p.id, p.held]));
  /** the first tap asks again when somebody is idle or a town would be lost */
  function endSeason() {
    if (!live()) return;
    if (!sure && endRisk(g!, sim.idle(g!))) {
      sure = performance.now();
      sureTimer = window.setTimeout(() => { sure = 0; render(); }, 5000);
      render();
      return;
    }
    // the second of a double tap is not an answer
    if (sure && performance.now() - sure < 350) return;
    unsure();
    heldWas = ownership();
    seen = g!.beats.length;
    sim.end(g!);
    tell();
  }

  function begin(game: Game) {
    g = game;
    screen = 'play';
    picking = false; folded = false; intro = false; unsure(); held = null; chosen = null; among = null; heldWas = null; sheet = null; lit = [];
    closeTown();
    map.home();
  }

  // ---------- the hint and the table ----------
  function followTip() {
    const tip = live() ? tipOf(g!) : null;
    if (!tip) return;
    if (tip.piece && roster(g!).includes(tip.piece)) {
      if (held !== tip.piece) pick(tip.piece);
      if (tip.places[0]) map.show(tip.places[0]);
    } else if (tip.piece || /table/i.test(tip.text)) show({ kind: 'table' });
    else if (tip.places.length) { lit = tip.places; render(); map.show(tip.places[0]!); }
  }
  const table = createTable(sim, { g: () => g!, kept: () => kept, say, changed });

  // ---------- the battle and the top board ----------
  const field = createFieldSlot(sim, { g: () => g!, save, say, place: (el) => root.insertBefore(el, toast), done: () => tell() });
  function renderTop() {
    top.replaceChildren(...topBoard(g!, { goal: () => { if (live()) show({ kind: 'goal' }); }, london: () => { if (live()) show({ kind: 'london' }); } }));
    root.style.setProperty('--warn-h', g!.warning ? `${top.offsetHeight - 64}px` : '0px');
  }

  // ---------- the foot ----------
  const footOn: FootOn = {
    tap: (piece) => { if (live()) pick(piece); },
    end: endSeason, tip: followTip,
    table: () => { if (live()) show({ kind: 'table' }); },
    putDown, takeBack, order,
    act: (a) => {
      chosen = a.act;
      render();
      if (a.places.length === 1) map.show(a.places[0]!);
    },
    secret: (open) => { secret = open; chosen = null; render(); },
    crown: crownSheet,
  };

  /** the dock lies over the foot of the map: bring the glowing places above it */
  function uncover() {
    const open = !foot.hidden && !!foot.querySelector('.a-dock, .a-pick');
    const act = open && held ? currentAct(hand()) : null;
    // only when something new is in hand: a map dragged by the player is left alone
    const key = act ? `${held} ${act.act}` : '';
    map.cover(open ? foot.offsetHeight : 0, key !== broughtFor ? act?.places ?? [] : []);
    broughtFor = key;
  }

  function renderFoot() {
    if (film.running) foot.replaceChildren(banner('Everyone moves at once.', 'Skip', () => film.skip(), 'data-skip'));
    else if (g!.phase === 'card' && g!.card && intro) foot.replaceChildren(banner(`Hold ${g!.goal.need} of the ${g!.goal.of} towns in July 1776 to win.`, 'Begin', () => { intro = false; render(); }, 'data-begin'));
    else if (g!.phase === 'card' && g!.card && folded) foot.replaceChildren(banner(g!.card.title, 'Back to the card', () => { folded = false; render(); }, 'data-unfold'));
    else if (g!.phase === 'pick' && g!.pick) foot.replaceChildren(pickBanner(g!));
    else if (held && g!.phase === 'orders') foot.replaceChildren(dock(hand(), footOn));
    else if (among && g!.phase === 'orders') foot.replaceChildren(picker(g!, among, footOn));
    else {
      // the row of plates stays where the thumb left it
      const scroll = foot.querySelector('.a-plates')?.scrollLeft ?? 0;
      foot.replaceChildren(...plates(g!, sim, footOn, !!sure));
      foot.querySelector('.a-plates')!.scrollLeft = scroll;
    }
  }

  // ---------- cards and sheets ----------
  /** a kept game that will not draw is put away, so that the title works again */
  function resume() {
    const now = saved();
    if (!now) { render(); return; }
    try {
      begin(now.g);
      seen = now.seen; kept = { how: now.how, chairs: now.chairs, tabled: now.tabled };
      render();
    } catch {
      drop();
      g = null; screen = 'title'; picking = false; unkept = false;
      over?.el.remove(); over = null;
      render();
      say('That saved game could not be opened. Start a new one.');
    }
  }

  /** the card or sheet on top, made anew only when it is another one, so that its own state and its deaf moment last */
  function overlay(): Over {
    if (screen === 'title') {
      return titleOver(saved()?.g ?? null, picking, {
        start: (level) => {
          begin(sim.create(opts.seed ?? Math.floor(Math.random() * 2 ** 31), level));
          seen = 0; kept = fresh(); intro = true;
          changed();
        },
        resume,
        fresh: () => { picking = true; render(); },
        back: () => { picking = false; render(); },
      });
    }
    if (film.running || (g!.phase === 'card' && (intro || folded))) return null;
    const game = g!;
    return overlayFor({
      g: game, sim, sheet, how: kept.how, say, changed, show, give, seat: table.seat, chairs: table.chairs(),
      tableBack: kept.tabled === game.turn ? table.back : null,
      fold: () => { folded = true; render(); },
      goon: () => { sim.read(game); if (game.phase !== 'news') seen = game.beats.length; changed(); },
      again: () => { screen = 'title'; picking = true; render(); },
      gotIt: () => { kept.how = true; changed(); },
      light: (places) => { lit = places; show(null); if (places[0]) map.show(places[0]); },
      menu: () => { sheet = null; screen = 'title'; picking = false; render(); },
    });
  }

  function render() {
    const playing = screen === 'play' && !!g;
    const phase = !playing ? 'title' : film.running ? 'film' : g!.phase;
    root.dataset.phase = phase;
    if (!playing) { film.cancel(); closeTown(); field.close(); }
    if (phase !== 'orders') closeTown();
    if (phase !== 'battle') field.close();
    map.el.hidden = !playing;
    top.hidden = !playing || phase === 'battle' || phase === 'end';
    foot.hidden = !playing || phase === 'battle' || phase === 'end' || !!town;
    if (playing) {
      const game = g!;
      if (held && !roster(game).includes(held)) held = null;
      if (phase !== 'orders') among = null;
      if (phase !== 'card') { intro = false; folded = false; }
      renderTop();
      if (!foot.hidden) renderFoot();
      if (!film.running) {
        const aim: Hand = phase === 'pick' && game.pick
          ? { piece: null, can: game.pick.places.filter((p) => !game.pick!.chosen.includes(p)), lit: game.pick.chosen }
          : { piece: held, can: held ? currentAct(hand())?.places ?? [] : null, lit };
        map.set(mapData(game, aim));
      }
      if (phase === 'battle') field.open();
      if (town) town.screen.set({ g: game, id: town.id, view: sim.town(game, town.id), tab: town.tab });
      // the map stays put while a piece is in hand or the film runs: the dock and the banners only lie over it
      if (!top.hidden && !foot.hidden && (!freed || (!held && !among && (phase === 'orders' || phase === 'card' || phase === 'news')))) {
        freed = true;
        map.setFree(top.offsetTop + top.offsetHeight + 2, foot.offsetHeight);
      }
      if (!film.running) uncover();
    }
    const want = overlay();
    if (over && over.key !== want?.key) { over.el.remove(); over = null; }
    if (want && !over) {
      over = { key: want.key, el: want.make() };
      root.insertBefore(over.el, toast);
    }
  }

  let last = performance.now();
  const loop = (now: number) => {
    if (screen === 'play' && !field.shown && !town) map.frame(Math.min(100, now - last));
    last = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  addEventListener('resize', () => render());
  void document.fonts.ready.then(() => render());
  render();

  return {
    get g() { return g; },
    speed(n: number) { speed = n; },
  };
}
