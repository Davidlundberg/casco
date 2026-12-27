/** Orders that are in no town: letters to the other colonies, the Congress, and London. */
import type { Beat, PersonId, Stores, War } from '../types';
import { addColonies, addColony, addTemper, addWill, amt, clamp, congressMet, free, hid, note, sting, willFalls, word } from './lib';
import { says } from './says';
import type { Spec } from './spec';

interface Writer { who: PersonId; add: number; temper: number; cost: Partial<Stores>; title(c: string): string }
const WRITERS: Writer[] = [
  { who: 'jadams', add: 7, temper: -2, cost: { influence: 4 }, title: (c) => `John Adams writes to ${c}` },
  { who: 'adams', add: 9, temper: 2, cost: { influence: 5 }, title: (c) => `Samuel Adams rouses ${c}` },
  { who: 'warren', add: 6, temper: 0, cost: { influence: 3, coin: 3 }, title: (c) => `Warren's committee writes to ${c}` },
];
/** only so many colonies are worth a letter at once: the ones nearest to coming over */
const WORTH = 5;

const tempers = (t: number): string => (t < 0 ? ` The Crown's temper falls ${-t}.` : t > 0 ? ` The Crown's temper rises ${t}.` : '');

function order(w: War, who: PersonId, key: string, title: string, does: string, cost: Partial<Stores>, road: Spec['road'], what: string,
  why: string | null, run: (w: War, b: Beat[]) => void, heat = 0): Spec {
  return {
    key, kind: 'send', group: 'People', title, does, cost, town: null, person: who, road, says: says(w, who, what), why, heat,
    run(w, beats) {
      const p = w.people[who];
      p.trust = clamp(p.trust + 2, 0, 100);
      run(w, beats);
    },
  };
}

export function abroadSpecs(w: War, all = false): Spec[] {
  const out: Spec[] = [];
  if (free(w, 'franklin')) {
    const argue = sting(w, 1);
    out.push(order(w, 'franklin', 'send|london|franklin:argue', 'Franklin argues our case in London', willFalls(argue),
      { influence: 3 }, 'purse', 'argue', null,
      (w, b) => { addWill(w, -argue); word(b, 'Franklin makes our case to men who have London’s ear.'); }));
    const wait = w.when.month < (hid(w).cool.letters ?? 0);
    const warm = amt(w, 4), fall = sting(w, 2);
    out.push(order(w, 'franklin', 'send|london|franklin:letters', 'Franklin gets hold of letters', `The other colonies warm ${warm}. ${willFalls(fall)} Temper rises 4.`,
      { influence: 6 }, 'union', 'letters', wait ? 'There are no new letters to be had yet.' : null,
      (w, b) => {
        hid(w).cool.letters = w.when.month + 48;
        addColonies(w, warm);
        addWill(w, -fall);
        addTemper(w, 4);
        word(b, 'Letters from the other side are printed and passed from hand to hand.');
        note(w, 'Franklin sent home private letters, and they were printed.');
      }, 4));
  }
  if (congressMet(w)) {
    for (const [who, add, temper] of [['jadams', 3, -3], ['adams', 4, 2]] as const) {
      if (!free(w, who)) continue;
      const warm = amt(w, add);
      const wait = w.when.month < (hid(w).cool[`congress:${who}`] ?? 0);
      out.push(order(w, who, `send|congress|${who}`, `${w.people[who].name} speaks in Congress`,
        `Every colony warms ${warm}.${tempers(temper)}`, { influence: 7 }, 'union', 'congress', wait ? 'The Congress has only just heard him.' : null,
        (w, b) => {
          hid(w).cool[`congress:${who}`] = w.when.month + 6;
          w.people[who].where = 'At the Congress in Philadelphia';
          addColonies(w, warm);
          addTemper(w, temper);
          word(b, `${w.people[who].name} speaks in Congress.`);
        }, temper));
    }
  }
  const away = w.colonies.filter((c) => c.id !== 'ma' && (all || !c.with)).sort((a, b) => b.lean - a.lean);
  for (const c of all ? away : away.slice(0, WORTH)) {
    for (const wr of WRITERS) {
      if (!free(w, wr.who)) continue;
      const add = amt(w, wr.add);
      out.push(order(w, wr.who, `send|colony:${c.id}|${wr.who}`, wr.title(c.name),
        `${c.name} warms ${add}. It stands at ${c.lean} of the 60 it needs.${tempers(wr.temper)}`, wr.cost, 'union', 'colony', c.with ? `${c.name} already stands with you.` : null,
        (w, b) => {
          addColony(w, c.id, add);
          addTemper(w, wr.temper);
          word(b, `${w.people[wr.who].name} writes to ${c.name}.`);
        }, wr.temper));
    }
  }
  return out;
}
