/**
 * Chapters 4 to 7: King Street, the tea, the drawbridge, the Lexington road. Each has two acts and something for the
 * city. Expeditions, stores, wagons and newsbearers are the game's own inventions; only the cards tell what happened.
 */
import type { Goal, P, PlaceId } from '../types';
import { BUILDINGS, COMPANY, NATION, POP } from './balance';
import { bargain, cargo, raiseStep, sure } from './chapters1';
import { launch, shipById, sink } from './boats';
import { trainCost } from './ages';
import { newCompany } from './companies';
import { halt, openTile, toward } from './path';
import { placeActs } from './places';
import { closeRoute, riderArrived } from './trade';
import { cart, cartById, dropCart, escort, mouth, robbery, roll, spawned } from './scenery';
import { dist, mid, note, pop, townCompanies, working, type C, type G, type V } from './state';
import { actGoal, answer, atSpot, build, built, look, march, mark, offering, reachStep, sendVillager, staked, type ChapterDef, type Step } from './steps';
import { assault, digAt, dug, rout, spot } from './warsteps';
import { band, type Scene } from './war';
import { HOME } from './world';

const newHouses = (g: G) => g.buildings.filter((b) => b.type === 'house' && !b.old && working(b)).length;
/** every house the town can have is up: the billets are found some other way */
const full = (g: G) => { const all = g.buildings.filter((b) => b.type === 'house'); return all.length >= BUILDINGS.house.max! && all.every(working); };
const send = (v: V, to: P) => { v.job = { do: 'go', to: { ...to } }; v.then = null; v.moved = true; v.path = []; v.key = ''; };

// ---------------------------------------------------------------- King Street

const CORNERS: P[] = [{ x: 108.5, y: 88.5 }, { x: 117.5, y: 94.5 }, { x: 109.5, y: 99.5 }];

const quarter: Step = {
  text: 'Soldiers take up room: build a house',
  enter(g, s) {
    g.x.war.flags.quartered = 1;
    g.x.war.flags.redA = band(g, 'regulars', { x: 114, y: 93 }, 10, { peace: true, name: 'Soldiers in town' }).id;
    g.x.war.flags.redB = band(g, 'regulars', { x: 108, y: 93 }, 10, { peace: true, name: 'Soldiers in town' }).id;
    s.v.from = newHouses(g);
    note(g, 'Regulars are posted in the town. They take up room and food.', 'bad', HOME);
  },
  done: (g, s) => newHouses(g) > s.v.from || full(g),
  goal: (g) => staked(g, 'house') ?? build('house', 'Build a house: soldiers need the room'),
};

const manned = (g: G, p: P) => g.villagers.some((v) => dist(v, spot(g, p)) <= 1.6) || atSpot(g, spot(g, p), 2);
/** a corner stays quiet for a while after someone was seen on it, so one pair of hands can post all three */
const QUIET = 40;
const peace: Step = {
  text: 'Keep the peace on three corners at once',
  tick(g, s, dt) {
    CORNERS.forEach((p, i) => { s.v[`q${i}`] = manned(g, p) ? QUIET : Math.max(0, (s.v[`q${i}`] ?? 0) - dt); });
    s.v.held = CORNERS.every((_, i) => s.v[`q${i}`] > 0) ? (s.v.held ?? 0) + dt : 0;
  },
  done: (_, s) => (s.v.held ?? 0) >= 10,
  goal(g, s) {
    const free = CORNERS.find((_, i) => !(s.v[`q${i}`] > 0));
    if (!free) return { id: 'watch', text: 'All three corners are quiet: a moment more', lead: { open: 'look', at: CORNERS[0] } };
    return sendVillager(g, spot(g, free), 'Post someone on a corner', (v) => !CORNERS.some((p) => dist(v, spot(g, p)) <= 1.6));
  },
  marks: (g, s) => CORNERS.map((p, i) => mark(`corner${i}`, spot(g, p), 'stand', 'Stand here', (s.v[`q${i}`] ?? 0) > 0)),
};

/** the town grows though the soldiers take its rooms */
const grow: Step = {
  text: 'Grow to 25 townsfolk, soldiers or no',
  done: (g) => g.villagers.length >= 25,
  goal(g) {
    const centre = g.buildings.find((b) => b.type === 'centre')!;
    const p = pop(g);
    if (p.now >= p.max) return staked(g, 'house') ?? build('house', 'Build a house for the newcomers');
    if (centre.queue.length) return look('A newcomer is on the way', mid(centre));
    return trainCost(g, 'villager').can.ok ? { id: 'villager', text: 'Train a villager', lead: { open: 'select', id: centre.id } }
      : { id: 'save', text: 'Lay in food for newcomers', lead: { open: 'workers', store: 'food' } };
  },
};

