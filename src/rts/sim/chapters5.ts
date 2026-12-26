/** Chapters 12 to 14: one night's work on the Heights, the road from Canada, Saratoga. */
import type { P } from '../types';
import { launch, sink } from './boats';
import { newCompany } from './companies';
import { loseFort } from './enemy';
import { beaten, driveOff, warship } from './navy';
import { oneidaJoin } from './nations';
import { settled, tally, waiting } from './battle';
import { cart, cartById, dropCart, roll } from './scenery';
import { dist, footCompanies, note, townCompanies, type C, type G } from './state';
import { answer, build, buildStep, built, look, mark, type ChapterDef, type Step } from './steps';
import { band, type Scene } from './war';
import { assault, detail, digAt, dug, raiseGoal, rout, send, spot, standing, together, visit } from './warsteps';

const guns = (g: G) => townCompanies(g).filter((c) => c.kind === 'gun');
const march = (c: C, to: P, text: string) => ({ id: 'march', text, lead: { open: 'select' as const, id: c.id }, order: { who: { kind: 'company' as const, id: c.id }, to: { kind: 'ground' as const, x: to.x, y: to.y } } });

/** dig a breastwork at each mark, one company to each */
function works(ch: string, text: string, list: P[]): Step {
  return {
    text,
    done: (g) => list.every((p) => dug(g, p)),
    goal(g) {
      let waiting = null;
      for (const [i, p] of list.entries()) {
        if (dug(g, p)) continue;
        const q = digAt(g, ch, i % 3, p, text);
        if (q && q.id !== 'watch') return q;
        waiting ??= q;
      }
      return waiting ?? look(text, list[0]);
    },
    marks: (g) => list.map((p, i) => mark(`${ch}w${i}`, spot(g, p), 'stand', 'Dig here', dug(g, p))),
  };
}

/** hold against parties that come on in waves: `list` gives each wave's starting points and where they are bound */
function battle(ch: string, text: string, posts: P[], from: P[], waves: ('regulars' | 'grenadiers' | 'marines')[][], size: number, name: string): Step {
  return {
    text,
    enter(g, s) { s.v.n = 0; s.v.wait = 6; },
    tick(g, s, dt) {
      for (const c of standing(g, s)) if (!c.march && c.doing !== 'fight') c.march = spot(g, posts[c.id % posts.length]);
      // the next comes when the last is all but beaten
      if (s.v.n >= waves.length || standing(g, s).length > 0) return;
      s.v.wait -= dt;
      if (s.v.wait > 0) return;
      waves[s.v.n].forEach((kind, i) => {
        const bound = posts[(s.v.n + i) % posts.length];
        s.v[`b${s.v.n * 4 + i}`] = band(g, kind, from[(s.v.n + i) % from.length], size, { march: bound, name }).id;
      });
      note(g, `${name}: ${s.v.n + 1} of ${waves.length} is coming on.`, 'bad', from[s.v.n % from.length]);
      s.v.n++;
      s.v.wait = 25;
    },
    done: (g, s) => s.v.n >= waves.length && !standing(g, s).length,
    goal(g, s) {
      const foes = standing(g, s);
      for (let i = 0; i < 4; i++) {
        const home = posts[i % posts.length];
        const c = detail(g, ch, i, home);
        if (!c) continue;
        const foe = [...foes].sort((a, b) => dist(a, c) - dist(b, c))[0];
        const q = foe && dist(foe, c) < 10 ? assault(g, ch, i, foe, text) : send(g, ch, i, home, text, 3);
        if (q && q.id !== 'watch') return q;
      }
      return look(text, posts[0]);
    },
    marks: (g, s) => [
      ...posts.map((p, i) => mark(`${ch}p${i}`, spot(g, p), 'cover', 'Hold here')),
      ...standing(g, s).map((c) => mark(`foe${c.id}`, c, 'danger', name)),
    ],
  };
}

// ---------------------------------------------------------------- Dorchester Heights

