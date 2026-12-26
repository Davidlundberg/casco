/** Runs the chapter data: what opens, which step each is on, what it pays. */
import type { ChapterView, Game, Mark } from '../types';
import { CARDS, EVACUATION, EVENTS, STORY } from './cards';
import { CHAPTERS, type ChapterDef } from './chapters';
import { schedule } from './foes';
import { release } from './warsteps';
import { asG, footCompanies, note, type G } from './state';
import { judge, settled, tally, waiting } from './battle';

const MOST_OPEN = 3;

/** chapters that belong to this game so far */
const mine = (g: G) => CHAPTERS.filter((d) => d.age >= g.startAge && d.age <= g.age);
export const openDefs = (g: G) => CHAPTERS.filter((d) => g.chapters.open[d.id]);
/** the step an open chapter is on, with what it remembers */
export const current = (g: G, d: ChapterDef) => ({ step: d.steps[g.chapters.open[d.id].step ?? 0], scene: g.x.war.scene[d.id] });

const gained = (d: ChapterDef) => Object.entries(d.reward).map(([k, n]) => `+${n} ${k}`).join(', ') || 'The war is won.';

export function chapters(game: Game): ChapterView[] {
  const g = asG(game);
  return mine(g)
    .filter((d) => d.age === g.age || g.chapters.open[d.id] || g.chapters.done[d.id] !== undefined)
    .map((d) => {
      const card = EVENTS[d.id];
      const done = g.chapters.done[d.id] !== undefined;
      const at = done ? d.steps.length : g.chapters.open[d.id]?.step ?? 0;
      return {
        id: d.id, age: d.age, title: card.title, aim: d.steps[Math.min(at, d.steps.length - 1)].text, place: d.place, done, open: !!g.chapters.open[d.id],
        date: card.date, body: card.body.split(/(?<=\.) /).slice(0, 2).join(' '), won: done ? gained(d) : null,
        steps: d.steps.map((s, i) => ({ text: s.text, done: i < at })),
      };
    });
}

function begin(g: G, d: ChapterDef, step: number): void {
  g.chapters.open[d.id].step = step;
  const scene = g.x.war.scene[d.id] = { t: 0, v: {} };
  d.steps[step].enter?.(g, scene);
}

function finish(g: G, d: ChapterDef): void {
  delete g.chapters.open[d.id];
  delete g.x.war.scene[d.id];
  release(g, d.id);
  g.night = false;
  g.chapters.done[d.id] = g.time;
  for (const s of Object.keys(d.reward) as (keyof G['stores'])[]) g.stores[s] += d.reward[s]!;
  note(g, `${EVENTS[d.id].title}: done.`, 'good');
  if (d.id === 'dorchester') {
    g.x.war.flags.closed = 0;
    // the King's army has sailed: no more trouble comes at the town from it
    note(g, EVACUATION, 'good');
    g.attack = null;
    schedule(g);
  }
  if (d.wins) { g.phase = 'won'; note(g, STORY.won, 'good'); }
}

export function stepChapters(g: G, dt: number): void {
  // twice a second is enough to look for chapters that may open
  if (g.x.tick % 5 === 0) {
    for (const d of mine(g)) {
      if (g.chapters.done[d.id] !== undefined || g.chapters.open[d.id]) continue;
      if (Object.keys(g.chapters.open).length >= MOST_OPEN) break;
      if (d.after?.some((id) => g.chapters.done[id] === undefined)) continue;
      if (d.age === g.age && g.time - g.x.ageAt < (d.delay ?? 0)) continue;
      g.chapters.open[d.id] = { at: g.time, met: g.x.raidLog.length, step: 0 };
      note(g, `${EVENTS[d.id].title}. ${d.steps[0].text}.`, 'plain');
      begin(g, d, 0);
    }
  }
  const marks: Mark[] = [];
  for (const d of openDefs(g)) {
    const open = g.chapters.open[d.id];
    // a save made by a version with fewer steps
    const at = open.step ?? 0;
    if (!g.x.war.scene[d.id] || at >= d.steps.length) begin(g, d, Math.min(at, d.steps.length - 1));
    if (g.x.war.flags[`again_${d.id}`] !== undefined) {
      if (waiting(g, d.id)) continue;
      delete g.x.war.flags[`again_${d.id}`];
      begin(g, d, open.step ?? 0);
    }
    const { step, scene } = current(g, d);
    scene.t += dt;
    if (!settled(scene)) step.tick?.(g, scene, dt);
    if (judge(g, d, step, scene)) continue;
    if (settled(scene) || step.done(g, scene)) {
      tally(g, scene);
      const next = (open.step ?? 0) + 1;
      if (next >= d.steps.length) { finish(g, d); continue; }
      begin(g, d, next);
      note(g, `${d.steps[next].text}.`, 'plain');
    }
    const now = current(g, d);
    marks.push(...(now.step.marks?.(g, now.scene) ?? []));
  }
  g.marks = marks;
  // soldiers in the houses eat at the town's table
  if (g.x.war.flags.quartered) g.stores.food = Math.max(0, g.stores.food - 0.15 * dt);
}

export function choose(game: Game, id: string, choice: number): void {
  const g = asG(game);
  const c = CARDS.find((q) => q.id === id);
  if (!c || g.event !== id || !c.choices[choice]) return;
  for (const s of Object.keys(c.effects[choice]) as (keyof G['stores'])[]) g.stores[s] = Math.max(0, g.stores[s] + c.effects[choice][s]!);
  g.event = null;
  g.eventsDone[id] = choice;
  note(g, c.choices[choice].result, 'plain');
  if (id === 'ticonderoga') garrison(g, choice === 0);
}

/** a garrison left at the fort is men fewer at home; bringing them back makes every company stronger */
function garrison(g: G, leave: boolean): void {
  const foot = footCompanies(g);
  if (leave) {
    const c = foot.sort((a, b) => b.maxMen - a.maxMen)[0];
    if (c) { c.maxMen = Math.max(6, c.maxMen - 4); c.men = Math.min(c.men, c.maxMen); }
    g.places.find((p) => p.id === 'ticonderoga')!.men = 12;
  } else {
    for (const c of foot) { c.maxMen += 2; c.men = Math.min(c.maxMen, c.men + 2); }
    g.places.find((p) => p.id === 'ticonderoga')!.men = 0;
  }
}

/** play on in the same town after the war is won */
export function carryOn(game: Game): void {
  const g = asG(game);
  if (g.phase === 'lost') return;
  g.phase = 'play';
  schedule(g);
}
