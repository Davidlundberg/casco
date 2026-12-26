/** Chapters 10 and 11: the night on Breed's Hill, and the guns in the snow. */
import type { Cart, P } from '../types';
import { cart, cartById, dropCart, roll, spawned } from './scenery';
import { dist, note, townCompanies, working, type C, type G } from './state';
import { answer, built, build, look, mark, sendVillager, type ChapterDef, type Step } from './steps';
import { band, bandAlive, type Scene } from './war';
import { assault, at, detail, digAt, dug, raiseGoal, rout, send, spot, standing, visit } from './warsteps';

// ---------------------------------------------------------------- Breed's Hill

const WORKS: P[] = [{ x: 108, y: 73 }, { x: 112, y: 69 }, { x: 116, y: 73 }];
const POWDER: P = { x: 112, y: 75 };
const NECK: P = { x: 112, y: 86 };
const NORTH: P[] = [{ x: 104, y: 58 }, { x: 119, y: 59 }];

const muster: Step = {
  text: 'Muster three companies for the hill',
  done: (g) => townCompanies(g).length >= 3,
  goal: (g) => raiseGoal(g),
};

const nightDig: Step = {
  text: 'Dig three breastworks on the hill in one night',
  enter(g) { g.night = true; note(g, 'Tonight the hill is to be fortified.', 'plain', WORKS[1]); },
  done: (g) => WORKS.every((p) => dug(g, p)),
  goal(g) {
    // a company to each work, and all dig at once
    let waiting = null;
    for (const [i, p] of WORKS.entries()) {
      if (dug(g, p)) continue;
      const q = digAt(g, 'charlestown', i, p, 'Dig in at the mark');
      if (q && q.id !== 'watch') return q;
      waiting ??= q;
    }
    return waiting;
  },
  marks: (g) => WORKS.map((p, i) => mark(`hill${i}`, spot(g, p), 'stand', 'Dig here', dug(g, p))),
};

const powder: Step = {
  text: 'Have powder carried up the hill, three loads',
  done: (_, s) => (s.v.loads ?? 0) >= 3,
  tick(g, s) {
    for (const v of g.villagers) {
      if (dist(v, spot(g, POWDER)) > 1.8 || s.v[`v${v.id}`]) continue;
      s.v[`v${v.id}`] = 1;
      s.v.loads = (s.v.loads ?? 0) + 1;
      g.stores.powder = Math.max(0, g.stores.powder - 10);
      note(g, 'Powder has reached the hill.', 'good', POWDER);
    }
  },
  goal: (g, s) => sendVillager(g, spot(g, POWDER), 'Send someone up with powder', (v) => !s.v[`v${v.id}`]),
  marks: (g, s) => [mark('powder', spot(g, POWDER), 'gun', `Powder: ${s.v.loads ?? 0} of 3`, (s.v.loads ?? 0) >= 3)],
};

const alive = (g: G, s: Scene) => Object.keys(s.v).filter((k) => k.startsWith('b')).map((k) => bandAlive(g, s.v[k])).filter((c): c is C => !!c && c.doing !== 'leave');

function wave(g: G, s: Scene, kinds: ('regulars' | 'marines' | 'grenadiers')[], n: number): void {
  kinds.forEach((kind, i) => { s.v[`b${n}_${i}`] = band(g, kind, NORTH[i % 2], 11, { march: WORKS[(n + i) % 3], name: 'Assault' }).id; });
  note(g, n === 2 ? 'The third assault. Powder is nearly gone.' : `Assault ${n + 1} is coming up the hill.`, 'bad', NORTH[0]);
}
/** those who reach the works stand there and fight, so they are moved on to the next */
function press(g: G, s: Scene): void {
  for (const c of alive(g, s)) if (!c.march && c.doing !== 'fight') c.march = spot(g, POWDER);
}