const WEST: P[] = [{ x: 108, y: 72 }, { x: 96, y: 92 }];
const HEIGHTS: P[] = [{ x: 117, y: 104 }, { x: 122, y: 106 }, { x: 119, y: 110 }];
/** where a gun may be laid: each covers a different water or beach, and the player chooses */
const EMPLACEMENTS: P[] = [{ x: 123, y: 102 }, { x: 123, y: 107 }, { x: 121, y: 112 }, { x: 118, y: 101 }, { x: 117, y: 108 }];
const TOWN_STORE: P = { x: 111, y: 96 };
const HEAD: P = { x: 118, y: 105 };
const NECK: P = { x: 112, y: 86 };

const carts: Step = {
  text: 'By night: see four carts up to the Heights',
  enter(g, s) {
    g.night = true;
    for (let i = 0; i < 4; i++) s.v[`c${i}`] = cart(g, 'wagon', spot(g, { x: TOWN_STORE.x - i * 1.5, y: TOWN_STORE.y }), 'works for the Heights').id;
    s.v.b0 = band(g, 'marines', { x: 115, y: 100 }, 8, { name: 'Night patrol' }).id;
    s.v.b1 = band(g, 'marines', { x: 121, y: 109 }, 8, { name: 'Night patrol' }).id;
    note(g, 'Carts are loaded. Hay bales will help hide the noise.', 'plain', TOWN_STORE);
  },
  tick(g, s, dt) {
    for (let i = 0; i < 4; i++) {
      const w = cartById(g, s.v[`c${i}`]);
      if (!w || standing(g, s).some((f) => dist(f, w) < 7)) continue;
      if (townCompanies(g).some((c) => c.men >= 1 && dist(c, w) <= 8) && roll(g, w, spot(g, HEAD), 1, dt)) dropCart(g, w.id);
    }
  },
  done: (g, s) => [0, 1, 2, 3].every((i) => !cartById(g, s.v[`c${i}`])),
  goal(g, s) {
    const w = [0, 1, 2, 3].map((i) => cartById(g, s.v[`c${i}`])).find((q) => q);
    if (!w) return null;
    const foe = standing(g, s).sort((a, b) => dist(a, w) - dist(b, w))[0];
    if (foe && dist(foe, w) < 9) return assault(g, 'dorchester', 0, foe, 'Clear the road for the carts');
    return send(g, 'dorchester', 0, w, 'Stay with the carts', 5) ?? look('The carts are moving', w);
  },
  marks: (g, s) => [mark('head', spot(g, HEAD), 'goal', 'Carts to here'), ...standing(g, s).map((c) => mark(`foe${c.id}`, c, 'danger', 'Patrol'))],
};

/** gun companies and the marks they stand on */
const laid = (g: G) => guns(g).filter((c) => c.doing !== 'march' && EMPLACEMENTS.some((p) => dist(c, spot(g, p)) <= 1.8));

const place: Step = {
  text: 'Place your three guns on the Heights',
  enter(g) {
    const n = g.x.war.flags.guns ?? 3;
    for (let i = guns(g).length; i < n; i++) {
      const c = newCompany(g, 'town', 'gun', spot(g, { x: HEAD.x - 2 + i * 2, y: HEAD.y }), 5);
      c.name = `${['First', 'Second', 'Third'][i] ?? 'Another'} gun`;
      g.companies.push(c);
    }
    note(g, 'The guns are up. Choose where each shall stand.', 'good', HEAD);
  },
  done: (g) => laid(g).length >= Math.min(3, guns(g).length),
  goal(g) {
    const done = laid(g);
    const c = guns(g).find((q) => !done.includes(q) && q.doing !== 'march' && q.reform <= 0);
    if (!c) return look('The guns are going into place', HEAD);
    const open = EMPLACEMENTS.find((p) => !guns(g).some((q) => dist(q.doing === 'march' ? q.post : q, spot(g, p)) <= 1.8));
    return open ? march(c, spot(g, open), 'Lay a gun at one of the marks') : null;
  },
  marks: (g) => EMPLACEMENTS.map((p, i) => mark(`gunpos${i}`, spot(g, p), 'gun', 'Gun position', guns(g).some((c) => dist(c, spot(g, p)) <= 1.8))),
};

