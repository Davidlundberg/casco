/** Step 1 battle: two forces and the ground, one round at a time. Step 2 puts the live field here. */
import type { Tactic } from '../types';

export interface Force { men: number; start: number; spirit: number; drill: number; guns: number; dug: boolean; powder: boolean }
export interface Ground { cover: number; edge?: number; bite?: number }
export interface Round { att: Force; def: Force; told: string[]; over: null | 'att' | 'def' }

const MOVE: Record<Tactic, { deals: number; takes: number }> = {
  volley: { deals: 1, takes: 1 }, charge: { deals: 1.5, takes: 1.35 }, dig: { deals: 0.65, takes: 0.6 }, back: { deals: 0.25, takes: 0.55 },
};
const eff = (f: Force): number => (0.6 + f.drill / 250 + f.spirit / 300) * (1 + Math.min(f.guns, 16) * 0.025) * (f.powder ? 1 : 0.55);
const say = (who: string, n: number): string => `${who} lose ${n.toLocaleString('en-US')} men.`;

/** `att` attacks `def`. Returns the new forces; over names the winner. `n` is the round, 1 to 5. */
export function fightRound(att: Force, def: Force, ground: Ground, ta: Tactic, td: Tactic, n: number, names: [string, string], rnd: () => number): Round {
  const a = { ...att }, d = { ...def };
  if (ta === 'dig') a.dug = true;
  if (td === 'dig') d.dug = true;
  const ratio = (x: Force, y: Force): number => Math.pow(Math.max(0.15, Math.min(5, (x.men * eff(x)) / (y.men * eff(y)))), 0.7);
  const hit = (x: Force, y: Force, tx: Tactic, ty: Tactic, cover: number): number => {
    let f = 0.055 * ratio(x, y) * MOVE[tx].deals * MOVE[ty].takes * (0.8 + rnd() * 0.4) * (1 - cover);
    if (y.dug) f *= 0.7;
    if (tx === 'charge' && y.dug) f *= 0.75;
    return f;
  };
  let toDef = hit(a, d, ta, td, ground.cover) * (ground.edge ?? 1);
  let toAtt = hit(d, a, td, ta, 0) * (ground.bite ?? 1);
  if (ta === 'charge' && def.dug) toAtt *= 1.4;
  const take = (f: Force, frac: number): number => {
    const lost = Math.min(f.men - 1, Math.round(f.men * Math.min(frac, 0.08)), Math.max(0, Math.round(f.start * 0.32) - (f.start - f.men)));
    f.men -= Math.max(0, lost);
    return Math.max(0, lost);
  };
  const ld = take(d, toDef), la = take(a, toAtt);
  const lossD = ld / Math.max(1, def.men), lossA = la / Math.max(1, att.men);
  const shaken = (f: Force, lost: number, charged: boolean): number => Math.max(0, Math.round(f.spirit - Math.min(14, lost * 200) - (charged ? 5 : 0)));
  const chargedD = ta === 'charge' && lossD > lossA, chargedA = ta === 'charge' && lossA > lossD;
  // the larger side that is losing no more than its share keeps its heart better
  const steady = (f: Force, now: number, strong: boolean): number => (strong ? f.spirit - Math.round((f.spirit - now) / 2) : now);
  const spiritD = steady(d, shaken(d, lossD, chargedD), def.men > att.men && lossD <= lossA);
  const spiritA = steady(a, shaken(a, lossA, chargedA), att.men > def.men && lossA <= lossD);
  const why = (who: string, was: number, now: number, charged: boolean): string[] =>
    was > now ? [`${who}${who.endsWith('s') ? "'" : "'s"} spirit falls ${was - now}${charged ? ', shaken by the charge' : ' as men drop beside them'}.`] : [];
  const fell = [...why(names[0], a.spirit, spiritA, chargedA), ...why(names[1], d.spirit, spiritD, chargedD)];
  d.spirit = spiritD;
  a.spirit = spiritA;
  const told = [`${names[0]} ${verb(ta)}. ${names[1]} ${verb(td)}.`, say(names[0], la), say(names[1], ld), ...fell];
  // no side breaks before the third volley
  const broke = (f: Force): boolean => n >= 3 && (f.spirit < 25 || (f.start - f.men) / f.start >= 0.22);
  let over: Round['over'] = null;
  if (ta === 'back') over = 'def';
  else if (td === 'back') over = 'att';
  else if (broke(a) && (!broke(d) || a.spirit <= d.spirit)) over = 'def';
  else if (broke(d)) over = 'att';
  // at nightfall the ground stays with its holder, unless he has had much the worse of it
  else if (n >= 5) over = (d.start - d.men) / d.start > ((a.start - a.men) / a.start) * 1.3 ? 'att' : 'def';
  return { att: a, def: d, told, over };
}

const verb = (t: Tactic): string => ({ volley: 'fire a volley', charge: 'charge', dig: 'dig in', back: 'fall back' })[t];

/** how the other side fights */
export function theirTactic(me: Force, foe: Force, attacking: boolean, n: number): Tactic {
  const lost = (me.start - me.men) / me.start;
  if (n >= 3 && (me.spirit < 28 || lost > 0.2)) return 'back';
  if (attacking) return (!foe.dug && me.men > foe.men * 1.2) || n >= 3 ? 'charge' : 'volley';
  return !me.dug && foe.men > me.men * 1.4 ? 'dig' : 'volley';
}