/** someone goes to meet the post on the road and carries the news to the press */
const POSTHOUSE: P = { x: 94.5, y: 92.5 };
const press = (g: G): P => { const b = g.buildings.find((q) => q.type === 'printshop') ?? g.buildings.find((q) => q.type === 'centre')!; return spot(g, { x: b.x - 0.5, y: b.y + b.size + 0.5 }); };
const post = (g: G) => spot(g, POSTHOUSE);
const news: Step = {
  text: 'Fetch the news from the road to the press',
  enter(g) { note(g, 'A rider waits out on the west road with news of the other towns.', 'plain', post(g)); },
  tick(g, s) {
    const v = g.villagers.find((q) => q.id === s.v.w);
    if (!v) {
      delete s.v.w;
      const at = g.villagers.find((q) => dist(q, post(g)) <= 1.6);
      if (at) { s.v.w = at.id; send(at, press(g)); note(g, 'The letters are taken. Now to the press.', 'good', POSTHOUSE); }
    } else if (dist(v, press(g)) <= 2.5) s.v.in = 1;
    else if (v.job.do !== 'go' && v.job.do !== 'shelter') send(v, press(g));
  },
  done(g, s) {
    if (!s.v.in) return false;
    g.stores.coin += 80;
    note(g, 'The news is printed. The sheets sell: 80 coin.', 'good', press(g));
    return true;
  },
  goal: (g, s) => (s.v.w ? look('The news is on its way', press(g)) : sendVillager(g, post(g), 'Send someone to meet the rider')),
  marks: (g, s) => [s.v.w ? mark('press', press(g), 'goal', 'The press') : mark('post', post(g), 'goal', 'The rider')],
};

/** the town keeps its own watch: a company goes round three streets after dark */
const ROUNDS: P[] = [{ x: 106.5, y: 87.5 }, { x: 118.5, y: 87.5 }, { x: 113.5, y: 103.5 }];
const watch: Step = sure({
  text: 'Walk the night watch round the town',
  enter(g) { g.night = true; note(g, 'With soldiers in the streets, the town sets a watch of its own.', 'plain', ROUNDS[0]); },
  done(g, s) {
    const i = s.v.i ?? 0;
    if (!atSpot(g, spot(g, ROUNDS[i]), 3.5)) return false;
    s.v.i = i + 1;
    if (s.v.i < ROUNDS.length) return false;
    g.night = false;
    g.stores.coin += 60;
    note(g, 'A quiet night. The shopkeepers pay the watch 60 coin.', 'good', ROUNDS[i]);
    return true;
  },
  goal: (g, s) => march(g, spot(g, ROUNDS[s.v.i ?? 0]), 'Walk the night watch round the town', 2.5),
  marks: (g, s) => ROUNDS.map((p, i) => mark(`round${i}`, spot(g, p), 'stand', 'Watch here', i < (s.v.i ?? 0))),
});

const kingstreet: ChapterDef = {
  id: 'kingstreet', age: 3, place: null, after: ['liberty'], reward: { coin: 150 },
  steps: [
    quarter, raiseStep('market', 'Open a market hall'), peace, answer('kingstreet'),
    grow, raiseStep('tavern', 'Open a tavern'), raiseStep('printshop', 'Set up a print shop'), news, watch,
  ],
};

// ---------------------------------------------------------------- the tea

const offeredRoutes = (g: G) => (['springfield', 'albany'] as PlaceId[]).filter((id) => !g.routes.some((r) => r.to === id));
const trade: Step = {
  text: 'Trade by road with Springfield and Albany',
  done: (g, s) => !offeredRoutes(g).length || (s.t > 0 && !offering(g, 'trade', offeredRoutes(g))),
  goal(g) {
    const q = bargain(g, offeredRoutes(g), 'trade', (name) => `Open a road trade with ${name}`);
    return q ?? (built(g, 'post') ? null : build('post', 'Build a trading post'));
  },
};
const NATIONS: PlaceId[] = ['massachusett', 'nipmuc', 'mohican', 'mohawk', 'oneida'];
const befriended = (g: G) => g.nations.some((n) => n.allied || n.standing >= NATION.friend);
const friend: Step = {
  text: 'Win the friendship of one nation',
  done: (g, s) => befriended(g) || (s.t > 0 && !offering(g, 'gift', NATIONS)),
  goal: (g) => bargain(g, NATIONS, 'gift', (name) => `Take a gift to the ${name}`),
};

