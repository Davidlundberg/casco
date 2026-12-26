/**
 * Chapters 1 to 3: the stamped paper, the press boats, the harpoon. Each has two acts: the trouble itself, then what it
 * leaves to be done, with something for the city among it. Robbers, camps, cargoes and chases are the game's own
 * inventions; only the cards tell what happened.
 */
import type { BuildingType, Goal, P, PlaceAct, PlaceId, Ship, Stores } from '../types';
import { afloat, launch, shipById, sink, sail } from './boats';
import { boats, fishers, keepSailing, mouth, orderShip, robbery, spawned } from './scenery';
import { canBuild } from './build';
import { upgradeInfo } from './city';
import { placeActs } from './places';
import { dist, note, townCompanies, working, type C, type G } from './state';
import { actGoal, answer, atSpot, staked, build, buildStep, built, look, march, mark, offering, ready, sendVillager, type ChapterDef, type Step } from './steps';
import { band } from './war';
import { spot } from './warsteps';

/**
 * A step that waits on a company must not wait on one that is not coming: told once to go there, it may since have
 * stopped somewhere else after a fight, with its post still on the spot.
 */
export const sure = (step: Step): Step => ({
  ...step,
  goal(g, s) {
    const q = step.goal(g, s);
    if (q?.id !== 'watch' || q.lead?.open !== 'look') return q;
    const at = q.lead.at;
    const near = ready(g).filter((c) => dist(c.post, at) <= 5).sort((a, b) => dist(a, at) - dist(b, at))[0];
    if (!near || near.doing !== 'hold' || dist(near, at) <= 3) return q;
    return { id: 'march', text: q.text, lead: { open: 'select', id: near.id }, order: { who: { kind: 'company', id: near.id }, to: { kind: 'ground', x: at.x, y: at.y } } };
  },
});

/** strike a bargain at one of these places, or say what stands in the way of it */
export function bargain(g: G, places: PlaceId[], act: PlaceAct['id'], text: (name: string) => string): Goal | null {
  const all = places.map((id) => ({ id, a: placeActs(g, id).find((a) => a.id === act) })).filter((q) => q.a);
  const ok = all.find((q) => q.a!.can.ok);
  if (ok) return actGoal(ok.id, act, text(g.places.find((p) => p.id === ok.id)!.name));
  if (!all.length) return null;
  const { cost } = all[0].a!;
  const short = (Object.keys(cost) as (keyof Stores)[]).find((k) => g.stores[k] < cost[k]!);
  if (short && short !== 'powder') return { id: 'save', text: `Gather ${short} for the bargain`, lead: { open: 'workers', store: short } };
  if (act !== 'trade') return null;
  // no wharf, or every trader already out: another post or hall, else call one home
  if (!built(g, 'wharf') && !built(g, 'longwharf')) return build('wharf', 'Build a wharf');
  const more = (['post', 'market'] as const).find((t) => canBuild(g, t).ok || g.buildings.some((b) => b.type === t && !working(b)));
  if (more) return build(more, 'Another trader needs a place');
  const other = g.routes.find((r) => !places.includes(r.to));
  return other ? actGoal(other.to, 'stoptrade', 'Call a trader home') : null;
}

export const raiseStep = (type: BuildingType, text: string, n = 1): Step => ({
  ...buildStep(type, text, n), goal: (g) => staked(g, type) ?? build(type, text),
});

const newHouses = (g: G) => g.buildings.filter((b) => b.type === 'house' && !b.old && working(b)).length;