const LANDINGS: P[] = [{ x: 124, y: 115 }, { x: 124, y: 96 }];
const ANCHOR: P[] = [{ x: 132, y: 104 }, { x: 131, y: 111 }, { x: 132, y: 96 }];

const assaultOnHeights = battle('dorchester', 'Dawn: hold the Heights and sink their nerve', [HEIGHTS[0], HEIGHTS[1], HEIGHTS[2]], LANDINGS, [['marines', 'regulars'], ['regulars', 'grenadiers'], ['grenadiers', 'marines', 'regulars']], 11, 'Counter attack');
const dawn: Step = {
  ...assaultOnHeights,
  enter(g, s) {
    g.night = false;
    ANCHOR.forEach((p, i) => {
      const ship = launch(g, i ? 'sloopofwar' : 'frigate', 'foe', { x: p.x + 20 + i * 8, y: p.y }, 60);
      ship.to = { ...p };
      s.v[`s${i}`] = ship.id;
    });
    note(g, 'Dawn. The King\'s ships are standing in.', 'bad', ANCHOR[0]);
    note(g, 'In the record a storm stopped the attack. Here you must meet it.', 'plain', ANCHOR[0]);
    assaultOnHeights.enter!(g, s);
  },
  tick(g, s, dt) {
    assaultOnHeights.tick!(g, s, dt);
    // the fleet does not lie there for ever: beaten ashore, it leaves whether or not the guns ever bore on it
    if (assaultOnHeights.done(g, s) && (s.v.fleet = (s.v.fleet ?? 0) + dt) > 120) for (const q of g.ships.filter(warship)) driveOff(g, q);
  },
  done: (g, s) => assaultOnHeights.done(g, s) && !g.ships.some((q) => warship(q) && !beaten(g, q)),
  goal(g, s) {
    // a gun that bears on nothing is worth moving
    const ship = g.ships.find((q) => warship(q) && !beaten(g, q) && !q.to);
    if (ship && !guns(g).some((c) => dist(c, ship) <= 14)) {
      const c = guns(g).find((q) => q.doing !== 'march' && q.reform <= 0);
      const to = [...EMPLACEMENTS].sort((a, b) => dist(a, ship) - dist(b, ship))[0];
      if (c && dist(c, ship) > 14) return march(c, spot(g, to), 'Move a gun to bear on the ships');
    }
    return assaultOnHeights.goal(g, s);
  },
  marks: (g, s) => [...assaultOnHeights.marks!(g, s), ...g.ships.filter(warship).map((q) => mark(`ship${q.id}`, q, 'danger', 'King\'s ship', beaten(g, q)))],
};

const dorchester: ChapterDef = {
  id: 'dorchester', age: 4, place: 'dorchester', after: ['guntrain'], reward: { coin: 200, food: 200 },
  steps: [
    { text: 'Build a second shore battery', done: (g) => built(g, 'battery') >= 2, goal: (g) => (g.buildings.some((b) => b.type === 'battery' && b.built < 1) ? look('The battery is going up', g.buildings.find((b) => b.type === 'battery' && b.built < 1)!) : build('battery', 'Build a second shore battery')) },
    together('dorchester', 'Fire from two sides to draw their eyes', WEST, 'Show yourselves', 60, 20),
    visit('dorchester', 0, 'Cut and bind timber frames in the woods', [{ x: 94, y: 100 }, { x: 88, y: 88 }, { x: 100, y: 112 }], 'Cut here'),
    carts,
    works('dorchester', 'Throw up three works before light', HEIGHTS),
    place,
    dawn,
    rout('dorchester', 0, 'Meet their last landing on the south shore', (g) => [
      band(g, 'marines', { x: 112, y: 118 }, 11, { name: 'Landing party' }),
      band(g, 'marines', { x: 122, y: 116 }, 11, { name: 'Landing party' }),
      band(g, 'grenadiers', { x: 104, y: 120 }, 11, { name: 'Landing party' }),
    ], 2),
    together('dorchester', 'Watch the Neck, the Heights and the harbour until they sail', [NECK, HEIGHTS[1], { x: 108, y: 96 }], 'Watch', 60, 40),
    answer('dorchester'),
  ],
};
const lastLook = dorchester.steps[dorchester.steps.length - 1];
const show = lastLook.enter!;
lastLook.enter = (g, s) => {
  // the fleet is going; nothing is left in the roads
  for (const q of g.ships.filter(warship)) sink(g, q);
  show(g, s);
};