/** where the tea parties must get to, and the beat the sentries walk in front of it */
const QUAY: P[] = [{ x: 120.5, y: 88.5 }, { x: 120.5, y: 95.5 }, { x: 119.5, y: 101.5 }];
const BEATS: [P, P][] = [[{ x: 117.5, y: 84.5 }, { x: 118.5, y: 96.5 }], [{ x: 121.5, y: 104.5 }, { x: 118.5, y: 92.5 }]];

const tea: Step = {
  text: 'Get three townsfolk to the tea unseen',
  enter(g, s) {
    const at = mouth(g);
    [-4, 0, 4].forEach((dy, i) => { s.v[`t${i}`] = launch(g, 'brig', 'foe', { x: at.x + 2, y: at.y + dy }, 0).id; });
    BEATS.forEach(([a], i) => { s.v[`g${i}`] = band(g, 'marines', a, 6, { peace: true, name: 'Watchman' }).id; });
    note(g, 'Three tea ships lie at the wharf. Yours must reach them unseen.', 'plain', at);
  },
  tick(g, s, dt) {
    BEATS.forEach(([a, b], i) => {
      const c = spawned(g, s, `g${i}`);
      if (!c) return;
      const to = openTile(g, Math.floor((s.v[`l${i}`] ? a : b).x), Math.floor((s.v[`l${i}`] ? a : b).y));
      if (toward(c, to, 0.7 * dt)) s.v[`l${i}`] = s.v[`l${i}`] ? 0 : 1;
    });
    const guards = BEATS.map((_, i) => spawned(g, s, `g${i}`)).filter((c): c is C => !!c);
    for (const v of g.villagers) {
      if (!QUAY.some((p, i) => !s.v[`q${i}`] && dist(v, spot(g, p)) < 7)) continue;
      if (guards.some((c) => dist(c, v) <= 1.8) && v.job.do === 'go' && QUAY.some((p) => dist((v.job as { to: P }).to, spot(g, p)) < 1.5)) {
        send(v, { x: 111.5, y: 95.5 });
        note(g, 'One of yours is seen and turns back.', 'bad', v);
      }
    }
    QUAY.forEach((p, i) => {
      const v = g.villagers.find((q) => dist(q, spot(g, p)) <= 1.4);
      if (!v || s.v[`q${i}`]) return;
      s.v[`q${i}`] = 1;
      send(v, { x: 111.5, y: 95.5 });
      note(g, 'Aboard. Chests are going over the side.', 'good', p);
    });
  },
  done(g, s) {
    if (!QUAY.every((_, i) => s.v[`q${i}`])) return false;
    for (const i of [0, 1, 2]) { const q = shipById(g, s.v[`t${i}`]); if (q) sink(g, q); }
    for (const i of [0, 1]) { const c = spawned(g, s, `g${i}`); if (c) g.companies.splice(g.companies.indexOf(c), 1); }
    return true;
  },
  goal(g, s) {
    const i = QUAY.findIndex((_, k) => !s.v[`q${k}`]);
    return i < 0 ? null : sendVillager(g, spot(g, QUAY[i]), 'Send someone to a tea ship');
  },
  marks: (g, s) => QUAY.map((p, i) => mark(`tea${i}`, spot(g, p), 'goal', 'Tea ship', s.v[`q${i}`] === 1)),
};

/** an escorted wagon that someone has built over is dragged clear, and its company is not left waited for */
function convoy(step: Step): Step {
  return sure({
    ...step,
    tick(g, s, dt) {
      const w = cartById(g, s.v.cart);
      if (w) { const at = spot(g, w); if (dist(at, w) > 1.2) { w.x = at.x; w.y = at.y; w.path = []; } }
      step.tick!(g, s, dt);
    },
  });
}

/** the road inland: a camp, a ford, a pass with someone in it */
const CAMPSITE: P = { x: 56, y: 90 };
const pitch: Step = {
  text: 'Take an expedition inland and pitch camp',
  enter(g) { note(g, 'Nobody has a good road north and west. Go and find one.', 'plain', CAMPSITE); },
  done: (g) => dug(g, spot(g, CAMPSITE)),
  goal: (g) => digAt(g, 'tea', 0, spot(g, CAMPSITE), 'Pitch camp at the mark'),
  marks: (g) => [mark('camp', spot(g, CAMPSITE), 'stand', 'Camp here', dug(g, spot(g, CAMPSITE)))],
};
const FORDING: P = { x: 59.5, y: 74.5 };
const ford: Step = sure({
  text: 'Find the ford over the Connecticut',
  done: (g) => atSpot(g, spot(g, FORDING), 3.5),
  goal: (g) => march(g, spot(g, FORDING), 'March north to the ford', 2.5),
  marks: (g) => [mark('ford', spot(g, FORDING), 'goal', 'The ford')],
});
const PASS: P = { x: 46, y: 62 };
const pass = rout('tea', 0, 'Clear the blocked pass', (g) => [band(g, 'robbers', PASS, 8, { name: 'Men in the pass' })]);
const packs = convoy(escort('Bring the pack wagon back from the pass', { x: 48, y: 66 }, { x: 66, y: 96 }, { x: 55, y: 80 }, 6, 150, 'furs and flour'));

