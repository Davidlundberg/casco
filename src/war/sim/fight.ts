/** Puts the battle rules to the war: who fights, what the screens see, and what follows. */
import type { Army, Beat, Tactic, TownId, War } from '../types';
import { fightRound, theirTactic, type Force } from './battle';
import { TOWNS } from './data';
import { leaveByGuns } from './crown';
import { odds } from './odds';
import { startWar } from './rising';
import { addLean, armiesAt, garrison, hid, has, nameOf, newArmy, note, ourArmies, rand, reach, removeArmy, type Hidden } from './lib';
import { afterBattle } from './mirrors';

type Fight = NonNullable<Hidden['fight']>;

export function startBattle(w: War, town: TownId, kind: Fight['kind'], attacker: Fight['attacker'], theirs: string, from: TownId, ours: string[], militia = 0): void {
  const enemy = w.armies.find((a) => a.id === theirs);
  const mine = ours.map((id) => w.armies.find((a) => a.id === id)!);
  if (!enemy || (!mine.length && !militia)) return;
  // a prepared assault still needs the night to go its way
  const lucky = kind === 'storm' && odds(w).prepared && rand(w) < 0.57;
  hid(w).fight = { attacker, from, kind, ours, theirs, militia, lucky };
  const men = mine.reduce((n, a) => n + a.men, militia);
  const lead = mine.slice().sort((a, b) => b.men - a.men)[0];
  const dug = attacker === 'crown' && (has(w, town, 'works') || mine.some((a) => a.dug) || kind === 'hill' || kind === 'heights');
  w.battle = {
    town, round: 1, title: kind === 'storm' ? 'The storming of Boston' : kind === 'hill' ? 'The hill above Charlestown' : kind === 'heights' ? 'The Heights above Boston' : `The fight at ${nameOf(town)}`,
    ground: kind === 'storm' && w.season.name === 'Winter' ? 'ice on the flats' : kind === 'heights' ? 'the Heights over the harbour' : TOWNS[town].ground,
    us: { army: lead?.id ?? 'militia', leader: lead?.leader ?? "the town's captains", men, start: men, spirit: lead?.spirit ?? 65, dug },
    them: { army: enemy.id, leader: enemy.leader, men: enemy.men, start: enemy.men, spirit: lucky ? 55 : enemy.spirit, dug: kind === 'storm' ? !lucky : attacker === 'us' && (enemy.dug || has(w, town, 'works')) },
    orders: [], told: [kind !== 'storm' ? 'The two sides are in sight.' : lucky ? 'The columns are on them before the lines are manned.' : 'The lines are manned and waiting for you.'], over: null,
  };
  w.phase = 'battle';
  orders(w);
}