const assaults: Step = {
  text: 'Throw back two assaults from the hill',
  enter(g, s) { g.night = false; s.v.n = 0; s.v.wait = 8; },
  tick(g, s, dt) {
    press(g, s);
    if (alive(g, s).length || s.v.n >= 2) return;
    s.v.wait -= dt;
    if (s.v.wait > 0) return;
    wave(g, s, ['regulars', 'marines'], s.v.n);
    s.v.n++;
    s.v.wait = 25;
  },
  done: (g, s) => s.v.n >= 2 && !alive(g, s).length,
  goal(g, s) {
    const foes = alive(g, s);
    for (let i = 0; i < 3; i++) {
      const c = detail(g, 'charlestown', i, WORKS[i]);
      if (!c) continue;
      const foe = [...foes].sort((a, b) => dist(a, c) - dist(b, c))[0];
      if (foe && dist(foe, c) < 9) { const q = assault(g, 'charlestown', i, foe, 'Hold the hill'); if (q.id !== 'watch') return q; continue; }
      const q = send(g, 'charlestown', i, WORKS[i], 'Man the works', 2.5);
      if (q && q.id !== 'watch') return q;
    }
    return look('Hold your fire and your line', WORKS[1]);
  },
  marks: (g, s) => [...nightDig.marks!(g, s), ...alive(g, s).map((c) => mark(`foe${c.id}`, c, 'danger', 'Assault'))],
};

const fallBack: Step = {
  text: 'Bring your men off over the Neck',
  yields: true,
  enter(g, s) { wave(g, s, ['grenadiers', 'regulars', 'marines'], 2); },
  tick: (g, s) => press(g, s),
  done(g) {
    if (townCompanies(g).some((c) => c.men >= 1 && c.reform <= 0 && c.y < 80 && Math.abs(c.x - 112) < 15)) return false;
    const hill = at(g, 'charlestown');
    hill.holder = 'british';
    for (const b of g.buildings.filter((q) => q.type === 'breastwork' && dist(q, hill) <= 12)) g.buildings.splice(g.buildings.indexOf(b), 1);
    g.rev++;
    g.companies = g.companies.filter((c) => !(c.side === 'foe' && c.name === 'Assault'));
    note(g, 'The hill is lost. Your people are over the Neck.', 'plain', NECK);
    return true;
  },
  goal(g) {
    for (const c of townCompanies(g)) {
      if (c.reform > 0 || c.y >= 80 || Math.abs(c.x - 112) >= 15 || (c.doing === 'march' && c.post.y >= 82)) continue;
      return { id: 'march', text: 'Fall back over the Neck', lead: { open: 'select', id: c.id }, order: { who: { kind: 'company', id: c.id }, to: { kind: 'ground', ...spot(g, NECK) } } };
    }
    return look('Cover them over the Neck', NECK);
  },
  marks: (g) => [mark('neck', spot(g, NECK), 'hide', 'Fall back to here')],
};

const patrols = rout('charlestown', 0, 'Clear their patrols off the Neck', (g) => [
  band(g, 'marines', { x: 110, y: 79 }, 8, { name: 'Patrol' }),
  band(g, 'marines', { x: 116, y: 66 }, 8, { name: 'Patrol' }),
]);

const fromStore: P = { x: 94, y: 93 };
/** powder comes down the Lexington road in a wagon that moves only with an escort */
const wagonPowder: Step = {
  text: 'Fetch powder from Lexington by wagon',
  enter(g, s) {
    s.v.cart = cart(g, 'wagon', spot(g, fromStore), 'powder').id;
    s.v.b0 = band(g, 'robbers', { x: 104, y: 92 }, 8, { name: 'Ambush' }).id;
  },
  tick(g, s, dt) {
    const w = cartById(g, s.v.cart);
    if (w && guarded(g, w) && !standing(g, s).some((f) => dist(f, w) < 8)) roll(g, w, spot(g, { x: 112, y: 88 }), 1.1, dt);
  },
  done(g, s) {
    const w = cartById(g, s.v.cart);
    if (!w || dist(w, spot(g, { x: 112, y: 88 })) >= 2) return false;
    dropCart(g, w.id);
    for (const f of standing(g, s)) g.companies.splice(g.companies.indexOf(f), 1);
    g.stores.powder += 40;
    note(g, 'The powder is in.', 'good', w);
    return true;
  },
  goal(g, s) {
    const w = cartById(g, s.v.cart);
    if (!w) return null;
    const foe = standing(g, s).find((f) => dist(f, w) < 10);
    return foe ? assault(g, 'charlestown', 0, foe, 'Clear the ambush') : send(g, 'charlestown', 0, w, 'Escort the powder wagon', 4) ?? look('Escort the powder wagon', w);
  },
  marks: (g, s) => { const w = cartById(g, s.v.cart); return w ? [mark('pw', w, 'goal', 'Powder wagon')] : []; },
};