const teaParty: ChapterDef = {
  id: 'tea', age: 3, place: 'springfield', after: ['kingstreet', 'pittpacket'], reward: { food: 150, coin: 100 },
  steps: [
    sure(reachStep('springfield', 'March a company to Springfield')),
    sure(robbery('Catch the robbers on the Connecticut road', { x: 58, y: 96 }, { x: 46, y: 108 }, [7, 6])),
    sure(reachStep('albany', 'Go on to the Hudson at Albany')),
    trade, friend, tea, answer('tea'),
    pitch, ford, pass, packs,
    raiseStep('longwharf', 'Set Long Wharf in order'),
  ],
};

// ---------------------------------------------------------------- the drawbridge

const spy: Step = {
  text: 'Send out your first spy',
  done: (g, s) => g.spy.state === 'away' || !!g.spy.report || (s.t > 0 && g.spy.state === 'none' && !offering(g, 'spy-watch')),
  goal: (g) => bargain(g, g.places.map((p) => p.id), 'spy-watch', () => 'Send a spy to watch'),
};

/** guns and powder lying in barns round the town, and the deeper barns to hide them in */
const CACHES: P[] = [{ x: 98.5, y: 88.5 }, { x: 99.5, y: 105.5 }, { x: 94.5, y: 97.5 }, { x: 104.5, y: 77.5 }];
const BARNS: P[] = [{ x: 101.5, y: 111.5 }, { x: 90.5, y: 99.5 }];
const barn = (g: G, p: P) => spot(g, [...BARNS].sort((a, b) => dist(p, a) - dist(p, b))[0]);

/** 0 lying there, 1 being carried, 2 hidden, 3 taken */
const guns: Step = {
  text: 'Hide the four guns before the column comes',
  enter(g) { note(g, 'Word is that regulars will search the barns for cannon.', 'bad', CACHES[3]); },
  tick(g, s) {
    CACHES.forEach((p, i) => {
      const state = s.v[`c${i}`] ?? 0;
      if (state === 0) {
        const v = g.villagers.find((q) => dist(q, spot(g, p)) <= 1.4 && g.x.war.loads[q.id] === undefined);
        if (v) { s.v[`c${i}`] = 1; s.v[`w${i}`] = v.id; g.x.war.loads[v.id] = i; send(v, barn(g, p)); }
      } else if (state === 1) {
        const v = g.villagers.find((q) => q.id === s.v[`w${i}`]);
        if (!v) { s.v[`c${i}`] = 0; return; }
        const to = barn(g, p);
        if (dist(v, to) <= 1.6) { s.v[`c${i}`] = 2; delete g.x.war.loads[v.id]; note(g, 'A gun is under the hay.', 'good', to); }
        else if (v.job.do !== 'go' && v.job.do !== 'shelter') send(v, to);
      }
    });
    // the column: out from the north after a while, to each cache still lying there
    if (s.t < 80) return;
    if (!s.v.col) { s.v.col = band(g, 'regulars', { x: 112, y: 68 }, 12, { peace: true, name: 'Search column' }).id; note(g, 'The search column has marched.', 'bad', { x: 112, y: 70 }); }
    const col = spawned(g, s, 'col');
    if (!col) return;
    const next = [3, 0, 2, 1].find((i) => !s.v[`c${i}`]);
    if (next === undefined) return;
    if (dist(col, CACHES[next]) <= 2) {
      s.v[`c${next}`] = 3;
      g.stores.powder = Math.max(0, g.stores.powder - 10);
      note(g, 'The regulars have found a gun.', 'bad', CACHES[next]);
    } else if (!col.march || dist(col.march, CACHES[next]) > 3) { col.march = openTile(g, Math.floor(CACHES[next].x), Math.floor(CACHES[next].y)); halt(col); }
  },
  done: (_, s) => CACHES.every((_, i) => (s.v[`c${i}`] ?? 0) >= 2),
  goal(g, s) {
    const i = [3, 0, 2, 1].find((k) => !s.v[`c${k}`]);
    return i === undefined ? { id: 'watch', text: 'The guns are on their way', lead: { open: 'look', at: BARNS[0] } }
      : sendVillager(g, spot(g, CACHES[i]), 'Send someone for a hidden gun', (v) => g.x.war.loads[v.id] === undefined);
  },
  marks: (g, s) => [
    ...CACHES.map((p, i) => mark(`gun${i}`, spot(g, p), 'gun', s.v[`c${i}`] === 3 ? 'Found' : 'A gun', (s.v[`c${i}`] ?? 0) >= 2)),
    ...BARNS.map((p, i) => mark(`barn${i}`, spot(g, p), 'hide', 'Hide them here')),
  ],
};