const stamp: ChapterDef = {
  id: 'stamp', age: 3, place: null, reward: { food: 100, coin: 50 },
  steps: [
    {
      text: 'Raise the stockade and two houses',
      done: (g) => !!g.ring && g.ring.built >= 1 && newHouses(g) >= 2,
      goal: (g) => (!g.ring || g.ring.built < 1 ? staked(g, 'stockade') ?? build('stockade', 'Close the neck: build the stockade') : staked(g, 'house') ?? build('house', `Build a house: ${Math.min(2, newHouses(g))} of 2`)),
    },
    {
      text: 'Put the wharf to work',
      done: (g) => g.villagers.some((v) => v.job.do === 'gather' && g.buildings.find((b) => b.id === (v.job as { at?: number }).at)?.type === 'wharf'),
      goal: (g) => (built(g, 'wharf') ? { id: 'workers', text: 'Send someone to work the wharf', lead: { open: 'workers', store: 'coin' } } : staked(g, 'wharf') ?? build('wharf', 'Build a wharf')),
    },
    sure(robbery('Catch the robbers on the post road', { x: 88, y: 94 }, { x: 72, y: 76 }, [7])),
    raiseStep('liberty', 'Make the elm a liberty tree'),
    answer('stamp'),
    // what the winter brings: thieves in the woods, and roofs that will not keep it out
    search('Find the robbers\' camp in the forest', [{ x: 87, y: 99 }, { x: 82, y: 110 }, { x: 74, y: 103 }]),
    clearCamp('Clear the camp', [6, 5]),
    mend('Mend two of the old houses', 2),
  ],
};

/** a company looks in one place after another; the last is the camp */
function search(text: string, spots: P[]): Step {
  const here = (g: G, p: P) => spot(g, p);
  return sure({
    text,
    enter(g) { note(g, 'The robbers have a camp somewhere in the western woods.', 'bad', spots[0]); },
    done(g, s) {
      const i = s.v.i ?? 0;
      if (!townCompanies(g).some((c) => c.men >= 1 && dist(c, here(g, spots[i])) <= 3.5)) return false;
      s.v.i = i + 1;
      if (s.v.i < spots.length) note(g, i ? 'Fresh tracks. They are close.' : 'A cold fire and nobody by it.', 'plain', spots[i]);
      return s.v.i >= spots.length;
    },
    goal: (g, s) => march(g, here(g, spots[s.v.i ?? 0]), text, 2.5),
    marks: (g, s) => spots.slice(s.v.i ?? 0, (s.v.i ?? 0) + 1).map((p) => mark('search', here(g, p), 'goal', 'Look here')),
  });
}

const CAMP: P = { x: 74, y: 103 };
function clearCamp(text: string, sizes: number[]): Step {
  const left = (g: G, s: { v: Record<string, number>; t: number }) => sizes.map((_, i) => spawned(g, s, `r${i}`)).filter((c): c is C => !!c && c.doing !== 'leave');
  return sure({
    text,
    enter(g, s) {
      sizes.forEach((n, i) => { s.v[`r${i}`] = band(g, 'robbers', { x: CAMP.x - 2 + i * 3, y: CAMP.y - 2 }, n).id; });
      note(g, 'There is the camp.', 'bad', CAMP);
    },
    done(g, s) {
      if (left(g, s).length) return false;
      g.stores.coin += 70; g.stores.timber += 60;
      note(g, 'The camp is broken up: 70 coin and 60 timber found.', 'good', CAMP);
      return true;
    },
    goal(g, s) {
      const foe = left(g, s)[0];
      return foe ? march(g, foe, text, 2) ?? look(text, foe) : null;
    },
    marks: (g, s) => left(g, s).map((c) => mark(`camp${c.id}`, c, 'danger', 'Robbers')),
  });
}

const shabby = (g: G) => g.buildings.filter((b) => b.type === 'house' && b.old);
/** the first improvement of the game: a shabby house made sound */
function mend(text: string, n: number): Step {
  return {
    text,
    enter(g, s) { s.v.left = Math.max(0, shabby(g).length - n); },
    done: (g, s) => shabby(g).length <= s.v.left,
    goal(g) {
      const next = shabby(g).find((b) => working(b) && b.upgrading === undefined);
      if (!next) return look(text, shabby(g)[0] ?? g.home);
      return upgradeInfo(g, next.id)?.can.ok ? { id: 'better', text: 'Mend an old house', lead: { open: 'select', id: next.id } }
        : { id: 'save', text: 'Gather timber to mend a house', lead: { open: 'workers', store: 'timber' } };
    },
    marks: (g) => shabby(g).map((b) => mark(`old${b.id}`, { x: b.x + 1, y: b.y + 1 }, 'goal', 'Old house')),
  };
}

const GROUNDS: P[] = [{ x: 129, y: 87 }, { x: 130, y: 93 }, { x: 127, y: 80 }];
/** water in the lee of the islands, where a boat is out of the press boats' sight */
const HIDES: P[] = [{ x: 135.5, y: 87 }, { x: 128, y: 97 }];
const safe = (g: G, s: Ship) => dist(s, mouth(g)) <= 3.5 || HIDES.some((h) => dist(s, afloat(g, h)) <= 2.5);

