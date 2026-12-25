// The same page as world.html over the painted world, plus ?battle (a small staged fight) and
// ?thumbs=1 (every building picture). ?shot keeps quality fixed for screenshots.
import type { BattleState, BuildingType, Level, Season, TownState, Lane, BandKind } from '../types';
import { PLOTS, POSTS, COVER } from '../layout';
import { createWorld } from './index';

const q = new URLSearchParams(location.search);
const season = (q.get('season') ?? 'summer') as Season;
const t = Number(q.get('t') ?? 0.4);
const view = (q.get('view') ?? (q.has('battle') ? 'battle' : 'village')) as 'title' | 'village' | 'battle';
const kind = q.get('town') ?? 'mid';

type Spec = [BuildingType, Level, number?, boolean?] | null;
const TOWNS: Record<string, Record<string, Spec>> = {
  empty: { g2: ['homestead', 1] },
  mid: { g1: ['homestead', 1], g2: ['meetinghouse', 1], g4: ['smithy', 1], g3: ['homestead', 2, 0.55], f1: ['corn', 1], s1: ['sawmill', 1], w2: ['flakes', 1] },
  full: { g1: ['homestead', 2], g2: ['meetinghouse', 2], g3: ['homestead', 2], g4: ['garrison', 2], g5: ['muster', 2], f1: ['corn', 2], f2: ['cattle', 2], s1: ['sawmill', 2], w1: ['wharf', 2], w2: ['cooperage', 2] },
};
// ?alt=1 shows the other types, ?level=1|2 forces a level, ?dmg=1 burns, ?prog=0.5 scaffolds
if (q.get('alt')) Object.assign(TOWNS.full!, { g1: ['smithy', 2], g3: ['truckhouse', 2], w2: ['flakes', 2] });
const plots = PLOTS.map((p) => {
  const s = TOWNS[kind]?.[p.id];
  return {
    id: p.id,
    building: s ? { type: s[0], level: (Number(q.get('level')) || s[1]) as Level, progress: Number(q.get('prog') ?? s[2] ?? 1), damaged: q.has('dmg') || !!s[3] } : null,
  };
});
const town: TownState = {
  version: 1, seed: 1, time: 0, res: { food: 0, timber: 0, coin: 0 }, plots,
  stockade: { level: (Number(q.get('stockade') ?? { empty: 0, mid: 1, full: 2 }[kind] ?? 0) as 0 | 1 | 2), progress: 1 },
  companies: [], pendingEvent: null, seenEvents: [], flags: {}, phase: 'growing', raidsLost: 0,
};

function stagedBattle(): BattleState {
  const lanes: Lane[] = ['wall', 'road', 'woods'];
  const kinds: BandKind[] = ['wabanaki', 'marine', 'canadian'];
  return {
    time: 0, seed: 1, rng: 1, raidWill: 80, wave: 1, waves: 3, over: null, events: [], burned: q.has('burn') ? ['g5', 'g1'] : [],
    companies: lanes.map((l) => ({ id: 'c-' + l, name: l, lane: l, post: 'forward', men: 16, maxMen: 20, resolve: 90, loaded: 1, holding: false, status: 'line', x: POSTS[l].forward.x, z: POSTS[l].forward.z })),
    bands: lanes.map((l, i) => ({ id: 'b-' + l, kind: kinds[i], lane: l, men: 18, maxMen: 20, resolve: 90, loaded: 1, status: 'cover', x: COVER[l][2].x, z: COVER[l][2].z })),
    mods: { accuracy: 1, reload: 1, resolve: 1, melee: 1, rearCover: 1, stockade: 1, swivel: false, raidScale: 1 },
  };
}
const battle = q.has('battle') || view === 'battle' ? stagedBattle() : null;

const canvas = document.getElementById('c') as HTMLCanvasElement;
const world = createWorld(canvas);
world.setView(view);
if (battle) world.setBattle(battle);
world.onTap((hit) => { world.select(hit?.id ?? null); Object.assign(window, { __hit: hit }); });
if (q.has('sel')) world.select(q.get('sel'));
let last = performance.now(), frames = 0, shotAt = 0, clock = 0;
const debug = () => (world as unknown as { debug: { ready: boolean; loadMs: number } }).debug;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  world.setTown(town, { season, t });
  if (battle) {
    clock += dt;
    if (clock > 4) {
      clock = 0;
      const i = frames % 3, c = battle.companies[i], b = battle.bands[i];
      battle.events.push({ t: 'fire', side: 'town', from: c.id, to: b.id, shots: c.men, volley: true });
    }
    battle.time += dt;
    world.setBattle(battle);
  }
  world.update(dt);
  if (battle) battle.events.length = 0;
  frames++;
  // ready once everything is built and the camera and season have settled
  if (debug().loadMs && !shotAt) shotAt = now + 2200;
  if (shotAt && now > shotAt) Object.assign(window, { __ready: true });
  Object.assign(window, { __stats: world.stats(), __world: world });
  requestAnimationFrame(frame);
}

if (q.has('thumbs')) {
  const types: BuildingType[] = ['homestead', 'meetinghouse', 'smithy', 'muster', 'garrison', 'truckhouse', 'corn', 'cattle', 'sawmill', 'wharf', 'flakes', 'cooperage'];
  const sheet = document.createElement('div');
  sheet.style.cssText = 'position:fixed;inset:0;overflow:auto;background:#2b2118;display:grid;grid-template-columns:repeat(4,1fr);align-content:start;gap:2px;padding:6px 2px;color:#f1e6cf;font:10px system-ui;text-align:center;z-index:2';
  document.body.appendChild(sheet);
  setTimeout(() => {
    const t0 = performance.now();
    for (const type of types) for (const level of [1, 2] as Level[]) {
      const cell = document.createElement('div');
      cell.innerHTML = `<img src="${world.thumb(type, level, 192)}" style="width:100%;display:block;background:#4a3a2a;border-radius:6px">${type} ${level}`;
      sheet.appendChild(cell);
    }
    Object.assign(window, { __thumbMs: Math.round(performance.now() - t0), __ready: true, __world: world, __stats: world.stats() });
  }, 50);
} else requestAnimationFrame(frame);
