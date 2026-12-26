/** Every order open at a town, with its price, its effect in words and why it is blocked. */
import type { Choice, OrderKind, PersonId, Stores, TownId, War } from '../types';
import { BUILDS, COMMANDERS, TOWNS, type Build, type CommanderId } from './data';
import { lines, odds } from './odds';
import { COMMANDER_SAYS, says } from './says';
import { terms, TRUSTED } from './terms';
import { armiesAt, garrison, has, hid, isOurs, nameOf, ourArmies, reach, short } from './lib';

export const raiseMen = (w: War, town: TownId): number => {
  const t = w.towns[town];
  const base = 250 + Math.max(0, t.lean) * 4 + (has(w, town, 'drill') ? 300 : 0) + (has(w, town, 'smithy') ? 200 : 0);
  return Math.round(base * (w.war ? 1.2 : 0.6) * (hid(w).gloom > 0 ? 0.7 : 1) / 50) * 50;
};

interface Spec { kind: OrderKind; arg: string; title: string; does: string; coin?: number; powder?: number; person?: PersonId; army?: string; to?: TownId; says?: string; why?: string | null }

function builds(w: War, town: TownId): Spec[] {
  const t = w.towns[town];
  const left = TOWNS[town].builds.filter((b) => !has(w, town, b) && !(b === 'wharf' && town === 'boston' && t.held === 'crown')
    && !((b === 'cellars' || b === 'watch') && w.war));
  return left.map((b: Build) => {
    const s = BUILDS[b];
    const why = town !== 'boston' && t.held === 'crown' ? 'The regulars hold the town.'
      : t.lean <= -34 ? `${nameOf(town)} will not have you build here.`
      : hid(w).queue.some((q) => q.key.startsWith(`build|${town}|`)) ? 'One building at a time here.' : null;
    return { kind: 'build', arg: b, title: s.title, does: s.does, coin: s.coin, powder: s.powder, why };
  });
}

/** who goes first when more than three have business in a town */
const ORDER: PersonId[] = ['knox', 'washington', 'adams', 'hancock', 'revere', 'warren'];

function sends(w: War, town: TownId): Spec[] {
  const offered = ORDER.map((who) => ({ who, list: terms(w, town, who) })).filter((o) => o.list.length);
  offered.sort((a, b) => Number(w.people[a.who].spent) - Number(w.people[b.who].spent));
  return offered.slice(0, 3).flatMap(({ who, list }) => {
    const p = w.people[who];
    return list.slice(0, p.trust >= TRUSTED ? 3 : 2).map((t, i): Spec => ({
      kind: 'send', arg: `${who}:${t.id}`, person: who, title: t.title, does: t.does, coin: has(w, 'boston', 'committee') && t.coin ? t.coin - 1 : t.coin, powder: t.powder,
      says: says(w, town, who, t.id, i === 0), why: p.spent ? `${p.name} is already busy this season.` : t.why,
    }));
  });
}