// ---------------------------------------------------------------- the road from Canada

const FELL: P[] = [{ x: 30, y: 30 }, { x: 36, y: 34 }, { x: 26, y: 37 }];
const RIVERFORT: P = { x: 14, y: 64 };
const BENNINGTON: P = { x: 50, y: 48 };
const SARATOGA: P = { x: 30, y: 46 };

/** one deed of a front: done() is asked each step, goal() when the player wants to know */
type Deed = Omit<Step, 'text'>;
const part = (step: Step): Deed => step;
const foesAt = (slot: number, list: [('regulars' | 'canadians' | 'grenadiers'), P, string][]) =>
  rout('northern', slot, list[0][2], (g) => list.map(([kind, p, name]) => band(g, kind, p, 10, { name })));

const wagonsHome: Step = {
  text: 'Bring the captured wagons down to Saratoga',
  enter(g, s) { s.v.cart = cart(g, 'wagon', spot(g, BENNINGTON), 'captured stores').id; },
  tick(g, s, dt) {
    const w = cartById(g, s.v.cart);
    if (w && townCompanies(g).some((c) => c.men >= 1 && dist(c, w) <= 7)) roll(g, w, spot(g, SARATOGA), 1.1, dt);
  },
  done(g, s) {
    const w = cartById(g, s.v.cart);
    if (w && dist(w, spot(g, SARATOGA)) >= 2) return false;
    if (w) dropCart(g, w.id);
    g.stores.food += 300; g.stores.powder += 40;
    return true;
  },
  goal(g, s) {
    const w = cartById(g, s.v.cart);
    return w ? send(g, 'northern', 2, w, 'Escort the captured wagons', 5) ?? look('Escort the captured wagons', w) : null;
  },
};

/** three fronts at once; the player says which to see to first */
const FRONTS: { name: string; at: P; deeds: Deed[] }[] = [
  {
    name: 'The road from the north', at: FELL[0],
    deeds: [
      part(works('northern', 'Fell trees across the north road', FELL.slice(0, 1))),
      part(foesAt(0, [['regulars', { x: 38, y: 24 }, 'Clear their axemen off the road'], ['canadians', { x: 24, y: 26 }, 'Scouts']])),
      part(visit('northern', 0, 'Break the two bridges', [{ x: 36, y: 34 }, { x: 26, y: 37 }], 'Bridge')),
    ],
  },
  {
    name: 'The fort up the Mohawk', at: RIVERFORT,
    deeds: [
      part(visit('northern', 1, 'March up the Mohawk to the fort', [{ x: 22, y: 66 }], 'The way up')),
      part(foesAt(1, [['canadians', { x: 18, y: 62 }, 'Drive off the ambush'], ['canadians', { x: 18, y: 70 }, 'Loyalist party']])),
      part(foesAt(1, [['regulars', { x: 12, y: 60 }, 'See off the besiegers'], ['regulars', { x: 12, y: 68 }, 'Besiegers'], ['grenadiers', { x: 8, y: 64 }, 'Besiegers']])),
    ],
  },
  {
    name: 'The foragers at Bennington', at: BENNINGTON,
    deeds: [
      part(foesAt(2, [['regulars', { x: 52, y: 46 }, 'Break their foraging party'], ['canadians', { x: 48, y: 44 }, 'Foragers']])),
      part(foesAt(2, [['grenadiers', { x: 54, y: 42 }, 'Meet the party sent to help them'], ['regulars', { x: 46, y: 40 }, 'Relief']])),
      part(wagonsHome),
    ],
  },
];

