/** One thing worth doing now, scored from the same choices the player sees. */
import type { Choice, War } from '../types';
import { abroad, choices } from './choices';
import { TOWN_IDS } from './data';
import { colonyWith, dial, garrison, hid, level, ourArmies, ourMen } from './lib';
import { columnSize, menAt, needed, postAt } from './posts';
import { payOf, policyOn } from './upkeep';

type Road = NonNullable<Choice['road']>;
type Score = [number, string, Road] | null;

export const BOYCOTT = 'Switch on the boycott in The cause: London will barely move without it. Then:';
const ROADS_SAY: Record<Road, string> = { arms: 'By arms', purse: 'By the purse', union: 'By union' };

function peaceOrWar(w: War, c: Choice): Score {
  const [kind, place = '', arg = ''] = c.key.split('|');
  const t = c.town ? w.towns[c.town] : null;
  const g = garrison(w);
  const what = arg.split(':')[0]!, way = arg.split(':')[1] ?? '';
  const coin = c.cost.coin ?? 0;
  // union needs London worn down too, so on that road arguing there is union work
  const london: Road = onRoad(w) === 'union' && w.will >= 50 ? 'union' : 'purse';
  // keep enough back to pay the army
  const spare = w.stores.coin - coin >= payOf(w) * 2;
  const armed = ourMen(w);

  if (kind === 'attack') {
    if (way === 'raid' || arg.startsWith('raid')) return [62, 'Raid the islands and leave them hungry.', 'arms'];
    if (c.town === 'boston') return w.war && c.does.includes('A fair chance') ? [97, 'The chance is fair. Storm Boston.', 'arms'] : null;
    if (w.war && c.does.includes('A fair chance')) return [70, `Drive the regulars out of ${t!.name}.`, 'arms'];
    if (w.war && c.town === 'ticonderoga') return [72, 'Take Ticonderoga. Its cannon can free Boston.', 'arms'];
    return null;
  }
  const threat = hid(w).post ?? hid(w).column;
  if (kind === 'guard') {
    if (what === 'face') return [93, `Face them down at ${t!.name}.`, 'union'];
    if (w.war) return null;
    if (threat === c.town) return [79, `Stand guard. They mean to come to ${t!.name}.`, 'union'];
    if (t!.lean < 34) return [48, `Have a company stand guard. A guard can win ${t!.name} over.`, 'union'];
    if (t!.lean < 42) return [48, `Have a company stand guard. ${t!.name} is wavering.`, 'union'];
    // an idle company is set to guard once, and stays there
    return w.armies.find((a) => a.id === c.army)?.guarding ? null : [37, `Set a guard at ${t!.name}. It stands until you say otherwise.`, 'union'];
  }
  if (kind === 'march') {
    if (!w.war) {
      const a = w.armies.find((x) => x.id === arg)!;
      const watch = postAt(w, c.town!);
      if (watch) return menAt(w, c.town!) + a.men >= needed(watch.men) && !postAt(w, a.at) ? [81, `March to ${t!.name} and face their guard.`, 'union'] : null;
      if (threat === c.town && a.at !== threat && !menAt(w, c.town!)) return [76, `Get a company to ${t!.name} before they do.`, 'union'];
      return t!.lean < 34 && w.towns[a.at].lean >= 50 && !c.does.includes('near Boston') && t!.held === null ? [41, `Move a company to ${t!.name}, to guard it next turn.`, 'union'] : null;
    }
    const a = w.armies.find((x) => x.id === arg)!;
    if (place === 'cambridge' && g && a.at !== 'charlestown') return [82, `Bring ${a.leader} to the lines at Cambridge.`, 'arms'];
    return null;
  }
  if (kind === 'dig') {
    if (arg === 'heights') return [100, 'The guns are here. Put them on the Heights.', 'arms'];
    return null;
  }
  if (kind === 'raise') {
    if (!w.war) {
      if (arg.startsWith('new-')) return w.stores.coin - coin >= 20 && ourArmies(w).length < 3 ? [38, 'Raise another company to hold the towns.', 'union'] : null;
      const watch = postAt(w, c.town!);
      return (watch && menAt(w, c.town!) < needed(watch.men)) || (threat === c.town && menAt(w, c.town!) < needed(columnSize(w))) ? [74, 'More men, to face theirs.', 'union'] : null;
    }
    if (!g || armed > g.men * 2.2) return null;
    if (arg.startsWith('new-')) return spare ? [84, 'Raise another company.', 'arms'] : null;
    return spare ? [68, 'Enlist more men.', 'arms'] : null;
  }
  if (kind === 'drill') {
    if (what === 'arm') return w.stores.coin - coin >= (w.war ? 8 : 6) ? [w.war ? 63 : 45, 'Arm and pay your men well.', 'arms'] : null;
    const a = w.armies.find((x) => x.id === arg)!;
    return a.drill < (w.war ? 55 : 80) && spare ? [w.war ? 56 : 34, `Drill ${a.leader}'s men.`, 'arms'] : null;
  }
  if (kind === 'spy') {
    if (arg === 'unmask') return [w.war ? 40 : 88, 'Someone is talking. Look for the informer.', 'arms'];
    if (arg === 'ring') return place === 'boston' ? [86, 'Set eyes in Boston. They warn you of arrests.', 'arms'] : null;
    if (arg === 'mail') return [70, 'Read their mail and print it.', 'purse'];
    return null;
  }
  if (kind === 'sabotage') {
    const risky = /two chances|even chance/i.test(c.risk ?? '');
    if (arg === 'cargo') return w.temper < 62 || w.war ? [risky ? 30 : 60, `Turn back the cargo at ${t!.name}. It hurts London's purse.`, 'purse'] : null;
    if (arg === 'cutter') return w.temper < 50 || w.war ? [risky ? 28 : 58, 'Burn the revenue ship.', 'purse'] : null;
    if (arg === 'guns' || arg === 'forage') return w.war && !risky ? [55, 'Night work against the regulars.', 'arms'] : null;
    if (arg === 'powder') return w.war && w.stores.powder < 8 && !risky ? [w.stores.powder < 3 ? 86 : 66, 'Carry off their powder.', 'arms'] : null;
    return null;
  }
  if (kind === 'build') {
    if (arg === 'privateer') return spare ? [63, `An armed ship from ${t!.name} hurts London.`, 'purse'] : null;
    if (arg === 'works') return spare && w.stores.coin - coin >= 4 ? [threat === c.town ? 75 : 39, `Works keep ${t!.name} safe.`, 'arms'] : null;
    const have = level(w, c.town!, arg as 'wharf');
    if (!spare) return null;
    const cheap = have === 0 ? 0 : have === 1 ? -8 : w.stores.coin >= 50 ? 0 : -14;
    const rich = w.stores.coin - coin >= 4;
    if (!rich) return null;
    if (arg === 'press') return [66 + cheap, 'A press wins towns and colonies, turn after turn.', 'union'];
    if (arg === 'committee') return [68 + cheap, 'A committee room draws the colonies closer.', 'union'];
    if (arg === 'meeting') return [t!.lean < 50 ? 57 + cheap : 46 + cheap, t!.lean < 34 ? `A meeting house can win ${t!.name} over.` : `A meeting house warms ${t!.name}.`, 'union'];
    if (['wharf', 'fishery', 'fur', 'shipyard'].includes(arg)) return [(w.when.month < 60 ? 61 : 44) + cheap, `More coin every turn from ${t!.name}.`, 'purse'];
    if (arg === 'cellars') return place === 'boston' && !w.war && have < 2 ? [40, 'Hide arms while you can.', 'arms'] : null;
    if (arg === 'powder') return w.war || w.temper >= 60 ? [w.war && w.stores.powder < 3 ? 80 : 58 + cheap, 'You will need powder.', 'arms'] : null;
    if (arg === 'drill') return w.war && have < 1 ? [42, 'A drill ground makes better soldiers.', 'arms'] : null;
    if (arg === 'storehouse') return w.war && payOf(w) > 4 ? [45, 'A storehouse makes the army cheaper.', 'arms'] : null;
    return null;
  }
  // send
  if (place === 'london') {
    if (what === 'franklin' && way === 'argue') return [93, "Have Franklin work on London. It wears down their will.", london];
    return [94, 'Franklin has letters that will help you.', 'union'];
  }
  if (place === 'congress') return colonyWith(w) < 13 ? [90, 'Speak in Congress. Every colony hears it.', 'union'] : null;
  if (place.startsWith('colony:')) {
    const col = w.colonies.find((x) => x.id === place.slice(7))!;
    const name = col.name;
    // the nearest colonies first
    return [72 + Math.round(col.lean / 8), `${w.people[c.person!].name} can win ${name}. Union needs all thirteen.`, 'union'];
  }
  if (what === 'free') return [95, 'Get your man out of the Castle.', 'union'];
  if (what === 'envoy') return w.when.month > 12 && spare && !w.nations.find((n) => n.id === way)!.trade ? [34, 'An envoy may open trade.', 'purse'] : null;
  if (what === 'jadams') {
    if (!w.war && w.temper >= 28) return [w.temper >= 60 ? 99 : 87, 'Keep it lawful. The temper is rising.', 'union'];
    return t!.lean < 34 ? [50, `John Adams can win ${t!.name}.`, 'union'] : null;
  }
  const weak = t!.lean < 34, soft = t!.lean < 46;
  if (way === 'refuse') return [89, `Get the merchants of ${t!.name} to stop buying from London.`, london];
  if (way === 'route') return spare ? [64, `A trade route with ${t!.name} pays every turn.`, 'purse'] : null;
  if (way === 'money') return w.stores.coin < 5 ? [59, 'Coin is short. Borrow.', 'purse'] : null;
  if (way === 'powder') return w.war && w.stores.powder < 8 ? [w.stores.powder < 3 ? 89 : 69, 'Bring in powder by sea.', 'arms'] : null;
  if (way === 'ride') {
    if (hid(w).column === c.town) return [80, `Warn ${t!.name} before they come.`, 'arms'];
    return weak ? [52, `Win ${t!.name} over with the news.`, 'union'] : null;
  }
  if (way === 'rouse') return weak && (w.war || w.temper < 25) ? [54, `Samuel Adams can turn ${t!.name}.`, 'union'] : null;
  if (way === 'speak') return weak ? [56, `Win ${t!.name} over.`, 'union'] : soft && c.person !== 'church' ? [38, `Keep ${t!.name} with you.`, 'union'] : null;
  if (way === 'haul') return [85, 'Bring the guns from the west.', 'arms'];
  if (way === 'cannon') return spare ? [w.war ? 61 : 40, 'Buy cannon while there is money.', 'arms'] : null;
  if (way === 'guns') return spare && g && ourArmies(w).reduce((n, a) => n + a.guns, 0) < 10 ? [58, 'Find guns for the lines.', 'arms'] : null;
  if (way === 'train' || way === 'drill') return spare && ourArmies(w).some((a) => a.at === c.town && a.drill < 60) ? [57, 'Drill the men in the lines.', 'arms'] : null;
  if (way === 'tend' || way === 'feed') return spare ? [36, 'See to the men.', 'arms'] : null;
  return null;
}

