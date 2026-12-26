/** Chapters 8 and 9: the fort on the lake, and the ring round the harbour. */
import type { P, Ship } from '../types';
import { launch, shipById, sink } from './boats';
import { halt, toward } from './path';
import { boats, fishers, keepSailing, mouth, orderShip, spawned } from './scenery';
import { dist, fx, note, townCompanies } from './state';
import { actGoal, answer, build, buildStep, built, look, mark, offering, type ChapterDef, type Step } from './steps';
import { band, bandAlive } from './war';
import { assault, at, detail, digAt, dug, rout, send, spot, standing, visit } from './warsteps';

// ---------------------------------------------------------------- Ticonderoga

const GUIDE: P = { x: 42, y: 84 };
const TRAIL: P[] = [{ x: 38, y: 66 }, { x: 34, y: 50 }, { x: 40, y: 36 }];
const BOATS: P[] = [{ x: 40, y: 27 }, { x: 33, y: 28 }];

const trailFight = rout('ticonderoga', 0, 'Drive the patrol off the forest trail', (g) => [
  band(g, 'regulars', { x: 40, y: 58 }, 8, { name: 'Trail patrol' }),
  band(g, 'canadians', { x: 32, y: 56 }, 7, { name: 'Scouts for the garrison' }),
]);

const BEATS: [P, P][] = [[{ x: 21, y: 25 }, { x: 28, y: 25 }], [{ x: 36, y: 22 }, { x: 30, y: 26 }]];
const GATE: P = { x: 28, y: 22 };

/** by night: past the sentries and break the gate. Those who are seen have a fight on their hands first. */
const gate: Step = {
  text: 'By night: get past the sentries to the gate',
  enter(g, s) {
    g.night = true;
    BEATS.forEach(([a], i) => { s.v[`g${i}`] = band(g, 'marines', a, 6, { peace: true, name: 'Sentry' }).id; });
    at(g, 'ticonderoga').hp = at(g, 'ticonderoga').maxHp;
    note(g, 'Night falls on the lake. Sentries walk before the gate.', 'plain', GATE);
  },
  tick(g, s, dt) {
    const fort = at(g, 'ticonderoga');
    BEATS.forEach(([a, b], i) => {
      const c = spawned(g, s, `g${i}`);
      if (!c || !c.peace) return;
      if (toward(c, spot(g, s.v[`l${i}`] ? a : b), 0.6 * dt)) s.v[`l${i}`] = s.v[`l${i}`] ? 0 : 1;
      if (townCompanies(g).some((q) => q.men >= 1 && dist(q, c) <= 4)) {
        c.peace = false;
        note(g, 'A sentry has seen you.', 'bad', c);
      }
    });
    for (const c of townCompanies(g)) {
      if (dist(c, GATE) > 3.2 || c.men < 1 || c.doing === 'march') continue;
      fort.hp = Math.max(0, fort.hp - c.men * (c.skills?.includes('pioneers') ? 1.6 : 0.8) * dt);
      if (g.x.tick % 15 === 0) fx(g, { t: 'shot', from: c, to: GATE, side: 'town' });
    }
  },
  done(g, s) {
    if (at(g, 'ticonderoga').hp > 0) return false;
    // the garrison, woken in the dark, gives up the fort
    for (const i of [0, 1]) { const c = spawned(g, s, `g${i}`); if (c) g.companies.splice(g.companies.indexOf(c), 1); }
    const fort = at(g, 'ticonderoga');
    fort.holder = 'town'; fort.men = 0; fort.taken = true; fort.known = true;
    g.night = false;
    note(g, 'The gate is down. The fort is ours.', 'good', GATE);
    return true;
  },
  goal(g, s) {
    const seen = [0, 1].map((i) => spawned(g, s, `g${i}`)).find((c) => c && !c.peace && c.doing !== 'leave');
    if (seen) return assault(g, 'ticonderoga', 0, seen, 'Deal with the sentry');
    return send(g, 'ticonderoga', 0, GATE, 'Creep up to the gate', 3) ?? look('Break in the gate', GATE);
  },
  marks: (g) => [mark('gate', GATE, 'goal', 'The gate', at(g, 'ticonderoga').hp <= 0)],
};

