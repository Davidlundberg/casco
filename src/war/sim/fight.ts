/** Puts the battle rules to the war: who fights, what the screens see, and what follows. */
import type { Army, Beat, Tactic, TownId, War } from '../types';
import { fightRound, theirTactic, type Force } from './battle';
import { TOWNS } from './data';
import {
  fmt, addLean, addWill, garrison, hid, level, nameOf, note, ourArmies, rand, reach, removeArmy, word, type Fight,
} from './lib';
import { afterStorm, fort } from './mirrors';
import { odds } from './odds';
import { garrisonLeaves } from './war';

const NO_POWDER = 'The powder is gone. Get more from a mill or by sea. Fall back to save your men.';

export function startBattle(w: War, town: TownId, kind: Fight['kind'], attacker: Fight['attacker'], theirs: string, from: TownId, ours: string[], militia = 0): void {
  const enemy = w.armies.find((a) => a.id === theirs);
  const mine = ours.map((id) => w.armies.find((a) => a.id === id)!).filter(Boolean);
  if (!enemy || (!mine.length && !militia)) return;
  const lucky = kind === 'storm' && odds(w).prepared && rand(w) < 0.65;
  hid(w).fight = { attacker, from, kind, ours, theirs, militia, lucky };
  const men = mine.reduce((n, a) => n + a.men, militia);
  const lead = mine.slice().sort((a, b) => b.men - a.men)[0];
  const dug = attacker === 'crown' && (level(w, town, 'battery') > 0 || mine.some((a) => a.dug) || kind === 'heights');
  w.battle = {
    town, round: 1, title: kind === 'storm' ? 'The storming of Boston' : kind === 'heights' ? 'The Heights above Boston' : `The fight at ${nameOf(town)}`,
    ground: kind === 'heights' ? 'the Heights over the harbour' : TOWNS[town].ground,
    us: { army: lead?.id ?? 'militia', leader: lead?.leader ?? "the town's captains", men, start: men, spirit: lead?.spirit ?? 65, dug },
    them: { army: enemy.id, leader: enemy.leader, men: enemy.men, start: enemy.men, spirit: lucky ? 55 : enemy.spirit, dug: kind === 'storm' ? !lucky : attacker === 'us' && enemy.dug },
    orders: [], told: [kind !== 'storm' ? 'The two sides are in sight.' : lucky ? 'The columns are on them before the lines are manned.' : 'The lines are manned and waiting for you.'], over: null,
  };
  if (w.stores.powder < 1) w.battle.told.push(NO_POWDER);
  w.phase = 'battle';
  orders(w);
}

function orders(w: War): void {
  const b = w.battle!;
  b.orders = b.over ? [] : [
    { id: 'volley', title: 'Fire a volley', does: 'Steady fire. Uses 1 powder.', blocked: w.stores.powder < 1 ? 'No powder left.' : null },
    { id: 'charge', title: 'Charge', does: 'Hits harder, costs more men.', blocked: b.us.spirit < 35 ? 'The men are too shaken to charge.' : null },
    { id: 'dig', title: 'Dig in', does: 'Lose fewer, hit less.', blocked: b.us.dug ? 'They are already dug in.' : null },
    { id: 'back', title: 'Fall back', does: 'Leave the field in good order.', blocked: null },
  ];
}

export function tactic(w: War, t: Tactic): string | null {
  const b = w.battle, f = hid(w).fight;
  if (w.phase !== 'battle' || !b || !f) return 'There is no battle now.';
  if (b.over) return 'The battle is over.';
  const o = b.orders.find((x) => x.id === t);
  if (!o) return 'No such order.';
  if (o.blocked) return o.blocked;
  const enemy = w.armies.find((a) => a.id === f.theirs)!;
  const mine = ourArmies(w).filter((a) => f.ours.includes(a.id));
  const total = mine.reduce((n, a) => n + a.men, 0);
  const drill = total ? mine.reduce((n, a) => n + a.drill * a.men, 0) / total : 25;
  const us: Force = { men: b.us.men, start: b.us.start, spirit: b.us.spirit, drill, guns: mine.reduce((n, a) => n + a.guns, 0), dug: b.us.dug, powder: w.stores.powder > 0 };
  const them: Force = { men: b.them.men, start: b.them.start, spirit: b.them.spirit, drill: enemy.drill, guns: enemy.guns, dug: b.them.dug, powder: true };
  if (t === 'volley' || t === 'charge') w.stores.powder = Math.max(0, w.stores.powder - 1);
  const weAttack = f.attacker === 'us';
  const [att, def] = weAttack ? [us, them] : [them, us];
  const their = theirTactic(them, us, !weAttack, b.round);
  const cover = f.kind === 'heights' ? 0.25 : TOWNS[b.town].cover;
  const names: [string, string] = weAttack ? ['Our men', 'The regulars'] : ['The regulars', 'Our men'];
  const battery = weAttack ? 0 : level(w, b.town, 'battery') * 0.1;
  const ground = f.kind !== 'storm' ? { cover: Math.min(0.55, cover + battery) } : f.lucky ? { cover: 0, edge: 1.5 } : { cover: 0.4, edge: 0.75, bite: 1.3 };
  const r = fightRound(att, def, ground, weAttack ? t : their, weAttack ? their : t, b.round, names, () => rand(w));
  const [nu, nt] = weAttack ? [r.att, r.def] : [r.def, r.att];
  Object.assign(b.us, { men: nu.men, spirit: nu.spirit, dug: nu.dug });
  Object.assign(b.them, { men: nt.men, spirit: nt.spirit, dug: nt.dug });
  b.told.push(...r.told);
  if (w.stores.powder < 1 && !r.over && !b.told.includes(NO_POWDER)) b.told.push(NO_POWDER);
  if (r.over) {
    const won = (r.over === 'att') === weAttack;
    const place = nameOf(b.town);
    const text = t === 'back' ? 'Our men fall back in good order.'
      : weAttack ? (won ? `The regulars give up ${place}.` : `Our attack on ${place} fails. The men draw off.`)
      : won ? `The attack on ${place} is beaten back.` : `Our men leave ${place} to them.`;
    b.over = { won, text };
  } else b.round++;
  orders(w);
  return null;
}