const ground = visit('charlestown', 0, 'Walk the ground on the hill by day', [{ x: 104, y: 72 }, { x: 112, y: 66 }, { x: 120, y: 72 }], 'Look over');

const REAR: P[] = [{ x: 108, y: 88 }, { x: 116, y: 88 }];
const rearWorks: Step = {
  text: 'Dig in behind the Neck',
  done: (g) => REAR.every((p) => dug(g, p)),
  goal(g) {
    for (const [i, p] of REAR.entries()) if (!dug(g, p)) { const q = digAt(g, 'charlestown', i, p, 'Dig in behind the Neck'); if (q && q.id !== 'watch') return q; }
    return look('They are digging', REAR[0]);
  },
  marks: (g) => REAR.map((p, i) => mark(`rear${i}`, spot(g, p), 'stand', 'Dig here', dug(g, p))),
};

/** the fight for the retreat: two parties follow over the Neck */
const pursuit: Step = {
  text: 'Hold the Neck while the last men get away',
  enter(g, s) { s.v.n = 0; s.v.wait = 5; },
  tick(g, s, dt) {
    for (const c of standing(g, s)) if (!c.march && c.doing !== 'fight') c.march = spot(g, { x: 112, y: 90 });
    if (standing(g, s).length || s.v.n >= 2) return;
    s.v.wait -= dt;
    if (s.v.wait > 0) return;
    const n = s.v.n;
    (['regulars', 'grenadiers'] as const).forEach((kind, i) => { s.v[`b${n * 2 + i}`] = band(g, kind, { x: 110 + i * 4, y: 66 }, 10, { march: REAR[i], name: 'Pursuit' }).id; });
    note(g, 'They are coming over the Neck after you.', 'bad', NECK);
    s.v.n++;
    s.v.wait = 20;
  },
  done: (g, s) => s.v.n >= 2 && !standing(g, s).length,
  goal(g, s) {
    const foes = standing(g, s);
    for (let i = 0; i < 3; i++) {
      const c = detail(g, 'charlestown', i, REAR[i % 2]);
      if (!c) continue;
      const foe = [...foes].sort((a, b) => dist(a, c) - dist(b, c))[0];
      const q = foe && dist(foe, c) < 9 ? assault(g, 'charlestown', i, foe, 'Hold the Neck') : send(g, 'charlestown', i, REAR[i % 2], 'Man the line at the Neck', 2.5);
      if (q && q.id !== 'watch') return q;
    }
    return look('Hold the Neck', NECK);
  },
  marks: (g, s) => [...rearWorks.marks!(g, s), ...standing(g, s).map((c) => mark(`foe${c.id}`, c, 'danger', 'Pursuit'))],
};

const charlestown: ChapterDef = {
  id: 'charlestown', age: 4, place: 'charlestown', after: ['ticonderoga'], reward: { powder: 50, timber: 200 },
  steps: [
    { text: 'Build a second garrison house', done: (g) => built(g, 'garrison') >= 2, goal: (g) => (g.buildings.filter((b) => b.type === 'garrison' && !working(b)).length ? look('The garrison house is going up', at(g, 'charlestown')) : build('garrison', 'Build a second garrison house')) },
    // prepare
    muster, patrols, wagonPowder, ground,
    // the night and the day
    nightDig, powder, assaults,
    // the retreat
    rearWorks, fallBack, pursuit, answer('charlestown'),
  ],
};

// ---------------------------------------------------------------- the gun train