function armyOrders(w: War, town: TownId): Spec[] {
  const out: Spec[] = [], marches: Spec[] = [], t = w.towns[town];
  const busy = (id: string): string | null => hid(w).moved.includes(id) ? 'They already have orders.' : null;
  const siege = !!garrison(w) && w.war;
  if (town === 'boston' && siege) {
    const inLines = lines(w), o = odds(w);
    if (inLines.length) {
      const lead = inLines.slice().sort((x, y) => y.men - x.men)[0]!;
      const rash = o.words.startsWith('Against'), wash = w.people.washington;
      const put = rash && wash.here && wash.trust < 40;
      out.push({ kind: 'march', arg: lead.id, army: lead.id, to: town, title: `Storm Boston: ${short(lead)}`,
        does: put ? `${o.words}. Washington objects: spirit -20.` : `${o.men} against ${o.them}. ${o.words}.`,
        why: busy(lead.id) ?? (put && lead.leaderId === 'washington' ? 'Washington refuses. He will not order so rash a thing.' : null) });
    }
    if (inLines.some((a) => a.guns > 0)) {
      const ready = inLines.some((a) => a.guns >= 10);
      out.push({ kind: 'dig', arg: 'heights', title: 'Guns on the Heights', does: 'Threaten the fleet; the regulars leave or attack', coin: 4, powder: 6, why: ready ? null : 'Ten guns are needed in the lines.' });
    }
  }
  if (siege && (town === 'charlestown' || town === 'cambridge') && armiesAt(w, town).length) {
    out.push({ kind: 'dig', arg: 'raid', title: 'Raid the harbour islands', does: 'Cut their food: regulars lose one in twenty', coin: 2, powder: 2,
      why: hid(w).queue.some((q) => q.key.endsWith('|raid')) ? 'The boats are already out.' : null });
  }
  for (const a of ourArmies(w)) {
    if (town === 'boston' && garrison(w)) break;
    if (a.at === town || !reach(w, a.at, 2, 'us').includes(town)) continue;
    const foe = w.armies.find((x) => x.side === 'crown' && x.at === town);
    const attack = t.held === 'crown' || !!foe;
    const why = busy(a.id) ?? (attack && !w.war ? 'No one fires on the regulars yet.' : null);
    const rash = !!foe && a.men < foe.men * 0.9, wash = w.people.washington;
    const put = rash && w.war && wash.here && wash.trust < 40;
    marches.push({ kind: 'march', arg: a.id, army: a.id, to: town,
      why: why ?? (put && a.leaderId === 'washington' ? 'Washington refuses. He will not order so rash a thing.' : null),
      title: attack && w.war ? `Attack with ${short(a)}` : `March ${short(a)} here`,
      does: put ? 'Washington calls it rash: his men lose spirit' : foe && w.war ? `${a.men} against ${foe.men}. ${a.men > foe.men * 1.3 ? 'A fair chance' : rash ? 'Against the odds' : 'A hard fight'}.` : `${a.men} men arrive this season` });
  }
  marches.sort((x, y) => Number(!!x.why) - Number(!!y.why));
  out.push(...marches.slice(0, 2));
  for (const a of armiesAt(w, town).slice(0, 2)) {
    out.push({ kind: 'raise', arg: a.id, army: a.id, title: `Enlist men for ${short(a)}`, does: `About ${raiseMen(w, town)} more men`, coin: 4,
      why: busy(a.id) ?? (isOurs(t) ? null : 'Too few here will sign. Win the town first.') });
    if (w.war && !a.dug && (t.held === 'crown' || TOWNS[town].roads.some((r) => w.towns[r].held === 'crown'))) {
      out.push({ kind: 'dig', arg: a.id, army: a.id, title: `${short(a)} digs in`, does: 'Lose fewer if attacked here', coin: 1, why: busy(a.id) });
    } else if (a.drill < 90) {
      out.push({ kind: 'drill', arg: a.id, army: a.id, title: `Drill ${short(a)}'s men`, does: `Drill ${a.drill} to ${Math.min(100, a.drill + 15)}`, coin: 2, why: busy(a.id) });
    }
  }
  for (const [id, c] of Object.entries(COMMANDERS) as [CommanderId, (typeof COMMANDERS)[CommanderId]][]) {
    if (c.town !== town || w.armies.some((a) => a.id === id)) continue;
    const why = !w.war && id !== 'ward' ? 'Men will not march until fighting starts.' : !isOurs(t) ? 'The town must warm to us first.'
      : hid(w).queue.some((q) => q.key === `raise|${town}|new-${id}`) ? 'Already ordered.' : null;
    out.unshift({ kind: 'raise', arg: `new-${id}`, title: `Call ${c.leader.split(' ').pop()} to arms`, does: `A new army of ${c.men} men`, coin: 6, powder: 2, says: COMMANDER_SAYS[id], why });
  }
  return out;
}