/** nearest place a beaten army of ours can go */
function refuge(w: War, town: TownId): TownId {
  const near = reach(w, town, 1, 'us').concat(reach(w, town, 2, 'us'));
  return near.find((t) => w.towns[t].held !== 'crown' && t !== 'ticonderoga' && t !== 'boston') ?? 'worcester';
}

export function closeBattle(w: War, beats: Beat[]): void {
  const b = w.battle!, f = hid(w).fight!;
  const won = b.over!.won;
  const lostUs = b.us.start - b.us.men, lostThem = b.them.start - b.them.men;
  hid(w).lost += lostUs;
  const mine: Army[] = ourArmies(w).filter((a) => f.ours.includes(a.id));
  const share = b.us.men / Math.max(1, b.us.start);
  for (const a of mine) {
    a.men = Math.round(a.men * share);
    a.spirit = Math.max(25, Math.min(100, b.us.spirit + (won ? 15 : 0)));
    a.drill = Math.min(100, a.drill + 8);
    a.dug = false;
    a.to = null;
    a.at = won ? b.town : f.attacker === 'us' ? f.from : refuge(w, b.town);
  }
  if (f.militia) {
    const home = Math.round(f.militia * share * 0.5);
    const host = ourArmies(w).find((a) => a.id === 'ward') ?? ourArmies(w)[0];
    if (host) host.men += home;
  }
  const enemy = w.armies.find((a) => a.id === f.theirs)!;
  enemy.men = b.them.men;
  enemy.spirit = Math.max(30, b.them.spirit);
  const t = w.towns[b.town];
  if (won) addWill(w, -(2 + lostThem / 300));
  if (enemy.id === 'garrison') {
    if (won) { garrisonLeaves(w, f.kind === 'heights' ? 'guns' : 'storm', beats); if (f.kind === 'storm') afterStorm(w, b, true); }
    else if (f.kind === 'heights') for (const a of mine) a.guns = Math.round(a.guns / 2);
  } else if (won) {
    const g = garrison(w);
    if (enemy.id === 'column' && g) g.men += enemy.men;
    removeArmy(w, enemy.id);
    t.held = b.town === 'ticonderoga' || b.town === 'boston' ? 'us' : null;
    addLean(w, b.town, b.town === 'ticonderoga' ? 130 : 12);
    if (b.town === 'ticonderoga') fort(w);
  } else if (f.attacker === 'crown') {
    t.held = 'crown';
    enemy.at = b.town;
    addLean(w, b.town, -20);
  }
  for (const a of ourArmies(w)) if (a.men < 100) removeArmy(w, a.id);
  if (enemy.id !== 'garrison' && enemy.men < 80) removeArmy(w, enemy.id);
  const warren = w.people.warren;
  if (warren.alive && !warren.held && warren.at === b.town && rand(w) < 0.25) {
    warren.alive = false;
    warren.here = false;
    warren.where = 'Fallen';
    word(beats, 'Joseph Warren is killed in the fighting.', b.town);
    note(w, `Joseph Warren fell at ${nameOf(b.town)}.`);
  }
  const line = `${b.title}: ${won ? 'won' : 'lost'}. We lost ${fmt(lostUs)} men, the regulars ${fmt(lostThem)}.`;
  note(w, line);
  word(beats, line, b.town);
  w.battle = null;
  hid(w).fight = null;
}