/** the way the sledges come: lake, rivers, mountains, the post road */
const HAUL: P[] = [
  { x: 29, y: 24 }, { x: 36, y: 32 }, { x: 32, y: 44 }, { x: 28, y: 56 }, { x: 26, y: 68 }, { x: 36, y: 80 }, { x: 44, y: 86 },
  { x: 50, y: 90 }, { x: 64, y: 96 }, { x: 80, y: 95 }, { x: 96, y: 93 }, { x: 108, y: 92 },
];
/** places where the ice or the ford must be tried before the sledges come: leg reached, and where to stand */
const CROSSINGS = [1, 4, 6, 9];
/** where someone lies in wait: leg, and where */
const AMBUSH: Record<number, P> = { 3: { x: 29, y: 52 }, 8: { x: 60, y: 96 } };
const THAW = 2;

const hire: Step = {
  text: 'Hire teams at Albany and new crews at Springfield',
  done(g, s) {
    for (const [i, id] of (['albany', 'springfield'] as const).entries()) if (townCompanies(g).some((c) => dist(c, at(g, id)) <= 6)) s.v[`h${i}`] = 1;
    return s.v.h0 === 1 && s.v.h1 === 1;
  },
  goal(g, s) {
    let waiting = null;
    for (const [i, id] of (['albany', 'springfield'] as const).entries()) {
      if (s.v[`h${i}`]) continue;
      const q = send(g, 'guntrain', i, at(g, id), i ? 'March to Springfield for crews' : 'March to Albany for teams', 5);
      if (q && q.id !== 'watch') return q;
      waiting ??= q;
    }
    return waiting;
  },
  marks: (g, s) => (['albany', 'springfield'] as const).map((id, i) => mark(`hire${i}`, at(g, id), 'goal', i ? 'Crews' : 'Teams', s.v[`h${i}`] === 1)),
};

const load: Step = {
  text: 'Fetch the cannon from Ticonderoga',
  done: (g) => townCompanies(g).some((c) => dist(c, at(g, 'ticonderoga')) <= 7),
  goal: (g) => send(g, 'guntrain', 0, spot(g, HAUL[0]), 'March to the guns', 5),
  marks: (g) => [mark('guns', spot(g, HAUL[0]), 'gun', 'The cannon')],
};

const sledges = (g: G, s: Scene) => [0, 1, 2].map((i) => cartById(g, s.v[`s${i}`])).filter((c): c is Cart => !!c);
const guarded = (g: G, p: P) => townCompanies(g).some((c) => c.men >= 1 && dist(c, p) <= 7);

/** what holds the train up just now */
function block(g: G, s: Scene, lead: Cart): { kind: 'ice' | 'ambush' | 'crossing' | 'escort'; at: P } | null {
  const leg = s.v.leg;
  if (s.v.sunk === 1) return { kind: 'ice', at: lead };
  const foe = spawned(g, s, 'a');
  if (foe && foe.doing !== 'leave' && dist(foe, lead) < 14) return { kind: 'ambush', at: foe };
  if (CROSSINGS.includes(leg) && !s.v[`x${leg}`]) return { kind: 'crossing', at: spot(g, HAUL[leg]) };
  return guarded(g, lead) ? null : { kind: 'escort', at: lead };
}