const BRIDGE: P = { x: 112.5, y: 81.5 };
const bridge: Step = sure({
  text: 'Raise the bridge and hold it',
  enter(g, s) {
    s.v.col = band(g, 'regulars', { x: 112, y: 66 }, 14, { march: { x: 112, y: 86 }, peace: true, name: 'Leslie\'s column' }).id;
    note(g, 'A column is marching on the drawbridge. Nobody has fired.', 'bad', BRIDGE);
  },
  tick(g, s, dt) {
    const col = spawned(g, s, 'col');
    if (!col) return;
    if (s.v.back) {
      // should something bar their way home, they are gone from sight all the same
      s.v.going = (s.v.going ?? 0) + dt;
      if (s.v.going > 45) g.companies.splice(g.companies.indexOf(col), 1);
      return;
    }
    if (col.doing === 'hold' && atSpot(g, col, 3)) s.v.stood = (s.v.stood ?? 0) + dt;
    if ((s.v.stood ?? 0) >= 20) {
      s.v.back = 1;
      col.march = openTile(g, 112, 66);
      // going home: nobody standing near holds them now
      g.x.war.flags[`back${col.id}`] = 1;
      halt(col);
      note(g, 'The standoff ends. They march away.', 'good', BRIDGE);
    }
  },
  done(g, s) {
    if (spawned(g, s, 'col')) return false;
    if (!s.v.back) { g.stores.coin = Math.max(0, g.stores.coin - 50); note(g, 'They crossed the bridge, then marched back. The upset cost 50 coin.', 'bad', HOME); }
    return true;
  },
  goal: (g, s) => (s.v.back ? { id: 'watch', text: 'Watch them go', lead: { open: 'look', at: BRIDGE } } : march(g, { x: BRIDGE.x, y: BRIDGE.y }, 'Stand a company on the drawbridge', 2)),
  marks: () => [mark('bridge', BRIDGE, 'stand', 'Hold here')],
});

/** two columns at once and only one store can be got away: whichever someone reaches first */
const TWO: { at: P; name: string; from: P; gain: Partial<Record<'food' | 'powder', number>> }[] = [
  { at: { x: 97.5, y: 99.5 }, name: 'the powder', from: { x: 87, y: 94 }, gain: { powder: 30 } },
  { at: { x: 104.5, y: 108.5 }, name: 'the corn', from: { x: 106, y: 118 }, gain: { food: 180 } },
];
const COVER: P = { x: 110.5, y: 100.5 };
const columns: Step = {
  text: 'Two columns are out: save one store',
  enter(g, s) {
    TWO.forEach((q, i) => { s.v[`c${i}`] = band(g, 'regulars', q.from, 10, { march: q.at, peace: true, name: 'Search column' }).id; });
    note(g, 'Two search columns have marched. The powder or the corn: there is time for one.', 'bad', TWO[0].at);
  },
  tick(g, s) {
    if (s.v.pick === undefined) {
      TWO.forEach((q, i) => {
        if (s.v.pick !== undefined) return;
        const v = g.villagers.find((w) => dist(w, spot(g, q.at)) <= 1.6);
        if (!v) return;
        s.v.pick = i; s.v.w = v.id;
        send(v, spot(g, COVER));
        note(g, `You save ${q.name}. The other must go.`, 'good', q.at);
      });
      return;
    }
    const v = g.villagers.find((w) => w.id === s.v.w);
    if (!v) delete s.v.pick;
    else if (dist(v, spot(g, COVER)) <= 2) s.v.in = 1;
    else if (v.job.do !== 'go' && v.job.do !== 'shelter') send(v, spot(g, COVER));
  },
  done(g, s) {
    if (!s.v.in) return false;
    const got = TWO[s.v.pick].gain;
    for (const k of Object.keys(got) as (keyof typeof got)[]) g.stores[k] += got[k]!;
    for (const i of [0, 1]) { const c = spawned(g, s, `c${i}`); if (c) g.companies.splice(g.companies.indexOf(c), 1); }
    note(g, `${TWO[s.v.pick].name[0].toUpperCase()}${TWO[s.v.pick].name.slice(1)} is safe. The columns march off with the rest.`, 'plain', COVER);
    return true;
  },
  goal(g, s) {
    return s.v.pick === undefined ? sendVillager(g, spot(g, TWO[0].at), 'Send someone: the powder or the corn') : look('Get it under cover', spot(g, COVER));
  },
  marks: (g, s) => (s.v.pick === undefined ? TWO.map((q, i) => mark(`two${i}`, spot(g, q.at), 'gun', i ? 'The corn' : 'The powder')) : [mark('cover', spot(g, COVER), 'hide', 'Hide it here')]),
};

