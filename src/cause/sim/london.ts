/** London's patience, the port of Boston, and the warning a full season before it is shut. */
import type { Game } from '../types';
import { CROWN, FIRST_SHUT, PATIENCE, SHUT_AT, SHUT_AFTER } from './data';
import { clamp, companiesAt, fmt, garrison, hid, removeForce, steps, whenOf, word } from './lib';

/** the first season with the port shut, if patience fell too low in this one */
export const shutFrom = (g: Game): number => Math.max(FIRST_SHUT, g.turn + SHUT_AFTER);
/** no more port to shut: it is shut, or the regulars have been driven out of Boston once */
const settled = (g: Game): boolean => g.shut || hid(g).evacuated;

/** what hangs over us, a season or more before it comes */
export function warningOf(g: Game): string | null {
  const h = hid(g);
  if (g.war || h.evacuated) return null;
  if (!g.shut && h.shutAt !== null) {
    const men = fmt(CROWN[g.level].garrison.shut);
    return `From ${whenOf(h.shutAt)} London shuts the port of Boston, and ${men} regulars take over the town. Win back ${steps(SHUT_AT + 1 - g.patience)} of London’s patience before then and it will not.`;
  }
  return g.shut && g.patience === 1 && patienceFloor(g) === 0 ? 'London’s patience is at its last step. One more bold act and it is war.' : null;
}

function shut(g: Game): void {
  const h = hid(g), men = CROWN[g.level].garrison[g.war ? 'war' : 'shut'];
  for (const c of companiesAt(g, 'boston')) {
    c.at = 'cambridge';
    g.beats.push({ kind: 'move', piece: c.id, from: 'boston', to: 'cambridge', men: c.men, text: `${c.name} leave Boston before the regulars arrive.` });
  }
  g.forces.push({ id: 'garrison', side: 'crown', name: 'The Boston garrison', short: 'Garrison', at: 'boston', men, drill: 0, armed: false, guns: false, role: 'garrison' });
  word(g, 'boston', false, `The port of Boston is shut. ${fmt(men)} regulars take over the town.`);
  h.shutAt = null;
  h.shutSince = g.turn + 1;
  g.shut = true;
}

/** bring the port and the garrison into line with London's patience; the port is only ever shut when a season ends */
export function syncLondon(g: Game, seasonEnds: boolean): void {
  const h = hid(g);
  if (g.patience <= 0 && !g.war) {
    g.war = true;
    h.warSince = g.turn;
    g.story.push(`War began in ${g.when}.`);
    const there = garrison(g), men = CROWN[g.level].garrison.war;
    if (there && there.men < men && !h.attacked) {
      word(g, there.at, false, `Ships bring ${fmt(men - there.men)} more regulars: ${fmt(men)} now hold Boston.`);
      there.men = men;
    }
  }
  if (h.evacuated) return;
  if (g.patience > SHUT_AT && !g.war) {
    h.shutSince = null;
    if (h.shutAt !== null) word(g, 'london', true, 'London is calmer. It leaves the port of Boston open.');
    h.shutAt = null;
    const there = garrison(g);
    if (there) {
      removeForce(g, there.id);
      // the marches they had planned leave with them
      h.marches = [];
      word(g, 'boston', true, 'The port of Boston opens and the regulars leave the town.', there.id);
    }
    g.shut = false;
  } else if (!g.shut) {
    h.shutAt ??= shutFrom(g);
    if (seasonEnds && (g.war || g.turn + 1 >= h.shutAt)) shut(g);
  }
}

/** war cannot come at once: London stops one step short until the port has been shut for a while */
export function patienceFloor(g: Game): number {
  const h = hid(g);
  return h.shutSince != null && g.turn >= h.shutSince + CROWN[g.level].grace ? 0 : 1;
}

/** where London's patience would stand. To attack the regulars is war, whatever London has patience for */
export const patienceAfter = (g: Game, n: number, attacked = false): number =>
  attacked ? 0 : clamp(g.patience + n, Math.min(g.patience, patienceFloor(g)), PATIENCE);

/** what a fall to `to` brings, for the words of cards and orders */
export const shutWords = (g: Game, to: number): string =>
  (to > 0 && to <= SHUT_AT && g.patience > SHUT_AT && !settled(g) ? ` From ${whenOf(shutFrom(g))} it will shut the port of Boston, unless you win a step back.` : '');

export function patience(g: Game, n: number, why: string, attacked = false): void {
  if (g.war || (!n && !attacked)) return;
  const from = g.patience;
  g.patience = patienceAfter(g, n, attacked);
  if (n < 0) hid(g).provoked = true;
  if (g.patience === PATIENCE || g.patience === 0) { hid(g).quarters = 0; g.half = false; }
  if (g.patience === from) {
    if (n < 0) word(g, 'london', null, `${why}: London is angry, but not ready for war yet.`);
    return;
  }
  g.beats.push({ kind: 'london', from, to: g.patience, text: g.patience ? `${why}: London’s patience ${g.patience > from ? 'rises' : 'falls'} to ${g.patience} of ${PATIENCE}.` : `${why}: London’s patience is gone. It is war.` });
}