const toSea: Step = {
  text: 'Send three boats to the fishing grounds',
  enter: (g) => boats(g, 3),
  tick: (g) => boats(g, 3),
  done: (g, s) => GROUNDS.every((p, i) => {
    if (fishers(g).some((b) => dist(b, p) <= 2.5)) s.v[`m${i}`] = 1;
    return s.v[`m${i}`] === 1;
  }),
  goal(g, s) {
    const i = GROUNDS.findIndex((_, k) => !s.v[`m${k}`]);
    if (i < 0) return null;
    const free = fishers(g).filter((b) => !GROUNDS.some((p, k) => k !== i && !s.v[`m${k}`] && (b.to ? dist(b.to, p) : dist(b, p)) <= 2.5));
    const boat = free.sort((a, b) => dist(a, GROUNDS[i]) - dist(b, GROUNDS[i]))[0];
    return boat ? orderShip(g, boat, GROUNDS[i], 'Send a boat out to fish') : null;
  },
  marks: (_, s) => GROUNDS.map((p, i) => mark(`fish${i}`, p, 'fish', 'Fishing ground', s.v[`m${i}`] === 1)),
};

const pressBoats: Step = {
  text: 'Press boats: get your boats in or out of sight',
  enter(g, s) {
    s.v.p0 = launch(g, 'boat', 'foe', { x: 152, y: 84 }, 10).id;
    s.v.p1 = launch(g, 'boat', 'foe', { x: 150, y: 70 }, 10).id;
    note(g, 'The Romney\'s boats are coming to press men.', 'bad', { x: 146, y: 82 });
  },
  tick(g, s) {
    for (const key of ['p0', 'p1']) {
      const p = shipById(g, s.v[key]);
      if (!p) continue;
      const prey = fishers(g).filter((b) => !safe(g, b)).sort((a, b) => dist(p, a) - dist(p, b))[0];
      // with nothing to catch, or too long about it, they row back to their ship
      if (!prey || s.t > 60) {
        keepSailing(g, p, { x: 156, y: 84 });
        if (dist(p, { x: 156, y: 84 }) < 6 || s.t > 75) sink(g, p);
        continue;
      }
      keepSailing(g, p, prey);
      if (dist(p, prey) <= 1.3) {
        sink(g, prey);
        g.stores.food = Math.max(0, g.stores.food - 60);
        s.v.lost = (s.v.lost ?? 0) + 1;
        note(g, 'A boat is taken and her men pressed.', 'bad', p);
      }
    }
  },
  done: (g, s) => !shipById(g, s.v.p0) && !shipById(g, s.v.p1),
  goal(g) {
    const b = fishers(g).find((q) => !safe(g, q) && !(q.to && [mouth(g), ...HIDES].some((h) => dist(q.to!, h) < 3)));
    if (!b) return { id: 'watch', text: 'Keep your boats out of their way', lead: { open: 'look', at: mouth(g) } };
    const to = [mouth(g), ...HIDES].sort((a, c) => dist(b, a) - dist(b, c))[0];
    return orderShip(g, b, to, 'Bring a boat to safety');
  },
  marks: (g) => [mark('home', mouth(g), 'hide', 'Safe at the wharf'), ...HIDES.map((p, i) => mark(`hide${i}`, p, 'hide', 'Out of sight'))],
};

const wharfFight: Step = {
  text: 'Drive the press gang off the wharf',
  enter(g, s) {
    const at = mouth(g);
    s.v.r = band(g, 'pressgang', { x: at.x - 4, y: at.y }, 10).id;
    note(g, 'A press gang is ashore at the wharf. Clubs and boat hooks, no shooting.', 'bad', at);
  },
  done: (g, s) => { const c = spawned(g, s, 'r'); return !c || c.doing === 'leave'; },
  goal(g, s) {
    const c = spawned(g, s, 'r');
    if (!c) return null;
    const own = townCompanies(g).find((q) => q.reform <= 0);
    if (!own) return null;
    return atSpot(g, c, 2) ? { id: 'watch', text: 'Hold them at the wharf', lead: { open: 'look', at: { x: c.x, y: c.y } } }
      : { id: 'attack', text: 'March the company to the wharf', lead: { open: 'select', id: own.id }, order: { who: { kind: 'company', id: own.id }, to: { kind: 'company', id: c.id } } };
  },
  marks: (g, s) => { const c = spawned(g, s, 'r'); return c ? [mark('gang', c, 'danger', 'Press gang')] : []; },
};


