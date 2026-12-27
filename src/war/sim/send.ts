/** What a person can be sent to do in a town. */
import type { Army, Beat, PersonId, Stores, TownId, War } from '../types';
import { NATIONS, TOWNS, type NationId } from './data';
import {
  addColonies, addLean, addTemper, addWill, amt, armiesAt, canReach, clamp, colonyWith, tooFar, free, gain, got, hid, isOurs, lastName, nameOf, note, rand, sting, willFalls, word,
} from './lib';
import { grow } from './build';
import { isWinter } from './time';
import { says } from './says';
import { LOAN, REPAY, TERM } from './upkeep';
import type { Spec } from './spec';

interface Way {
  heat?: number;
  id: string; title: string; does: string; road: Spec['road']; cost?: Partial<Stores>; why?: string | null;
  run(w: War, beats: Beat[]): void;
}

const each = (w: War, town: TownId, f: (a: Army) => void): void => armiesAt(w, town).forEach(f);
const push = amt;

function ways(w: War, town: TownId, who: PersonId): Way[] {
  const N = nameOf(town), t = w.towns[town];
  const soldiers = armiesAt(w, town).length > 0;
  switch (who) {
    case 'adams': return [{
      id: 'rouse', title: `Rouse ${N}`, road: 'union', does: `The town warms ${push(w, 14)}. The Crown's temper rises 3.`, cost: { influence: 1 }, heat: 3,
      run(w, b) { addLean(w, town, push(w, 14), b, `${N} is roused.`); addTemper(w, 3); },
    }];
    case 'jadams': return [{
      id: 'law', title: 'Keep it lawful', road: 'union', does: `The town warms ${push(w, 7)}. The Crown's temper falls 6.`, cost: { influence: 1 },
      run(w, b) { addLean(w, town, push(w, 7), b, `${N} hears a lawful case.`); addTemper(w, -6); word(b, `John Adams keeps ${N} within the law.`, town); },
    }];
    case 'hancock': {
      if (!TOWNS[town].port && !['cambridge', 'worcester', 'springfield'].includes(town)) return [];
      const list: Way[] = [{
        id: 'money', title: 'Borrow from merchants', road: 'purse', does: `Borrow ${LOAN} coin. You repay ${REPAY} coin a turn for ${TERM} turns.`,
        why: hid(w).debt > 0 ? 'You still owe the merchants.' : w.stores.coin >= 6 ? 'Only when your coin is under 6.' : null,
        run(w, b) { if (hid(w).debt > 0) return word(b, 'The merchants will lend no more yet.', town); hid(w).debt = TERM; got(w, b, LOAN, 0, 0, `${N} merchants lend.`); },
      }];
      if (!t.route) list.push({
        id: 'route', title: 'Open a trade route', road: 'purse', does: '2 coin and 1 powder more each turn.', cost: { coin: 5 },
        why: isOurs(w, town) ? null : `${N} must warm to you first.`,
        run(w, b) {
          if (!isOurs(w, town)) return word(b, `${N} will not treat with him now.`, town);
          w.towns[town].route = true;
          b.push({ kind: 'built', town, text: `A trade route opens with ${N}.` });
          note(w, `Hancock opened a trade route with ${N}.`);
          grow(w, town, b);
        },
      });
      if (TOWNS[town].port) {
        const fall = sting(w, 2);
        list.push({
          id: 'refuse', title: 'Pledge the merchants', road: 'purse', does: `Merchants of ${N} stop ordering British goods. ${willFalls(fall)}`, cost: { coin: 2, influence: 1 },
          why: !isOurs(w, town) ? `${N} must warm to you first.` : w.when.month < (hid(w).cool[`refuse|${town}`] ?? 0) ? 'They have only just pledged.' : null,
          run(w, b) {
            hid(w).cool[`refuse|${town}`] = w.when.month + 24;
            addWill(w, -fall);
            word(b, `The merchants of ${N} pledge to order nothing from London.`, town);
          },
        });
      }
      if (TOWNS[town].port) list.push({
        id: 'cannon', title: 'Buy cannon abroad', road: 'arms', does: 'Six guns are landed for the company here. Temper rises 4.', cost: { coin: 30 }, heat: 4,
        why: !soldiers ? `Put a company at ${N} to receive them.` : w.when.month < (hid(w).cool.cannon ?? 0) ? 'The last order has not long landed.' : null,
        run(w, b) {
          const a = armiesAt(w, town)[0];
          if (!a) return word(b, 'No one is there to receive the guns.', town);
          hid(w).cool.cannon = w.when.month + 9;
          a.guns += 6;
          addTemper(w, 4);
          word(b, `Six guns from abroad are landed for ${a.leader}.`, town);
        },
      });
      if (TOWNS[town].port) list.push({
        id: 'powder', title: 'Bring in powder', road: 'arms', does: 'Gain 5 powder by sea.', cost: { coin: 5 },
        run(w, b) { got(w, b, 0, 5, 0, `A ship lands powder at ${N}.`); },
      });
      return list;
    }
    case 'revere': return [{
      id: 'ride', title: `Ride to ${N}`, road: 'union', does: `The town warms ${push(w, 8)}. Stores there are safe this turn.`, cost: { coin: 1 },
      run(w, b) { hid(w).warned.push(town); addLean(w, town, push(w, 8), b, `${N} hears the news from a rider.`); word(b, `${N} is warned and hides its stores.`, town); },
    }];
    case 'warren': {
      const list: Way[] = [{
        id: 'speak', title: `Speak at ${N}`, road: 'union', does: `The town warms ${push(w, 9)}. Gain 1 influence.`, cost: { coin: 1 },
        run(w, b) { addLean(w, town, push(w, 9), b, `${N} hears Warren out.`); gain(w, 0, 0, 1); },
      }];
      if (soldiers) list.push(tend(w, town));
      return list;
    }
    case 'church': return soldiers ? [tend(w, town)] : [{
      id: 'speak', title: 'Doctor the town', road: 'union', does: `The town warms ${push(w, 6)}.`, cost: { coin: 1 },
      run(w, b) { addLean(w, town, push(w, 6), b, `${N} is grateful to the doctor.`); },
    }];
    case 'knox': {
      if (town === 'ticonderoga') {
        if (t.held !== 'us' || hid(w).flags.includes('gunsgone')) return [];
        return [{
          id: 'haul', title: 'Haul the guns east', road: 'arms', does: isWinter(w) ? 'Ten guns reach your lines next turn.' : 'Ten guns reach your lines in three turns.',
          cost: { coin: 8 },
          why: colonyWith(w) < 5 ? 'Teams and sleds need help from outside: 5 colonies must stand with you.' : null,
          run(w, b) {
            const h = hid(w);
            h.flags.push('gunsgone');
            h.cool.guns = w.when.month + (isWinter(w) ? 1 : 3) * (w.when.pace === 'month' ? 1 : 3);
            word(b, 'Knox sets out with sleds and teams for the guns.', town);
            note(w, 'Knox started the guns east from Ticonderoga.');
          },
        }];
      }
      if (!soldiers) return [];
      return [
        { id: 'guns', title: 'Find more guns', road: 'arms', does: 'The men here get 3 guns.', cost: { coin: 4, powder: 1 },
          why: colonyWith(w) < 5 ? 'There are no more guns to be had here: 5 colonies must stand with you.' : null,
          run(w, b) { const a = armiesAt(w, town)[0]; if (a) { a.guns += 3; word(b, `Knox finds 3 guns for ${a.leader}.`, town); } } },
        { id: 'train', title: 'Train the gun crews', road: 'arms', does: 'Drill rises 12 here.', cost: { coin: 2 },
          run(w, b) { each(w, town, (a) => { a.drill = clamp(a.drill + 12, 0, 100); }); word(b, `Gun crews practise at ${N}.`, town); } },
      ];
    }
    case 'washington': return soldiers ? [
      { id: 'drill', title: 'Drill the army', road: 'arms', does: 'Drill rises 25 here.', cost: { coin: 3 },
        run(w, b) { each(w, town, (a) => { a.drill = clamp(a.drill + 25, 0, 100); }); word(b, `Washington works the men hard at ${N}.`, town); } },
      { id: 'feed', title: 'See the army fed', road: 'arms', does: 'Spirit rises 20 here.', cost: { coin: 3 },
        run(w, b) { each(w, town, (a) => { a.spirit = clamp(a.spirit + 20, 0, 100); }); word(b, `The camp at ${N} is fed and dry.`, town); } },
    ] : [];
    default: return [];
  }
}

