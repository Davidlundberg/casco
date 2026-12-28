/** The rules of "The Cause, 1773": every change to the game comes through here. */
import type { Game, Sim } from '../types';
import { leaveIt, playRound, setOrder, shiftMen, fallBack } from './battle';
import { fresh } from './create';
import { plan } from './crown';
import { build, ledger, unbuild } from './economy';
import { refresh } from './goal';
import { hid, rand, refreshHeld } from './lib';
import { acts, give, options, pieces, undo } from './options';
import { load, save } from './save';
import { seat } from './seats';
import { answer, choose } from './dealing';
import { end, ending, leaveField, preview, read } from './season';
import { town } from './town';
import { cardsOf } from './cards';

/** after a change: the ending if the story is over, then everything that follows from the rest */
const then = <T>(g: Game, out: T): T => {
  refresh(g);
  if (g.phase === 'end' && !g.ending) {
    ending(g);
  }
  return out;
};

function create(seed: number, level: Game['level']): Game {
  const g = fresh(seed, level);
  refreshHeld(g);
  plan(g, 0);
  const c = cardsOf(0).find((x) => !x.when || x.when(g));
  if (!c) g.phase = 'orders';
  else {
    g.phase = 'news';
    g.turn = -1;
    read(g);
  }
  return refresh(g);
}

/** a command on the field, which only counts while we are in charge of it */
function field(g: Game, act: () => string | null): string | null {
  if (g.phase !== 'battle' || !g.battle || g.battle.stage === 'over') return 'There is no fight to command.';
  if (g.battle.stage === 'ask') return 'Take command first.';
  return act();
}

export const sim: Sim = {
  create,
  answer: (g, id) => then(g, answer(g, id)),
  read: (g) => { read(g); then(g, null); },
  choose: (g, place) => then(g, choose(g, place)),
  pieces,
  acts,
  options,
  give: (g, key) => then(g, give(g, key)),
  undo: (g, piece) => { undo(g, piece); refresh(g); },
  idle: (g) => (g.phase === 'orders' ? pieces(g).filter((p) => !g.orders.some((o) => o.piece === p)) : []),
  town,
  build: (g, place, kind) => then(g, build(g, place, kind)),
  unbuild: (g, place, kind) => { unbuild(g, place, kind); refresh(g); },
  ledger,
  seat: (g, who, out) => then(g, seat(g, who, out)),
  preview,
  end: (g) => { end(g); then(g, null); },
  command: (g) => { if (g.phase === 'battle' && g.battle?.stage === 'ask') g.battle.stage = 'fight'; },
  leave: (g) => { if (g.phase === 'battle' && g.battle) leaveIt(g.battle, () => rand(g)); },
  order: (g, wing, tactic) => field(g, () => {
    if (g.battle!.wings[wing].broken) return 'That wing has given way.';
    setOrder(g.battle!, wing, tactic);
    return null;
  }),
  shift: (g, from, to) => field(g, () => shiftMen(g.battle!, from, to)),
  round: (g) => { field(g, () => { playRound(g.battle!, () => rand(g)); return null; }); },
  retreat: (g) => { if (g.phase === 'battle' && g.battle && hid(g).fight) fallBack(g.battle); },
  leaveField: (g) => { leaveField(g); then(g, null); },
  save,
  load,
};