/** a steady pick among near-equals, so two wars are not played the same way */
function among(seed: number, turn: number, order: number, n: number): number {
  let h = Math.imul(seed ^ 0x2c1b3c6d, 0x85ebca6b) ^ Math.imul(turn * 64 + order + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) % n;
}

/** the road the player is on: how far along, and where the orders have gone */
function onRoad(w: War): Road {
  const t = hid(w).tally, total = t.arms + t.purse + t.union;
  if (w.war) return 'arms';
  // before anything is done, one war leans to the purse and the next to union
  const lean: Road = among(w.seed, 0, 0, 2) ? 'purse' : 'union';
  if (total < 12) return lean;
  const part = (r: 'purse' | 'union'): number => w.roads.find((x) => x.id === r)!.part + (0.5 * t[r]) / total + (r === lean ? 0.2 : 0);
  return part('purse') > part('union') ? 'purse' : 'union';
}

/** "Warren to Portsmouth: keep it with you." : the same advice for two people must not read the same */
function named(w: War, c: Choice, text: string): string {
  if (c.kind === 'send' && c.person && c.town) return `Send ${w.people[c.person].name} to ${w.towns[c.town].name}. ${text}`;
  return c.town && !text.includes(w.towns[c.town].name) ? `${w.towns[c.town].name}: ${text}` : text;
}