const tend = (w: War, town: TownId): Way => ({
  id: 'tend', title: 'Tend the sick', road: 'arms', does: 'One man in twelve returns. Spirit rises 10.', cost: { coin: 2 },
  run(w, b) {
    each(w, town, (a) => { a.men += Math.round(a.men / 12); a.spirit = clamp(a.spirit + 10, 0, 100); });
    word(b, `The sick at ${nameOf(town)} are back on their feet.`, town);
  },
});

const TRAVEL: PersonId[] = ['adams', 'jadams', 'hancock', 'revere', 'warren', 'church', 'knox', 'washington'];

function personSpecs(w: War, town: TownId): Spec[] {
  const out: Spec[] = [];
  const t = w.towns[town];
  for (const who of TRAVEL) {
    if (!free(w, who)) continue;
    if (town === 'ticonderoga' && who !== 'knox') continue;
    for (const way of ways(w, town, who)) {
      const why = (canReach(w, who, town) ? null : tooFar(w, who)) ?? way.why ?? (t.held === 'crown' && town !== 'boston' ? 'The regulars hold the town.' : null);
      out.push({
        key: `send|${town}|${who}:${way.id}`, kind: 'send', group: 'People', title: way.title, does: way.does, cost: way.cost ?? {}, town, person: who,
        road: way.road, says: says(w, who, way.id), why, heat: way.heat,
        run(w, beats) {
          const p = w.people[who], h = w.towns[town];
          if (h.held === 'crown' && town !== 'boston') return word(beats, `${p.name} can do nothing at ${nameOf(town)} now.`, town);
          p.at = town;
          p.where = `At ${nameOf(town)}`;
          p.trust = clamp(p.trust + 2, 0, 100);
          beats.push({ kind: 'ride', person: who, to: town, text: `${p.name} goes to ${nameOf(town)}.` });
          way.run(w, beats);
        },
      });
    }
  }
  return out;
}