function orders(w: War): void {
  const b = w.battle!;
  const none = w.stores.powder < 1;
  b.orders = b.over ? [] : [
    { id: 'volley', title: 'Fire a volley', does: 'Steady fire. Uses 1 powder.', blocked: none ? 'No powder left.' : null },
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
  const avg = (k: 'drill'): number => mine.length ? mine.reduce((n, a) => n + a[k] * a.men, 0) / total : 25;
  const us: Force = { men: b.us.men, start: b.us.start, spirit: b.us.spirit, drill: avg('drill'), guns: mine.reduce((n, a) => n + a.guns, 0), dug: b.us.dug, powder: w.stores.powder > 0 };
  const them: Force = { men: b.them.men, start: b.them.start, spirit: b.them.spirit, drill: enemy.drill, guns: enemy.guns, dug: b.them.dug, powder: true };
  if (t === 'volley' || t === 'charge') w.stores.powder = Math.max(0, w.stores.powder - 1);
  const weAttack = f.attacker === 'us';
  const [att, def] = weAttack ? [us, them] : [them, us];
  const their = theirTactic(them, us, !weAttack, b.round);
  let cover = TOWNS[b.town].cover;
  if (f.kind === 'hill' || f.kind === 'heights') cover = 0.25;
  const names: [string, string] = weAttack ? ['Our men', 'The regulars'] : ['The regulars', 'Our men'];
  const ground = f.kind !== 'storm' ? { cover } : f.lucky ? { cover: 0, edge: 1.5 } : { cover: 0.4, edge: 0.7, bite: 1.4 };
  const r = fightRound(att, def, ground, weAttack ? t : their, weAttack ? their : t, b.round, names, () => rand(w));
  const [nu, nt] = weAttack ? [r.att, r.def] : [r.def, r.att];
  Object.assign(b.us, { men: nu.men, spirit: nu.spirit, dug: nu.dug });
  Object.assign(b.them, { men: nt.men, spirit: nt.spirit, dug: nt.dug });
  b.told.push(...r.told);
  if (r.over) {
    const won = (r.over === 'att') === weAttack;
    const place = nameOf(b.town);
    const text = t === 'back' ? 'Our men fall back in good order.'
      : weAttack ? (won ? `The regulars give up ${place}.` : `Our attack on ${place} fails. The men draw off.`)
      : won ? `The attack on ${place} is beaten back.` : `Our men leave ${place} to them.`;
    b.over = { won, text };
    b.told.push(text);
  } else b.round++;
  orders(w);
  return null;
}

/** nearest place a beaten army of ours can go */
function refuge(w: War, town: TownId): TownId {
  const near = reach(w, town, 1, 'us').concat(reach(w, town, 2, 'us'));
  return near.find((t) => w.towns[t].held !== 'crown' && t !== 'ticonderoga') ?? 'worcester';
}

export function closeBattle(w: War, beats: Beat[]): void {
  const b = w.battle!, f = hid(w).fight!;
  const won = b.over!.won;
  const lostUs = b.us.start - b.us.men, lostThem = b.them.start - b.them.men;
  hid(w).lost += lostUs;
  const mine: Army[] = ourArmies(w).filter((a) => f.ours.includes(a.id));
  const share = b.us.men / b.us.start;
  for (const a of mine) {
    a.men = Math.round(a.men * share);
    a.spirit = Math.max(25, Math.min(100, b.us.spirit + (won ? 15 : 0)));
    a.drill = Math.min(100, a.drill + 8);
    a.dug = false;
    a.to = null;
    if (!won) a.at = f.attacker === 'us' ? f.from : refuge(w, b.town);
    else a.at = b.town;
  }
  if (f.militia) {
    const home = Math.round(f.militia * share * 0.6);
    const ward = ourArmies(w).find((a) => a.id === 'ward');
    if (ward) ward.men += home; else newArmy(w, 'ward', "Ward's militia", 'Artemas Ward', null, home, 'cambridge', 30);
  }
  const enemy = w.armies.find((a) => a.id === f.theirs)!;
  enemy.men = b.them.men;
  enemy.spirit = Math.max(30, b.them.spirit);
  const t = w.towns[b.town];
  if (won && f.kind === 'heights') leaveByGuns(w, beats);
  else if (won) {
    if (enemy.id === 'garrison') {
      hid(w).freed = 'storm';
      hid(w).freedAt = w.season.n;
      hid(w).returnAt = w.season.n + 1;
      hid(w).returnMen = enemy.men;
      w.towns.boston.built = w.towns.boston.built.filter((x) => x === 'watch');
    }
    const g = garrison(w);
    if (enemy.id === 'column' && g) g.men += enemy.men;
    removeArmy(w, enemy.id);
    t.held = f.kind === 'first' ? null : 'us';
    addLean(w, b.town, b.town === 'ticonderoga' ? 130 : 15);
  } else if (f.attacker === 'crown') {
    if (f.kind === 'heights') for (const a of mine) a.guns = Math.round(a.guns / 2);
    else if (f.kind !== 'hill' || w.armies.includes(enemy)) { t.held = 'crown'; enemy.at = b.town; }
    addLean(w, b.town, -20);
  } else if (enemy.id === 'garrison') addLean(w, 'boston', -5);
  for (const a of w.armies.filter((x) => x.side === 'us' && x.men < 150)) removeArmy(w, a.id);
  if (enemy.men < 100 && w.armies.includes(enemy)) removeArmy(w, enemy.id);
  if (f.kind === 'first') startWar(w, b.town, beats);
  if (won) for (const a of armiesAt(w, b.town)) a.spirit = Math.min(100, a.spirit + 5);
  const line = `${b.title}: ${won ? 'won' : 'lost'}. We lost ${lostUs} men, the regulars ${lostThem}.`;
  note(w, line);
  beats.push({ kind: 'word', text: line, town: b.town });
  w.battle = null;
  hid(w).fight = null;
  afterBattle(w, f.kind, b, won, beats);
}