const STORES: P[] = [{ x: 23, y: 20 }, { x: 33, y: 18 }, { x: 28, y: 14 }];
const ticonderoga: ChapterDef = {
  id: 'ticonderoga', age: 4, place: 'ticonderoga', after: ['lexington'], reward: { coin: 150, powder: 40 },
  steps: [
    // prepare
    buildStep('powdermill', 'Build a powder mill'),
    visit('ticonderoga', 0, 'March west and take on a guide', [GUIDE], 'Your guide'),
    visit('ticonderoga', 0, 'Follow the guide up the forest trail', TRAIL.slice(0, 1), 'Trail camp'),
    trailFight,
    visit('ticonderoga', 0, 'Go on north to the lake', TRAIL.slice(1), 'Trail camp'),
    visit('ticonderoga', 0, 'Find two boats along the shore', BOATS, 'A boat'),
    // the night
    gate,
    // follow up
    visit('ticonderoga', 0, 'Search the fort for cannon', STORES, 'Cannon'),
    rout('ticonderoga', 0, 'Clear the road home of plunderers', (g) => [
      band(g, 'robbers', { x: 30, y: 36 }, 9, { name: 'Plunderers' }),
      band(g, 'robbers', { x: 34, y: 40 }, 9, { name: 'Plunderers' }),
    ]),
    answer('ticonderoga'),
  ],
};

// ---------------------------------------------------------------- the siege

/** three places that shut the town's landward and water sides */
const RING_POSTS: P[] = [{ x: 108, y: 76 }, { x: 117, y: 109 }, { x: 98, y: 94 }];
const SORTIES: P[] = [{ x: 112, y: 62 }, { x: 122, y: 118 }, { x: 80, y: 86 }];

/** works the player has dug, with a sortie coming out against each */
const works: Step = {
  text: 'Ring the harbour with three breastworks',
  done: (g) => RING_POSTS.every((p) => dug(g, p)),
  goal(g) {
    const c = detail(g, 'siege', 0, RING_POSTS[0]);
    const p = RING_POSTS.filter((q) => !dug(g, q)).sort((a, b) => (c ? dist(a, c) - dist(b, c) : 0))[0];
    return p ? digAt(g, 'siege', 0, p, 'Dig a breastwork at the mark') : null;
  },
  marks: (g) => RING_POSTS.map((p, i) => mark(`work${i}`, spot(g, p), 'stand', 'Dig here', dug(g, p))),
};

const ISLES: P[] = [{ x: 139, y: 88 }, { x: 142, y: 111 }];
const LIGHT: P = { x: 138, y: 101 };
const PATROL: [P, P][] = [[{ x: 137, y: 80 }, { x: 137, y: 94 }], [{ x: 138, y: 108 }, { x: 148, y: 108 }]];

/** whaleboats in the dark: there and back, keeping clear of the guard boats */
function night(text: string, targets: P[], label: string, loot: number): Step {
  return {
    text,
    enter(g, s) {
      g.night = true;
      boats(g, 2);
      PATROL.forEach(([a], i) => { s.v[`p${i}`] = launch(g, 'boat', 'foe', a, 8).id; });
    },
    tick(g, s) {
      boats(g, 2);
      PATROL.forEach(([a, b], i) => {
        const p = shipById(g, s.v[`p${i}`]);
        if (!p) return;
        if (!p.to) s.v[`l${i}`] = s.v[`l${i}`] ? 0 : 1;
        keepSailing(g, p, s.v[`l${i}`] ? a : b);
        for (const q of fishers(g)) {
          if (dist(p, q) > 2.5 || (q.to && dist(q.to, mouth(g)) < 2)) continue;
          delete s.v[`c${q.id}`];
          keepSailing(g, q, mouth(g));
          note(g, 'A guard boat has turned you back.', 'bad', q);
        }
      });
      for (const q of fishers(g)) {
        const i = targets.findIndex((p, k) => !s.v[`m${k}`] && dist(q, p) <= 2.5);
        if (i >= 0 && s.v[`c${q.id}`] === undefined) { s.v[`c${q.id}`] = i; keepSailing(g, q, mouth(g)); }
        const carried = s.v[`c${q.id}`];
        if (carried !== undefined && dist(q, mouth(g)) <= 3) {
          s.v[`m${carried}`] = 1;
          delete s.v[`c${q.id}`];
          g.stores.food += loot;
          note(g, 'The boat is home.', 'good', q);
        }
      }
    },
    done(g, s) {
      if (!targets.every((_, i) => s.v[`m${i}`])) return false;
      PATROL.forEach((_, i) => { const p = shipById(g, s.v[`p${i}`]); if (p) sink(g, p); });
      g.night = false;
      return true;
    },
    goal(g, s) {
      const laden = (q: Ship) => s.v[`c${q.id}`] !== undefined;
      const home = fishers(g).find((q) => laden(q) && !(q.to && dist(q.to, mouth(g)) < 3));
      if (home) return orderShip(g, home, mouth(g), 'Bring the whaleboat home');
      const taken = new Set(fishers(g).filter(laden).map((q) => s.v[`c${q.id}`]));
      const i = targets.findIndex((_, k) => !s.v[`m${k}`] && !taken.has(k));
      const idle = fishers(g).filter((q) => !laden(q)).sort((a, b) => dist(a, targets[Math.max(0, i)]) - dist(b, targets[Math.max(0, i)]))[0];
      if (i >= 0 && idle) return orderShip(g, idle, targets[i], text);
      return look('Wait for the boats', mouth(g));
    },
    marks: (g, s) => targets.map((p, i) => mark(`night${i}`, p, 'goal', label, s.v[`m${i}`] === 1)),
  };
}