/** each front has its own memory inside the step */
function front(g: G, s: Scene, f: number): { deed: Deed; scene: Scene } | null {
  const n = s.v[`f${f}`] ?? 0;
  const deed = FRONTS[f].deeds[n];
  if (!deed || waiting(g, `northern_${f}`)) return null;
  const war = g.x.war.scene;
  const key = `northern_${f}_${n}`;
  if (!war[key]) { war[key] = { t: 0, v: {} }; deed.enter?.(g, war[key]); }
  return { deed, scene: war[key] };
}

const threeFronts: Step = {
  text: 'Three fronts: the road, the fort, Bennington',
  tick(g, s, dt) {
    FRONTS.forEach((_, f) => {
      const now = front(g, s, f);
      if (!now) return;
      now.scene.t += dt;
      if (!settled(now.scene)) now.deed.tick?.(g, now.scene, dt);
      if (!settled(now.scene) && !now.deed.done(g, now.scene)) return;
      tally(g, now.scene);
      delete g.x.war.scene[`northern_${f}_${s.v[`f${f}`] ?? 0}`];
      s.v[`f${f}`] = (s.v[`f${f}`] ?? 0) + 1;
      if (!front(g, s, f)) note(g, `${FRONTS[f].name}: done.`, 'good', FRONTS[f].at);
    });
  },
  done: (g, s) => FRONTS.every((q, f) => (s.v[`f${f}`] ?? 0) >= q.deeds.length),
  goal(g, s) {
    let waiting = null;
    for (let f = 0; f < FRONTS.length; f++) {
      const now = front(g, s, f);
      if (!now) continue;
      const q = now.deed.goal(g, now.scene);
      if (q && q.id !== 'watch') return q;
      waiting ??= q;
    }
    return waiting;
  },
  marks: (g, s) => FRONTS.flatMap((_, f) => { const now = front(g, s, f); return now?.deed.marks?.(g, now.scene) ?? []; }),
};

const oneida: Step = {
  text: 'Meet the Oneida who take your side',
  enter(g, s) {
    oneidaJoin(g);
    loseFort(g, 'Ticonderoga is lost and Burgoyne is coming for the Hudson.');
    if (!g.companies.some((c) => c.name === 'Oneida company')) {
      const home = g.places.find((p) => p.id === 'oneida')!;
      const c = newCompany(g, 'town', 'allies', spot(g, { x: home.x + 2, y: home.y - 3 }));
      c.name = 'Oneida company';
      g.companies.push(c);
      // they guide whoever goes up the Mohawk
      g.x.war.flags.co_northern_1 = c.id;
    }
  },
  done: (g) => footCompanies(g).some((c) => c.name !== 'Oneida company' && dist(c, g.places.find((p) => p.id === 'oneida')!) <= 9),
  goal: (g) => send(g, 'northern', 0, spot(g, { x: 12, y: 74 }), 'March west to meet the Oneida', 5),
  marks: (g) => [mark('oneida', g.places.find((p) => p.id === 'oneida')!, 'goal', 'Oneida town')],
};

const northern: ChapterDef = {
  id: 'northern', age: 4, place: 'oneida', after: ['dorchester'], reward: { powder: 100, coin: 150 },
  steps: [
    buildStep('lighthouse', 'Set a light on the harbour'),
    { text: 'Muster three companies for the north', done: (g) => footCompanies(g).length >= 3, goal: (g) => raiseGoal(g) },
    oneida, threeFronts, answer('northern'),
  ],
};

// ---------------------------------------------------------------- Saratoga

const LINES: P[] = [{ x: 22, y: 42 }, { x: 27, y: 38 }, { x: 33, y: 39 }, { x: 37, y: 44 }];
const NORTH: P[] = [{ x: 24, y: 22 }, { x: 34, y: 24 }, { x: 40, y: 28 }];