export function choices(w: War, town: TownId): Choice[] {
  if (!TOWNS[town]) return [];
  const phase = w.phase === 'orders' ? null : w.phase === 'news' ? 'Answer the news first.' : w.phase === 'end' ? 'The war is over.' : 'Wait until this is settled.';
  const full = w.orders.length >= w.ordersMax ? 'No orders left this season.' : null;
  const specs = [...sends(w, town), ...armyOrders(w, town), ...builds(w, town)];
  const list = specs.map((s): Choice => {
    const cost: Partial<Stores> = {};
    if (s.coin) cost.coin = s.coin;
    if (s.powder) cost.powder = s.powder;
    const key = `${s.kind}|${town}|${s.arg}`;
    const poor = (s.coin ?? 0) > w.stores.coin ? `Needs ${s.coin} coin.` : (s.powder ?? 0) > w.stores.powder ? `Needs ${s.powder} powder.` : null;
    return { key, kind: s.kind, title: s.title, does: s.does, cost, town, person: s.person, army: s.army, to: s.to, says: s.says,
      blocked: phase ?? (hid(w).queue.some((q) => q.key === key) ? 'Already ordered.' : null) ?? s.why ?? full ?? poor };
  });
  // besides people, at most four: blocked ones give way first, then the second of a kind
  const rest = list.filter((c) => !c.person);
  while (rest.length > 4) {
    const spare = (kind: OrderKind): number => (rest.filter((c) => c.kind === kind).length > 1 ? rest.map((c) => c.kind).lastIndexOf(kind) : -1);
    const i = [rest.map((c) => !!c.blocked).lastIndexOf(true), spare('drill'), spare('raise'), spare('march'), spare('build'), rest.length - 1].find((n) => n >= 0)!;
    list.splice(list.indexOf(rest[i]!), 1);
    rest.splice(i, 1);
  }
  return list;
}

export function give(w: War, key: string): string | null {
  const [kind, town] = key.split('|') as [string, TownId];
  const c = TOWNS[town] ? choices(w, town).find((x) => x.key === key) : undefined;
  if (!c) return `There is no such order${kind ? '' : ' here'}.`;
  if (c.blocked) return c.blocked;
  const coin = c.cost.coin ?? 0, powder = c.cost.powder ?? 0;
  w.stores.coin -= coin;
  w.stores.powder -= powder;
  if (c.person) w.people[c.person].spent = true;
  const arg = key.split('|')[2]!;
  const storm = c.kind === 'march' && town === 'boston';
  if (c.army) hid(w).moved.push(...(storm ? lines(w).map((a) => a.id) : [c.army]));
  hid(w).queue.push({ key, coin, powder, person: c.person ?? null });
  const lead = c.kind === 'march' || c.kind === 'raise' || c.kind === 'drill' || (c.kind === 'dig' && arg !== 'heights' && arg !== 'raid');
  const title = c.kind === 'march' && c.title.endsWith(' here') ? `${c.title.slice(0, -5)} to ${nameOf(town)}` : lead ? `${c.title}, ${nameOf(town)}` : c.person ? `${w.people[c.person].name}: ${c.title}, ${nameOf(town)}` : storm ? c.title : `${c.title}: ${nameOf(town)}`;
  w.orders.push({ key, title });
  return null;
}

export function undo(w: War, key: string): string | null {
  if (w.phase !== 'orders') return 'It is too late to take that back.';
  const q = hid(w).queue, i = q.findIndex((x) => x.key === key);
  if (i < 0) return 'That order was not given.';
  const [o] = q.splice(i, 1);
  w.stores.coin += o!.coin;
  w.stores.powder += o!.powder;
  if (o!.person) w.people[o!.person].spent = false;
  const [kind, , arg] = key.split('|') as [string, string, string];
  const [, place] = key.split('|');
  if (['march', 'raise', 'drill', 'dig'].includes(kind)) {
    const freed = kind === 'march' && place === 'boston' ? lines(w).map((a) => a.id) : [arg];
    hid(w).moved = hid(w).moved.filter((a) => !freed.includes(a));
  }
  w.orders = w.orders.filter((x) => x.key !== key);
  return null;
}