const inside: Step = {
  text: 'Send a man inside the town',
  done: (g, s) => g.spy.state === 'away' || (s.t > 0 && g.spy.state !== 'ready') || (s.t > 0 && !offering(g, 'spy-watch')),
  goal(g) {
    const where = offering(g, 'spy-watch');
    return where ? actGoal(where, 'spy-watch', 'Send a man inside') : null;
  },
};

/** they come out against all three works, one after another: the player chooses where to stand */
const sorties: Step = {
  text: 'Beat off the sorties against your works',
  tick(g, s, dt) {
    // the garrison bides its time while the works stand empty, though not for ever
    const manned = RING_POSTS.filter((p) => townCompanies(g).some((q) => q.men >= 1 && dist(q, p) <= 8)).length;
    if (s.v.clock || manned >= 2 || s.t > 150) s.v.clock = (s.v.clock ?? 0) + dt;
    RING_POSTS.forEach((p, i) => {
      if (s.v[`b${i}`] === undefined && (s.v.clock ?? 0) >= 5 + i * 45) {
        s.v[`b${i}`] = band(g, i === 2 ? 'grenadiers' : 'regulars', SORTIES[i], 11, { march: p, name: 'Sortie' }).id;
        note(g, 'A sortie is coming out against one of your works.', 'bad', p);
      }
      const c = s.v[`b${i}`] === undefined ? null : bandAlive(g, s.v[`b${i}`]);
      if (!c || c.doing === 'leave' || dist(c, spot(g, p)) > 2.2) return;
      // at the works and nobody behind them: they are slighted
      if (townCompanies(g).some((q) => q.men >= 1 && dist(q, p) <= 6)) return;
      for (const b of g.buildings.filter((q) => q.type === 'breastwork' && dist(q, p) <= 3)) g.buildings.splice(g.buildings.indexOf(b), 1);
      g.rev++;
      c.march = spot(g, SORTIES[i]);
      halt(c);
      note(g, 'They have thrown down your breastwork.', 'bad', p);
    });
  },
  done: (g, s) => s.v.b2 !== undefined && !standing(g, s).length,
  goal(g, s) {
    const foes = standing(g, s);
    for (const [i, p] of RING_POSTS.entries()) {
      const c = detail(g, 'siege', i, p);
      if (!c) continue;
      const foe = [...foes].sort((a, b) => dist(a, c) - dist(b, c))[0];
      const q = foe && dist(foe, c) < 12 ? assault(g, 'siege', i, foe, 'Meet the sortie') : send(g, 'siege', i, p, 'Stand to your works', 3);
      if (q && q.id !== 'watch') return q;
    }
    // whoever is nearest goes after what is left
    const c = detail(g, 'siege', 0, RING_POSTS[0]);
    if (c && foes[0] && c.doing === 'hold') return assault(g, 'siege', 0, foes[0], 'Meet the sortie');
    return look('Watch your works', RING_POSTS[0]);
  },
  marks: (g, s) => [...works.marks!(g, s), ...standing(g, s).map((c) => mark(`foe${c.id}`, c, 'danger', 'Sortie'))],
};

const siege: ChapterDef = {
  id: 'siege', age: 4, place: null, after: ['lexington'], reward: { powder: 40, coin: 100, food: 150 },
  steps: [
    // shut them in
    { text: 'Build a shore battery', done: (g) => built(g, 'battery') >= 1, goal: () => build('battery', 'Build a shore battery') },
    works,
    // the islands
    night('Raid two islands by whaleboat at night', ISLES, 'Stock and hay', 120),
    night('Put out the harbour light by night', [LIGHT], 'The light', 0),
    inside,
    // they strike back
    sorties,
    answer('siege'),
  ],
};

export const LAKE_AND_HARBOUR: ChapterDef[] = [ticonderoga, siege];