export function hint(w: War): { text: string; town: Choice['town']; key: string; road: Road } | null {
  if (w.phase !== 'orders') return null;
  // enough is enough: the turn is ready to end
  const given = w.orders.filter((o) => !hid(w).kept.includes(o.key)).length;
  if (given >= (w.war ? 8 : 6)) return null;
  const all: { n: number; text: string; town: Choice['town']; key: string; road: Road }[] = [];
  const road = onRoad(w);
  // nobody is walked into war: that takes a player who has plainly chosen arms
  const arming = w.war || policyOn(w, 'muster');
  const offer = (c: Choice): void => {
    if (c.blocked) return;
    if (!arming && (c.starts || c.does.includes('This may bring'))) return;
    // once being caught means the Castle, the leaders are not risked, and nobody is sent on long odds
    if ((c.kind === 'spy' || c.kind === 'sabotage') && c.risk && (w.war || w.temper >= 60)) {
      if (c.person === 'adams' || c.person === 'hancock' || !/in ten|in five|in four|in three/.test(c.risk)) return;
    }
    const s = peaceOrWar(w, c);
    // small matters are left to the player
    if (!s || s[0] < 36) return;
    if (c.army && s[0] < 70 && w.armies.find((a) => a.id === c.army)?.guarding) return;
    // in war, what does not serve arms waits
    const side = w.war && s[2] !== 'arms' && c.kind !== 'build' ? 25 : 0;
    // the other peaceful road waits: its dearer work is left alone
    const other = !w.war && s[2] !== road && s[2] !== 'arms' && c.kind !== 'build';
    if (other && (c.cost.influence ?? 0) > 1) return;
    all.push({ n: s[0] - side + (s[2] === road ? 14 : 0) + (w.when.n === 0 && !w.orders.length && c.town && (c.person || c.army) ? 60 : 0), text: `${named(w, c, s[1])} (${ROADS_SAY[c.road ?? s[2]]})`, road: c.road ?? s[2], town: c.town, key: c.key });
  };
  abroad(w).forEach(offer);
  for (const town of TOWN_IDS) choices(w, town).forEach(offer);
  if (!all.length) return null;
  const best = Math.max(...all.map((x) => x.n));
  const near = all.filter((x) => x.n >= best - (best >= 90 ? 0 : 4));
  const p = near[among(w.seed, w.when.n, w.orders.length, near.length)]!;
  // a standing choice that the road needs is said in words, on the first order of the turn
  const needs = !w.war && !policyOn(w, 'boycott') && !given && (road === 'purse' || (road === 'union' && w.will >= dial(w).unionWill && colonyWith(w) >= 11));
  return { text: needs ? `${BOYCOTT} ${p.text}` : p.text, town: p.town, key: p.key, road: p.road };
}
