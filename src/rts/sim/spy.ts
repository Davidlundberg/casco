/**
 * One agent. Sent to a place held against the town: watches, steals powder or spreads a false report. The risk is said
 * before he goes; the report is made from the game as it truly stands when he gets back. Saved state is g.x.spy.
 */
import type { Aim, Goal, PlaceAct, PlaceId, Place, SpyTask, Target } from '../types';
import { SPY } from './balance';
import { reveal } from './fog';
import { rand } from './rng';
import { afford, note, pay, type G } from './state';
import { APPROACHES } from './world';

export interface SpyState {
  /** times taken, and missions come back */
  caught?: number; done?: number;
  [key: string]: unknown;
}
export const newSpyState = (): SpyState => ({});

const held = (p: Place) => p.kind !== 'nation' && (p.holder === 'british' || p.holder === 'french');
export const riskOf = (g: G, task: SpyTask) => (SPY[task].risk + (g.age === 4 ? SPY.war : 0)) * (g.tech.includes('ciphers') ? 0.5 : 1);
export const timeOf = (g: G, task: SpyTask) => SPY[task].time * (g.tech.includes('couriers') ? 0.5 : 1);
const danger = (r: number) => `1 chance in ${Math.round(1 / r)} he is taken.`;
const mins = (s: number) => (s < 90 ? `${Math.max(10, Math.round(s / 10) * 10)} seconds` : `${Math.round(s / 60)} minutes`);

/** what he can truly say of a place and of the next move against the town */
function report(g: G, p: Place): string {
  const walls = p.maxHp ? `, walls at ${Math.round((p.hp / p.maxHp) * 100)} in 100` : '';
  const out = [`${p.name}: ${p.men} men on the walls${walls}.`];
  const abroad = g.companies.filter((c) => c.side === 'foe' && c.men >= 1);
  if (abroad.length) out.push(`${abroad.reduce((a, c) => a + Math.ceil(c.men), 0)} of theirs are already in the field.`);
  const a = g.attack;
  if (a) {
    const n = g.x.plan?.sizes.reduce((q, m) => q + m, 0);
    out.push(`Next move: ${a.title}${n ? `, about ${n} men` : ''}, in ${mins(a.at)}.`);
  } else out.push('He heard of no move planned.');
  return out.join(' ');
}

function send(g: G, p: Place, task: SpyTask): void {
  const t = timeOf(g, task);
  g.spy = { state: 'away', at: p.id, task, left: t, total: t, report: null };
}

function finish(g: G): void {
  const s = g.spy, st = g.x.spy as SpyState;
  const p = g.places.find((q) => q.id === s.at)!;
  const task = s.task!;
  if (rand(g) < riskOf(g, task)) {
    st.caught = (st.caught ?? 0) + 1;
    g.spy = { state: 'caught', at: p.id, task, left: SPY.gone, total: SPY.gone, report: `Your man was taken at ${p.name}. They are on their guard.` };
    // the enemy, warned, comes sooner and in greater number
    if (g.attack && !g.attack.warned && g.x.plan) {
      g.x.plan.sizes = g.x.plan.sizes.map((n) => n + 1);
      g.attack.at = Math.max(g.attack.warn, g.attack.at - 30);
    }
    note(g, g.spy.report!, 'bad', p);
    return;
  }
  st.done = (st.done ?? 0) + 1;
  p.known = true;
  reveal(g, p, 9);
  let text = report(g, p);
  if (task === 'watch') {
    // his word puts the next move on the map at once
    if (g.attack) g.attack.warn = Math.max(g.attack.warn, g.attack.at + 1);
  } else if (task === 'steal') {
    const n = 25 + Math.floor(rand(g) * 21);
    g.stores.powder += n;
    text = `He brought off ${n} powder. ${text}`;
  } else if (g.attack && !g.attack.warned && !g.x.fight && g.x.plan) {
    const a = g.attack;
    a.at += SPY.delay;
    const others = APPROACHES.filter((q) => q.at.x !== a.from.x || q.at.y !== a.from.y);
    a.from = { ...others[Math.floor(rand(g) * others.length)].at };
    g.x.plan.sizes = g.x.plan.sizes.map((n) => Math.max(3, Math.round(n * 0.75)));
    text = `They believed him. The attack will come later, weaker and from another side. ${report(g, p)}`;
  } else text = `Too late to mislead them. ${text}`;
  g.spy = { state: 'ready', at: p.id, task, left: 0, total: 0, report: text };
  note(g, 'Your spy is back.', 'good', p);
}

/** every fixed step of dt seconds */
export function stepSpy(g: G, dt: number): void {
  const s = g.spy;
  if (s.state === 'none') {
    if (g.age >= 3) s.state = 'ready';
    return;
  }
  if (s.state === 'ready') return;
  s.left = Math.max(0, s.left - dt);
  if (s.left > 0) return;
  if (s.state === 'away') finish(g);
  else { g.spy = { state: 'ready', at: null, task: null, left: 0, total: 0, report: null }; note(g, 'Another man will go for you.', 'plain'); }
}

export function spyActs(g: G, id: PlaceId): PlaceAct[] {
  const p = g.places.find((q) => q.id === id);
  if (!p || g.age < 3 || !held(p)) return [];
  const offer = (task: SpyTask, label: string, what: string): PlaceAct => {
    const cost = SPY[task].cost;
    let why = '';
    if (g.spy.state === 'away') why = 'Your spy is already away.';
    else if (g.spy.state === 'caught') why = 'Nobody will go yet.';
    else if (task === 'mislead' && (!g.attack || g.attack.warned || g.x.fight)) why = 'They have no plan to mislead just now.';
    else if (!afford(g, cost)) why = 'Not enough coin.';
    return { id: `spy-${task}`, label, says: `${what} Back in ${mins(timeOf(g, task))}. ${danger(riskOf(g, task))}`, cost: { ...cost }, can: { ok: !why, why } };
  };
  return [
    offer('watch', 'Send the spy to watch', 'He counts the men and learns the next move.'),
    offer('steal', 'Send him for powder', 'He brings off what powder he can.'),
    offer('mislead', 'Spread a false report', 'The next attack comes late and astray.'),
  ];
}

/** null = not an act of this module */
export function spyDo(g: G, id: PlaceId, act: PlaceAct['id'], _who?: number): string | null {
  if (act !== 'spy-watch' && act !== 'spy-steal' && act !== 'spy-mislead') return null;
  const a = spyActs(g, id).find((q) => q.id === act);
  if (!a || !a.can.ok) return null;
  pay(g, a.cost);
  send(g, g.places.find((q) => q.id === id)!, act.slice(4) as SpyTask);
  return 'Your spy slips away.';
}

export function spyOrder(_g: G, _who: { kind: string; id: number }, _to: Target): string | null { return null; }
export function spyGoal(_g: G): Goal | null { return null; }
export function spyAims(g: G): Aim[] {
  if (g.age < 3 || g.spy.state !== 'ready' || (g.x.spy as SpyState).done) return [];
  const p = g.places.find((q) => q.known && held(q));
  return p ? [{ id: 'spy-first', text: 'Send your spy', place: p.id, done: false }] : [];
}