/** our boats not already busy with the other chapter's errand */
const spare = (g: G) => fishers(g).filter((b) => !Object.entries(g.x.war.scene).some(([id, q]) => g.chapters.open[id] && q.v.boat === b.id));

/**
 * A cargo brought in under the eyes of two guard boats: one of ours loads it far out and lands it where asked. With a
 * shore to land on, someone must be waiting there. A boat that is caught loses the load and tries again.
 */
export function cargo(text: string, from: P, to: P | null, beats: [P, P][], shore: P | null, pay: number): Step {
  const home = (g: G) => (to ? afloat(g, to) : mouth(g));
  const load = (g: G) => afloat(g, from);
  const beach = (g: G) => spot(g, shore!);
  return {
    text,
    enter(g, s) {
      g.night = true;
      boats(g, 3);
      beats.forEach(([a], i) => { s.v[`p${i}`] = launch(g, 'boat', 'foe', a, 8).id; });
      note(g, `${text}. Keep clear of the guard boats.`, 'plain', from);
    },
    tick(g, s) {
      boats(g, 3);
      if (shore && g.villagers.some((v) => dist(v, beach(g)) <= 2)) s.v.there = 1;
      beats.forEach(([a, b], i) => {
        const p = shipById(g, s.v[`p${i}`]);
        if (!p) return;
        if (!p.to) s.v[`l${i}`] = s.v[`l${i}`] ? 0 : 1;
        keepSailing(g, p, s.v[`l${i}`] ? a : b);
        const q = shipById(g, s.v.boat);
        if (!q || dist(p, q) > 2.2) return;
        delete s.v.boat;
        s.v.caught = (s.v.caught ?? 0) + 1;
        g.stores.food = Math.max(0, g.stores.food - 30);
        note(g, 'A guard boat has taken the cargo.', 'bad', q);
        keepSailing(g, q, mouth(g));
      });
      // after three loads lost the guard has had its fill and rows home
      if ((s.v.caught ?? 0) >= 2) beats.forEach((_, i) => { const p = shipById(g, s.v[`p${i}`]); if (p) sink(g, p); });
      if (!shipById(g, s.v.boat)) {
        const q = spare(g).find((b) => dist(b, load(g)) <= 2.5);
        if (q) { s.v.boat = q.id; note(g, 'The cargo is aboard.', 'good', from); }
      }
    },
    done(g, s) {
      const q = shipById(g, s.v.boat);
      if (!q || dist(q, home(g)) > 3 || (shore && !s.v.there)) return false;
      beats.forEach((_, i) => { const p = shipById(g, s.v[`p${i}`]); if (p) sink(g, p); });
      g.night = false;
      g.stores.coin += pay;
      note(g, `The cargo is landed: ${pay} coin.`, 'good', q);
      return true;
    },
    goal(g, s) {
      if (shore && !s.v.there) return sendVillager(g, beach(g), 'Send someone to wait on that shore');
      const q = shipById(g, s.v.boat);
      if (q) return orderShip(g, q, home(g), to ? 'Land it at the far shore' : 'Bring the cargo in');
      const idle = spare(g).sort((a, b) => dist(a, load(g)) - dist(b, load(g)))[0];
      return idle ? orderShip(g, idle, load(g), 'Send a boat for the cargo') : null;
    },
    marks: (g, s) => [
      ...(shipById(g, s.v.boat) ? [mark('land', home(g), 'hide', 'Land it here')] : [mark('load', load(g), 'goal', 'The cargo')]),
      ...(shore && !s.v.there ? [mark('shore', beach(g), 'stand', 'Wait here')] : []),
    ],
  };
}

const nightRun = cargo('Run a cargo past the watch by night', { x: 149, y: 100 }, null, [[{ x: 136, y: 84 }, { x: 136, y: 98 }], [{ x: 146, y: 86 }, { x: 146, y: 104 }]], null, 90);
const secondLanding = cargo('Land a second cargo on the south shore', { x: 140, y: 126 }, { x: 118, y: 120 }, [[{ x: 128, y: 112 }, { x: 128, y: 128 }]], { x: 113, y: 120 }, 90);