const ENVOYS: PersonId[] = ['warren', 'hancock', 'knox'];

/** an envoy to a native nation: they answer by their own lights */
function meet(w: War, id: NationId, beats: Beat[]): void {
  const n = w.nations.find((x) => x.id === id)!;
  const h = hid(w);
  const count = (h.envoys[id] = (h.envoys[id] ?? 0) + 1);
  const yes = id === 'stockbridge' ? true : id === 'oneida' ? count >= 2 || rand(w) < 0.25 : rand(w) < 0.2 + count * 0.05;
  if (!yes) {
    n.stance = id === 'oneida' ? 'Hearing you, but not taking sides yet' : 'Asking to be left to their own counsel';
    return word(beats, `The ${n.name} thank you and will not join your quarrel now.`);
  }
  if (!n.trade) {
    n.trade = true;
    n.stance = 'Trading with you on their own terms';
    note(w, `The ${n.name} agreed to trade.`);
    return word(beats, `The ${n.name} agree to trade with you on their own terms.`);
  }
  if (w.war && !h.scouts) {
    h.scouts = true;
    n.stance = 'Sending scouts of their own choosing';
    for (const a of w.armies) if (a.side === 'us') a.spirit = clamp(a.spirit + 10, 0, 100);
    note(w, `Scouts from the ${n.name} came to your army.`);
    return word(beats, `Scouts from the ${n.name} join your army for reasons of their own.`);
  }
  addColonies(w, 1);
  word(beats, `The ${n.name} and your envoy part as friends.`);
}

function envoySpecs(w: War, town: TownId): Spec[] {
  const h = hid(w);
  const asked = h.queue.find((q) => q.key.startsWith(`send|${town}|envoy:`))?.person;
  const who = asked ?? ENVOYS.find((p) => free(w, p) && !w.people[p].spent) ?? ENVOYS.find((p) => free(w, p));
  if (!who) return [];
  return NATIONS.filter((n) => n.towns.includes(town)).map((n): Spec => ({
    key: `send|${town}|envoy:${n.id}`, kind: 'send', group: 'People', title: `Send word to the ${n.name}`,
    does: `${lastName(w, who)} goes to ask for trade or help. They decide.`, cost: { coin: 2, influence: 1 }, town, person: who, road: 'purse',
    says: says(w, who, 'envoy'),
    why: w.when.month < (h.cool[`envoy:${n.id}`] ?? 0) ? 'They have only just heard from you.' : null,
    run(w, beats) {
      hid(w).cool[`envoy:${n.id}`] = w.when.month + 6;
      meet(w, n.id, beats);
    },
  }));
}

/** a leader in the Castle can be bought out */
function freeSpecs(w: War, town: TownId): Spec[] {
  if (town !== 'boston') return [];
  return Object.values(w.people).filter((p) => p.held && p.side === 'us').map((p): Spec => ({
    key: `send|boston|free:${p.id}`, kind: 'send', group: 'People', title: `Buy out ${lastName(w, p.id)}`, does: `${p.name} goes free.`,
    cost: { influence: 3, coin: 25 }, town, road: 'union', why: null,
    run(w, beats) {
      const x = w.people[p.id];
      if (!x.held) return;
      x.held = false;
      x.where = 'In Boston';
      x.at = 'boston';
      word(beats, `${x.name} is let out of the Castle.`, 'boston');
      note(w, `${x.name} was bought out of the Castle.`);
    },
  }));
}

export const sendSpecs = (w: War, town: TownId): Spec[] => [...personSpecs(w, town), ...envoySpecs(w, town), ...freeSpecs(w, town)];