/** the port is shut and the country sends what it can: someone leads each cart in */
const AID: P[] = [{ x: 96.5, y: 93.5 }, { x: 112.5, y: 104.5 }, { x: 112.5, y: 76.5 }];
const neighbours: Step = {
  text: 'Lead in the carts your neighbours send',
  enter(g, s) {
    AID.forEach((p, i) => { s.v[`k${i}`] = cart(g, 'wagon', spot(g, p), 'food from the neighbours').id; });
    note(g, 'Carts from the country are waiting at three road ends.', 'good', AID[0]);
  },
  tick(g, s, dt) {
    AID.forEach((p, i) => {
      const w = cartById(g, s.v[`k${i}`]);
      if (!w) return;
      if (!s.v[`m${i}`] && g.villagers.some((v) => dist(v, w) <= 2)) s.v[`m${i}`] = 1;
      if (!s.v[`m${i}`] || !roll(g, w, spot(g, { x: 112, y: 95 }), 1.3, dt)) return;
      dropCart(g, w.id);
      g.stores.food += 80;
      note(g, 'A cart is in: 80 food.', 'good', w);
    });
  },
  done: (g, s) => AID.every((_, i) => !cartById(g, s.v[`k${i}`])),
  goal(g, s) {
    const i = AID.findIndex((_, k) => !s.v[`m${k}`] && cartById(g, s.v[`k${k}`]));
    return i < 0 ? look('The carts are coming in', { x: 112, y: 95 }) : sendVillager(g, spot(g, AID[i]), 'Send someone to lead a cart in');
  },
  marks: (g, s) => AID.flatMap((_, i) => { const w = cartById(g, s.v[`k${i}`]); return w ? [mark(`aid${i}`, w, 'goal', 'Food cart', !!s.v[`m${i}`])] : []; }),
};

const salem: ChapterDef = {
  id: 'salem', age: 3, place: null, after: ['tea'], reward: { powder: 60, coin: 100 },
  steps: [
    {
      ...convoy(escort('Bring the cattle in by road: the port is shut', { x: 84, y: 95 }, { x: 103, y: 92 }, { x: 93, y: 95 }, 6, 250, 'cattle')),
    },
    spy, guns, bridge, answer('salem'),
    columns, neighbours, raiseStep('warehouse', 'Build a warehouse for what is sent'),
    cargo('Slip a boat past the closed harbour', { x: 150, y: 90 }, null, [[{ x: 137, y: 82 }, { x: 137, y: 100 }], [{ x: 144, y: 84 }, { x: 144, y: 102 }]], null, 100),
  ],
};
const shut = salem.steps[0];
const inner = shut.enter!;
shut.enter = (g: G, s: Scene) => {
  g.x.war.flags.closed = 1;
  for (const r of g.routes.filter((q) => q.by === 'ship')) closeRoute(g, r.to);
  inner(g, s);
};

// ---------------------------------------------------------------- the Lexington road

/** stone walls along the way back, and the way the column takes */
const WALLS: P[] = [{ x: 97.5, y: 87.5 }, { x: 101.5, y: 83.5 }, { x: 104.5, y: 79.5 }, { x: 108.5, y: 77.5 }];
const TOWNS: PlaceId[] = ['lexington', 'charlestown', 'dorchester'];

const riders: Step = {
  text: 'Send riders to three towns before the column is out',
  tick(g, s) {
    for (const id of TOWNS) {
      if (s.v[id] || !riderArrived(g, id)) continue;
      s.v[id] = 1;
      g.x.war.flags[`warned_${id}`] = 1;
    }
  },
  // those not reached in time send nobody
  done: (g, s) => s.t >= 120 || TOWNS.every((id) => riderArrived(g, id)),
  goal(g) {
    const next = offering(g, 'rider', TOWNS.filter((id) => !riderArrived(g, id) && placeActs(g, id).some((a) => a.id === 'rider' && a.can.ok)));
    return next ? actGoal(next, 'rider', `Send a rider to ${g.places.find((p) => p.id === next)!.name}`) : { id: 'watch', text: 'The riders are away', lead: null };
  },
  marks: (g) => TOWNS.map((id) => mark(id, g.places.find((p) => p.id === id)!, 'goal', 'Warn them', riderArrived(g, id))),
};