/** the chase: our boat leads theirs round three marks among the islands and gets home first */
const LEGS: P[] = [{ x: 138, y: 93 }, { x: 143, y: 81 }, { x: 131, y: 80 }];
const chase: Step = {
  text: 'Lead their boat a chase among the islands',
  enter: (g) => boats(g, 3),
  tick(g, s) {
    boats(g, 3);
    let q = shipById(g, s.v.boat);
    const leg = s.v.leg ?? 0;
    if (!q) {
      q = spare(g).find((b) => dist(b, afloat(g, LEGS[0])) <= 2.5) ?? null;
      if (!q) return;
      s.v.boat = q.id;
      s.v.leg = 1;
      // twice caught, she knows their ways: nobody follows the third time
      if ((s.v.caught ?? 0) < 2) s.v.foe = launch(g, 'boat', 'foe', { x: 140, y: 103 }, 9).id;
      note(g, 'A boat from the frigate is after her. Keep ahead.', 'bad', q);
      return;
    }
    if (leg < LEGS.length && dist(q, afloat(g, LEGS[leg])) <= 2.5) { s.v.leg = leg + 1; note(g, leg + 1 < LEGS.length ? 'Round the island. They follow.' : 'Now for home.', 'plain', q); }
    const p = shipById(g, s.v.foe);
    if (!p) return;
    if (s.t % 3 < 1) keepSailing(g, p, q);
    else sail(g, p, null);
    if (dist(p, q) > 1.2) return;
    sink(g, p);
    delete s.v.boat; delete s.v.foe;
    s.v.leg = 0;
    s.v.caught = (s.v.caught ?? 0) + 1;
    g.stores.food = Math.max(0, g.stores.food - 30);
    note(g, 'They boarded her and took the catch. Draw them out again.', 'bad', q);
    keepSailing(g, q, mouth(g));
  },
  done(g, s) {
    const q = shipById(g, s.v.boat);
    if (!q || (s.v.leg ?? 0) < LEGS.length || dist(q, mouth(g)) > 3.5) return false;
    const p = shipById(g, s.v.foe);
    if (p) sink(g, p);
    g.stores.food += 100;
    note(g, 'She is in and they have given up: 100 food.', 'good', mouth(g));
    return true;
  },
  goal(g, s) {
    const q = shipById(g, s.v.boat);
    if (!q) {
      const idle = spare(g).sort((a, b) => dist(a, LEGS[0]) - dist(b, LEGS[0]))[0];
      return idle ? orderShip(g, idle, afloat(g, LEGS[0]), 'Send a boat out among the islands') : null;
    }
    const leg = s.v.leg ?? 0;
    return leg < LEGS.length ? orderShip(g, q, afloat(g, LEGS[leg]), 'On to the next island') : orderShip(g, q, mouth(g), 'Bring her home');
  },
  marks: (g, s) => ((s.v.leg ?? 0) < LEGS.length ? [mark('leg', afloat(g, LEGS[s.v.leg ?? 0]), 'goal', 'Pass here')] : [mark('home', mouth(g), 'hide', 'Home')]),
};

const liberty: ChapterDef = {
  id: 'liberty', age: 3, place: null, after: ['stamp'], reward: { food: 100, coin: 60 },
  steps: [
    toSea, pressBoats, wharfFight, answer('liberty'),
    nightRun, secondLanding,
    raiseStep('wharf', 'Build a second wharf for the boats', 2),
  ],
};

const BRIG_FROM: P = { x: 148, y: 66 };
const BEAT: P[] = [{ x: 138, y: 72 }, { x: 138, y: 96 }];