const haul: Step = {
  text: 'Bring three guns home over ice and mountain',
  enter(g, s) {
    s.v.leg = 1;
    [0, 1, 2].forEach((i) => { s.v[`s${i}`] = cart(g, 'sledge', { x: HAUL[0].x - i * 0.9, y: HAUL[0].y - i * 0.9 }, 'a cannon').id; });
    note(g, 'Three guns are on their sledges.', 'good', HAUL[0]);
  },
  tick(g, s, dt) {
    const list = sledges(g, s);
    const lead = list[0];
    if (!lead || s.v.leg >= HAUL.length) return;
    const b = block(g, s, lead);
    if (b?.kind === 'crossing') {
      if (guarded(g, b.at) && townCompanies(g).some((c) => dist(c, b.at) <= 2.5)) {
        s.v[`x${s.v.leg}`] = 1;
        note(g, 'The crossing has been tried. It will bear.', 'good', b.at);
      }
      return;
    }
    if (b?.kind === 'ice') {
      // ropes and many hands
      if (townCompanies(g).some((c) => dist(c, lead) <= 3)) s.v.hauled = (s.v.hauled ?? 0) + dt;
      if ((s.v.hauled ?? 0) >= 18) { s.v.sunk = 2; note(g, 'The gun is up out of the ice.', 'good', lead); }
      return;
    }
    if (b) return;
    if (roll(g, lead, spot(g, HAUL[s.v.leg]), 1.15, dt)) {
      lead.path = [];
      if (s.v.leg === THAW && !s.v.sunk) { s.v.sunk = 1; note(g, 'A gun has gone through the ice!', 'bad', lead); }
      s.v.leg++;
      const spring = AMBUSH[s.v.leg];
      if (spring) {
        s.v.a = band(g, s.v.leg > 5 ? 'regulars' : 'canadians', spring, 10, { name: 'Ambush' }).id;
        note(g, 'Armed men are lying in wait on the road ahead.', 'bad', spring);
      }
    }
    // the others follow in the tracks of the one before
    for (let i = 1; i < list.length; i++) {
      const c = list[i], on = list[i - 1], d = dist(c, on);
      if (d <= 1.4) continue;
      const step = Math.min(1.5 * dt, d - 1.4);
      c.fx = (on.x - c.x) / d; c.fy = (on.y - c.y) / d;
      c.x += c.fx * step; c.y += c.fy * step;
    }
  },
  done(g, s) {
    if (s.v.leg < HAUL.length) return false;
    for (const c of sledges(g, s)) dropCart(g, c.id);
    g.x.war.flags.guns = 3;
    note(g, 'Three guns are in, over some three hundred miles of winter.', 'good', HAUL[HAUL.length - 1]);
    return true;
  },
  goal(g, s) {
    const lead = sledges(g, s)[0];
    if (!lead) return null;
    const b = block(g, s, lead);
    if (!b) {
      // the second company goes ahead to the next crossing
      const next = CROSSINGS.find((k) => k >= s.v.leg && !s.v[`x${k}`]);
      if (next !== undefined && detail(g, 'guntrain', 1, spot(g, HAUL[next]))) {
        const q = send(g, 'guntrain', 1, spot(g, HAUL[next]), 'Go ahead and try the crossing', 2);
        if (q && q.id !== 'watch') return q;
      }
      return send(g, 'guntrain', 0, lead, 'Stay by the sledges', 5) ?? look('The sledges are moving', lead);
    }
    if (b.kind === 'ambush') { const foe = spawned(g, s, 'a')!; return assault(g, 'guntrain', 0, foe, 'Break the ambush'); }
    if (b.kind === 'crossing') return send(g, 'guntrain', 1, b.at, 'Try the crossing before the guns', 2) ?? look('Trying the crossing', b.at);
    if (b.kind === 'ice') return send(g, 'guntrain', 0, lead, 'Get ropes on the gun', 2.5) ?? look('Hauling her out', lead);
    return send(g, 'guntrain', 0, lead, 'The sledges need their escort', 5) ?? look('The sledges are moving', lead);
  },
  marks: (g, s) => {
    const lead = sledges(g, s)[0];
    return [
      ...(lead ? [mark('train', lead, 'gun', 'The gun train')] : []),
      ...CROSSINGS.filter((k) => k >= (s.v.leg ?? 1)).map((k) => mark(`cross${k}`, spot(g, HAUL[k]), 'stand', 'Try the crossing', s.v[`x${k}`] === 1)),
    ];
  },
};

const guntrain: ChapterDef = {
  id: 'guntrain', age: 4, place: 'albany', after: ['charlestown'], reward: { food: 200, coin: 150 },
  steps: [
    { text: 'Set Long Wharf in order', done: (g) => built(g, 'longwharf') >= 1, goal: (g) => (g.buildings.some((b) => b.type === 'longwharf') ? look('Work is under way on Long Wharf', g.buildings.find((b) => b.type === 'longwharf')!) : build('longwharf', 'Set Long Wharf in order')) },
    hire, load, haul, answer('guntrain'),
  ],
};

export const HILL_AND_SNOW: ChapterDef[] = [charlestown, guntrain];