/** first the stores at Concord, out of the way */
const CONCORD: P[] = [{ x: 85.5, y: 89.5 }, { x: 88.5, y: 85.5 }, { x: 83.5, y: 95.5 }];
const LOFT: P = { x: 90.5, y: 99.5 };
const stores: Step = {
  text: 'Get your stores at Concord out of the way',
  enter(g) { note(g, 'The regulars mean to march on Concord. Get your stores away.', 'bad', CONCORD[0]); },
  tick(g, s) {
    CONCORD.forEach((p, i) => {
      const state = s.v[`c${i}`] ?? 0;
      if (state === 0) {
        const v = g.villagers.find((q) => dist(q, spot(g, p)) <= 1.6 && g.x.war.loads[q.id] === undefined);
        if (v) { s.v[`c${i}`] = 1; s.v[`w${i}`] = v.id; g.x.war.loads[v.id] = i; send(v, spot(g, LOFT)); }
      } else if (state === 1) {
        const v = g.villagers.find((q) => q.id === s.v[`w${i}`]);
        if (!v) s.v[`c${i}`] = 0;
        else if (dist(v, spot(g, LOFT)) <= 2) { s.v[`c${i}`] = 2; delete g.x.war.loads[v.id]; g.stores.powder += 10; note(g, 'A load is safe away.', 'good', LOFT); }
        else if (v.job.do !== 'go' && v.job.do !== 'shelter') send(v, spot(g, LOFT));
      }
    });
  },
  done: (_, s) => CONCORD.every((_, i) => s.v[`c${i}`] === 2),
  goal(g, s) {
    const i = CONCORD.findIndex((_, k) => !s.v[`c${k}`]);
    return i < 0 ? look('The loads are on their way', spot(g, LOFT)) : sendVillager(g, spot(g, CONCORD[i]), 'Send someone for a load', (v) => g.x.war.loads[v.id] === undefined);
  },
  marks: (g, s) => [...CONCORD.map((p, i) => mark(`con${i}`, spot(g, p), 'gun', 'Stores', s.v[`c${i}`] === 2)), mark('loft', spot(g, LOFT), 'hide', 'Take them here')],
};

/** then the bridge */
const NORTHBRIDGE: P = { x: 90, y: 88 };
const concord: Step = sure({
  text: 'Drive them back at the North Bridge',
  enter(g, s) {
    s.v.c = band(g, 'regulars', { x: 90, y: 78 }, 10, { march: NORTHBRIDGE, name: 'Regulars' }).id;
    note(g, 'Regulars are at Concord\'s North Bridge.', 'bad', NORTHBRIDGE);
  },
  done(g, s) { const c = spawned(g, s, 'c'); return !c || c.doing === 'leave'; },
  goal(g, s) {
    const c = spawned(g, s, 'c');
    if (!c) return null;
    return townCompanies(g).some((q) => dist(q, c) <= 9) ? assault(g, 'lexington', 0, c, 'Drive them from the bridge') : march(g, spot(g, NORTHBRIDGE), 'March to the North Bridge', 3);
  },
  marks: (g, s) => { const c = spawned(g, s, 'c'); return [mark('nb', spot(g, NORTHBRIDGE), 'stand', 'The North Bridge'), ...(c ? [mark('nbfoe', c, 'danger', 'Regulars')] : [])]; },
});

/** and last, the town shut: two works across the Neck */
const SHUT: P[] = [{ x: 108, y: 84 }, { x: 116, y: 84 }];
const closeNeck: Step = {
  text: 'Close the Neck behind them',
  done: (g) => SHUT.every((p) => dug(g, spot(g, p))),
  goal(g) {
    const p = SHUT.find((q) => !dug(g, spot(g, q)));
    return p ? digAt(g, 'lexington', 0, spot(g, p), 'Dig a work across the Neck') : null;
  },
  marks: (g) => SHUT.map((p, i) => mark(`shut${i}`, spot(g, p), 'stand', 'Dig here', dug(g, spot(g, p)))),
};