const brig: Step = {
  text: 'Escort the brig in past the frigate',
  enter(g, s) {
    boats(g, 2);
    const b = launch(g, 'brig', 'town', BRIG_FROM, 8);
    g.x.war.flags[`ours${b.id}`] = 1;
    s.v.brig = b.id;
    s.v.frigate = launch(g, 'frigate', 'foe', BEAT[0], 60).id;
    note(g, 'The brig sails only with a boat beside her. Two boats can beat off boarders.', 'plain', b);
  },
  tick(g, s, dt) {
    let b = shipById(g, s.v.brig);
    const f = shipById(g, s.v.frigate);
    if (!b) return;
    // with the frigate driven off or sunk there is nothing to stop her
    if (!f) { keepSailing(g, b, mouth(g)); return; }
    // with no boats left the town finds more
    boats(g, 2);
    const guard = fishers(g).filter((q) => dist(q, b!) <= 4);
    // a boat that has come up to her stays by her unless sent elsewhere
    for (const q of guard) if (!q.to || dist(q.to, b!) < 6) keepSailing(g, q, b!);
    // her master will not stir without a boat beside him
    if (guard.length) keepSailing(g, b, mouth(g)); else b.to = null;
    if (!f.to) s.v.leg = 1 - (s.v.leg ?? 0);
    keepSailing(g, f, BEAT[s.v.leg ?? 0]);
    s.v.wait = Math.max(0, (s.v.wait ?? 0) - dt);
    let l = shipById(g, s.v.long);
    if (!l && s.v.wait <= 0 && dist(f, b) < 12) {
      l = launch(g, 'boat', 'foe', f, 9);
      s.v.long = l.id;
      note(g, 'The frigate has lowered a boat. A press gang is making for the brig.', 'bad', l);
    }
    if (!l) return;
    keepSailing(g, l, b);
    if (dist(l, b) > 1.8) return;
    b.to = null;
    l.to = null;
    const help = guard.reduce((n, q) => n + q.men, 0);
    l.men -= (b.men * 0.02 + help * 0.05) * dt;
    b.men -= l.men * 0.035 * dt;
    l.sinceShot = 0;
    if (l.men <= 4) {
      sink(g, l);
      s.v.wait = 40;
      note(g, 'The boarders are beaten off.', 'good', b);
    } else if (b.men <= 1) {
      sink(g, l);
      sink(g, b);
      g.stores.coin = Math.max(0, g.stores.coin - 60);
      note(g, 'The brig is taken: too few boats by her. Keep two alongside her. Another brig is waiting.', 'bad', b);
      b = launch(g, 'brig', 'town', BRIG_FROM, 8);
      g.x.war.flags[`ours${b.id}`] = 1;
      s.v.brig = b.id;
      s.v.wait = 30;
    }
  },
  done(g, s) {
    const b = shipById(g, s.v.brig);
    if (b && dist(b, mouth(g)) > 4) return false;
    for (const key of ['brig', 'frigate', 'long']) { const q = shipById(g, s.v[key]); if (q) sink(g, q); }
    g.stores.coin += 80;
    note(g, 'The brig is in: 80 coin.', 'good', mouth(g));
    return true;
  },
  goal(g, s) {
    const b = shipById(g, s.v.brig);
    if (!b) return null;
    const boat = fishers(g).filter((q) => dist(q, b) > 3 && !(q.to && dist(q.to, b) < 3)).sort((a, c) => dist(a, b) - dist(c, b))[0];
    const by = fishers(g).some((q) => dist(q, b) <= 4);
    return boat ? orderShip(g, boat, b, by ? 'Send another boat to guard her' : 'She waits: send a boat to the brig') : { id: 'watch', text: 'Keep your boats by her until she is in', lead: { open: 'look', at: { x: b.x, y: b.y } } };
  },
  marks: (g, s) => { const b = shipById(g, s.v.brig); return b ? [mark('brig', b, 'goal', 'Your brig'), mark('quay', mouth(g), 'hide', 'Bring her here')] : []; },
};

const seaTrade: Step = {
  text: 'Open a trade by sea',
  // stands open until the trade rules offer it
  done: (g, s) => g.routes.some((r) => r.by === 'ship') || (s.t > 0 && !offering(g, 'trade', ['banks', 'indies'])),
  goal: (g) => bargain(g, ['banks', 'indies'], 'trade', () => 'Open a trade by sea'),
};

const pittpacket: ChapterDef = {
  id: 'pittpacket', age: 3, place: null, after: ['stamp'], delay: 120, reward: { timber: 120, coin: 40 },
  steps: [seaTrade, brig, answer('pittpacket'), chase, raiseStep('ropewalk', 'Lay out a ropewalk')],
};

export const EARLY: ChapterDef[] = [stamp, liberty, pittpacket];