const toHeights: Step = {
  text: 'Bring the army and the guns to the heights',
  enter(g) { note(g, 'Every man who can be spared is wanted on the Hudson.', 'plain', SARATOGA); },
  done: (g) => footCompanies(g).filter((c) => dist(c, SARATOGA) <= 12).length >= 3 && guns(g).filter((c) => dist(c, SARATOGA) <= 12).length >= Math.min(2, guns(g).length),
  tick(g, _, dt) {
    // on the long road north the guns are hauled, not dragged by hand
    for (const c of guns(g)) if (c.doing === 'march' && c.path.length && dist(c, c.post) > 12) { const p = c.path[0], d = dist(c, p); if (d > 1) { c.x += ((p.x - c.x) / d) * 0.7 * dt; c.y += ((p.y - c.y) / d) * 0.7 * dt; } }
  },
  goal(g) {
    const slot = [0, 1, 2, 3].map((i) => ({ i, to: LINES[i] }));
    for (const q of slot) { const c = detail(g, 'saratoga', q.i, q.to); if (c && dist(c, SARATOGA) > 12) { const o = send(g, 'saratoga', q.i, q.to, 'March to the heights', 4); if (o && o.id !== 'watch') return o; } }
    const gun = guns(g).find((c) => c.reform <= 0 && dist(c, SARATOGA) > 12 && !(c.doing === 'march' && dist(c.post, SARATOGA) <= 12));
    if (gun) return march(gun, spot(g, { x: 30, y: 44 }), 'Haul a gun north');
    return look('The army is on the road', SARATOGA);
  },
  marks: (g) => [mark('saratoga', spot(g, SARATOGA), 'goal', 'The heights')],
};

const strike: Step = rout('saratoga', 0, 'Strike back at their redoubts', (g) => [
  band(g, 'grenadiers', { x: 22, y: 28 }, 14, { name: 'Redoubt' }),
  band(g, 'regulars', { x: 26, y: 27 }, 12, { name: 'Redoubt' }),
  band(g, 'grenadiers', { x: 36, y: 30 }, 14, { name: 'Redoubt' }),
  band(g, 'regulars', { x: 40, y: 32 }, 12, { name: 'Redoubt' }),
], 4);

const pursue = (name: string, p: P): Step => rout('saratoga', 0, `Pursue: break their rearguard ${name}`, (g) => [
  band(g, 'regulars', p, 11, { name: 'Rearguard' }),
  band(g, 'grenadiers', { x: p.x + 4, y: p.y }, 11, { name: 'Rearguard' }),
], 4);

const saratoga: ChapterDef = {
  id: 'saratoga', age: 4, place: 'saratoga', after: ['northern'], reward: {}, wins: true,
  steps: [
    { text: 'Muster four companies', done: (g) => footCompanies(g).length >= 4, goal: (g) => raiseGoal(g) },
    toHeights,
    works('saratoga', 'Dig in along the heights', LINES),
    battle('saratoga', 'The first battle: hold the heights', LINES, NORTH, [['regulars', 'regulars'], ['grenadiers', 'regulars'], ['regulars', 'grenadiers', 'regulars']], 12, 'Attack'),
    together('saratoga', 'Shut their foraging roads, both at once', [{ x: 18, y: 32 }, { x: 46, y: 34 }], 'Picket', 90, 30),
    battle('saratoga', 'The second battle: they try to break out', LINES, NORTH, [['grenadiers', 'grenadiers'], ['regulars', 'grenadiers', 'regulars']], 13, 'Breakout'),
    strike,
    pursue('at the creek', { x: 26, y: 24 }),
    pursue('by the river', { x: 36, y: 16 }),
    answer('saratoga'),
    together('saratoga', 'Close the ring at the river crossings', [{ x: 18, y: 12 }, { x: 30, y: 8 }, { x: 44, y: 14 }], 'Crossing', 90, 20),
  ],
};
const choose = saratoga.steps[saratoga.steps.length - 1];
choose.enter = (g) => {
  // militia sent to the ring arrive behind the King's army
  if (g.eventsDone.saratoga === 0) {
    const c = newCompany(g, 'town', 'militia', spot(g, { x: 34, y: 20 }), 12);
    c.name = 'Massachusetts militia';
    g.companies.push(c);
  }
};

export const LAST: ChapterDef[] = [dorchester, northern, saratoga];