const onWalls = (g: G) => townCompanies(g).filter((c) => WALLS.some((w) => dist(c, w) <= 3));
const muster: Step = {
  text: 'Muster: put two companies behind the road walls',
  enter(g) { g.x.war.cover.push(...WALLS.map((w) => ({ ...w }))); },
  done: (g) => onWalls(g).length >= 2,
  goal(g): Goal | null {
    if (townCompanies(g).length < 2) {
      const post = g.buildings.find((b) => b.type === 'garrison' && working(b));
      if (!post) return build('garrison', 'Build a garrison house');
      if (post.queue.length) return { id: 'hold', text: 'The company is mustering', lead: { open: 'look', at: mid(post) } };
      if (trainCost(g, 'company').can.ok) return { id: 'company', text: 'Raise a second company', lead: { open: 'select', id: post.id } };
      // never a tap that does nothing: say what is wanting, room or stores
      const p = pop(g);
      if (p.now + POP.company > p.max) return staked(g, 'house') ?? build('house', 'Build a house: no room for recruits');
      const short = g.stores.food < (COMPANY.cost.food ?? 0) ? 'food' : 'coin';
      return { id: 'save', text: `Gather ${short} for a company`, lead: { open: 'workers', store: short } };
    }
    const there = onWalls(g);
    const spot = WALLS[there.length ? 2 : 0];
    return march(g, spot, 'Put a company behind a wall', 2, there);
  },
  marks: () => WALLS.map((w, i) => mark(`wall${i}`, w, 'cover', 'Stone wall')),
};

/** the column's way home, in legs */
const ROUTE: P[] = [{ x: 99, y: 85 }, { x: 105, y: 80 }, { x: 112, y: 75 }];
const WAVES = [[12], [11, 11], [12, 12], [14, 12]];
const GAP = 80;

const road: Step = {
  text: 'Fight them wall to wall back to Charlestown',
  enter(g) {
    note(g, 'Regulars are on the road from Concord.', 'bad', { x: 92, y: 92 });
    // each town warned in time sends its own men
    TOWNS.forEach((id, i) => {
      if (!g.x.war.flags[`warned_${id}`]) return;
      const c = newCompany(g, 'town', 'minutemen', openTile(g, Math.floor(WALLS[i].x), Math.floor(WALLS[i].y) + 1), 9);
      c.name = `${g.places.find((p) => p.id === id)!.name} men`;
      g.companies.push(c);
      g.x.war.flags[`help${i}`] = c.id;
    });
  },
  tick(g, s) {
    const due = Math.min(WAVES.length, 1 + Math.floor(s.t / GAP));
    while ((s.v.wave ?? 0) < due) {
      const w = s.v.wave ?? 0;
      WAVES[w].forEach((n, i) => {
        const c = band(g, 'regulars', { x: 91 + i * 2, y: 93 + i }, n, { march: ROUTE[0], name: 'Regulars' });
        s.v[`m${w}_${i}`] = c.id;
      });
      s.v.wave = w + 1;
    }
    // leg by leg
    WAVES.forEach((list, w) => list.forEach((_, i) => {
      const key = `m${w}_${i}`, c = spawned(g, s, key);
      if (!c || c.doing === 'leave') return;
      const leg = s.v[`l${key}`] ?? 0;
      if (leg < ROUTE.length - 1 && dist(c, ROUTE[leg]) < 3) { s.v[`l${key}`] = leg + 1; c.march = openTile(g, ROUTE[leg + 1].x, ROUTE[leg + 1].y); halt(c); }
    }));
  },
  done(g, s) {
    if ((s.v.wave ?? 0) < WAVES.length) return false;
    if (WAVES.some((list, w) => list.some((_, i) => { const c = spawned(g, s, `m${w}_${i}`); return c && c.doing !== 'leave'; }))) return false;
    for (const i of [0, 1, 2]) {
      const id = g.x.war.flags[`help${i}`];
      const at = g.companies.findIndex((c) => c.id === id);
      if (at >= 0) g.companies.splice(at, 1);
    }
    note(g, 'The column is back under the guns of its ships. The country is up in arms.', 'good', ROUTE[2]);
    return true;
  },
  goal: (g) => march(g, WALLS[1], 'Line the walls', 3) ?? null,
  marks: (g, s) => [...WALLS.map((w, i) => mark(`wall${i}`, w, 'cover', 'Stone wall')), ...WAVES.flatMap((list, w) => list.map((_, i) => spawned(g, s, `m${w}_${i}`)).filter((c): c is C => !!c).map((c) => mark(`col${c.id}`, c, 'danger', 'Regulars')))],
};

const lexington: ChapterDef = {
  id: 'lexington', age: 4, place: 'lexington', reward: { powder: 80, food: 150 },
  steps: [answer('lexington'), riders, stores, concord, muster, road, closeNeck],
};
const first = lexington.steps[0];
const ask = first.enter!;
first.enter = (g: G, s: Scene) => {
  // the war ends the quartering
  g.x.war.flags.quartered = 0;
  g.companies = g.companies.filter((c) => !c.peace);
  ask(g, s);
};

export const RISING: ChapterDef[] = [kingstreet, teaParty, salem, lexington];
