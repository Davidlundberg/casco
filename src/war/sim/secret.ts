/** Spies and sabotage. Each says its chance of being found out before it is given. */
import type { Beat, PersonId, Stores, TownId, War } from '../types';
import { TOWNS } from './data';
import {
  addColonies, addLean, addTemper, addWill, arrest, canReach, clamp, distance, tooFar, dial, free, gain, garrison, hid, isOurs, nameOf, note, rand, sting, word, willFalls } from './lib';
import { says } from './says';
import type { Spec } from './spec';

/** the chances the rules can use, each with the sentence that states it */
export const RISKS: [number, string][] = [
  [0.1, 'One chance in ten they are caught'], [0.2, 'One chance in five they are caught'], [0.25, 'One chance in four they are caught'],
  [1 / 3, 'One chance in three they are caught'], [0.4, 'Two chances in five they are caught'], [0.5, 'An even chance they are caught'],
];

export function riskOf(w: War, town: TownId, base: number): [number, string] {
  const t = w.towns[town];
  const escorted = w.orders.some((o) => o.key.startsWith(`escort|${town}|`));
  const patrol = hid(w).patrol && town !== 'boston' && distance('boston', town) <= 2;
  const i = base - (escorted ? 1 : 0) + (patrol ? 1 : 0) + dial(w).riskStep - (t.spy ? 1 : 0) - (t.built.some((b) => b.id === 'watch' && b.level >= 2) ? 1 : 0) - (t.built.some((b) => b.id === 'watch' && b.level >= 3) ? 1 : 0) + (w.temper >= 60 ? 1 : 0);
  return RISKS[clamp(i, 0, RISKS.length - 1)]!;
}

/** what the informer adds, unseen, to the first secret order of a turn: never more than ten in a hundred */
export const INFORMER = 0.1;
/** the chance a secret order really is found out */
export function trueRisk(w: War, stated: number, leaked: boolean): number {
  return w.people.church.side === 'us' && !leaked ? Math.min(stated + INFORMER, Math.max(stated, 0.6)) : stated;
}

interface Job {
  kind: 'spy' | 'sabotage'; town: TownId; id: string; title: string; does: string; road: Spec['road']; cost: Partial<Stores>;
  base: number; who: PersonId[]; why?: string | null; cool?: number;
  heat?: number;
  ok(w: War, beats: Beat[]): string;
}

const PORTS: TownId[] = ['boston', 'charlestown', 'salem', 'gloucester', 'newburyport', 'plymouth', 'providence', 'portsmouth'];
const fall = (w: War, n: number): string => willFalls(sting(w, n));

function jobs(w: War, town: TownId): Job[] {
  const out: Job[] = [];
  const t = w.towns[town], N = nameOf(town), g = garrison(w);
  const ring = w.towns.boston.spy;
  if (!t.spy) out.push({
    kind: 'spy', town, id: 'ring', title: 'Set a ring of eyes', road: 'arms', base: 2, who: ['revere', 'warren'], cost: { coin: 3, influence: 1 },
    does: town === 'boston' ? 'Warns of arrests and shows what the general means to do.' : `Secret work at ${N} is safer, and its stores are watched.`,
    ok: (w) => { w.towns[town].spy = true; return `A ring of eyes is set at ${N}.`; },
  });
  if (town === 'boston') {
    out.push({
      kind: 'spy', town, id: 'mail', title: 'Read their mail', road: 'purse', base: 2, who: ['revere', 'warren'], cost: { coin: 2 }, cool: 12,
      does: `Gain 2 influence. ${fall(w, 1)}`, why: ring ? null : 'You need a ring of eyes in Boston first.',
      ok: (w) => { gain(w, 0, 0, 2); addWill(w, -sting(w, 1)); return 'Letters are opened, copied and sealed again.'; },
    });
    if (w.people.church.side === 'us' && w.when.month >= 24) out.push({
      kind: 'spy', town, id: 'unmask', title: 'Look for an informer', road: 'arms', base: 1, who: ['revere', 'warren', 'adams'], cost: { coin: 3, influence: 2 },
      does: 'Find who on the committee talks to the Crown.', why: ring ? null : 'You need a ring of eyes in Boston first.',
      ok: (w) => {
        const c = w.people.church;
        c.side = 'crown'; c.held = true; c.here = false; c.where = 'Unmasked and held';
        note(w, 'Benjamin Church was found to be writing to the Crown.');
        return 'Your eyes find it: Benjamin Church has been writing to the Crown. He is held.';
      },
    });
    if (g) out.push({
      kind: 'sabotage', town, id: 'guns', title: 'Spike their guns', heat: 3, road: 'arms', base: 4, who: ['revere', 'adams', 'warren'], cost: { coin: 2 }, cool: 9,
      does: `The regulars lose 3 guns. ${fall(w, 1)}`,
      ok: (w) => { const x = garrison(w); if (x) x.guns = Math.max(0, x.guns - 3); addWill(w, -sting(w, 1)); addTemper(w, 3); return 'Your men spike the guns at the battery.'; },
    }, {
      kind: 'sabotage', town, id: 'forage', title: 'Burn their hay', heat: 3, road: 'arms', base: 3, who: ['revere', 'adams', 'warren'], cost: { coin: 2 }, cool: 3,
      does: `The regulars lose men and spirit. ${fall(w, 1)}`,
      ok: (w) => {
        const x = garrison(w);
        if (x) { x.men = Math.round(x.men * 0.94); x.spirit = clamp(x.spirit - 8, 20, 100); }
        addWill(w, -sting(w, 1)); addTemper(w, 3);
        return 'Their hay and forage go up in the night.';
      },
    });
  }
  if (PORTS.includes(town)) out.push({
    kind: 'sabotage', town, id: 'cargo', title: 'Turn back a taxed cargo', heat: 3, road: 'purse', base: 2, who: ['revere', 'adams', 'hancock'], cost: { coin: 1 }, cool: 12,
    does: `${fall(w, 2)} Temper rises 3.`,
    ok: (w) => { addWill(w, -sting(w, 2)); addColonies(w, 0.5); addTemper(w, 3); return `A taxed cargo is turned away from ${N}.`; },
  });
  if (['providence', 'gloucester', 'newburyport'].includes(town)) out.push({
    kind: 'sabotage', town, id: 'cutter', title: 'Burn a revenue ship', heat: 8, road: 'purse', base: 4, who: ['revere', 'hancock', 'adams'], cost: { coin: 2, powder: 1 }, cool: 24,
    does: `${fall(w, 4)} Gain 3 coin. Temper rises 8.`,
    ok: (w) => { addWill(w, -sting(w, 4)); addTemper(w, 8); gain(w, 3); return `A revenue ship burns off ${N}.`; },
  });
  if (town === 'ticonderoga' || town === 'portsmouth') out.push({
    kind: 'sabotage', town, id: 'powder', title: 'Carry off their powder', heat: 4, road: 'arms', base: 3, who: ['revere', 'knox', 'hancock'], cost: { coin: 2 }, cool: 18,
    does: 'Gain 6 powder. Temper rises 4.',
    ok: (w) => { gain(w, 0, 6); addTemper(w, 4); return `Powder is carried off from the fort at ${N} by night.`; },
  });
  return out;
}

function caught(w: War, job: Job, who: PersonId, beats: Beat[]): void {
  const p = w.people[who];
  addTemper(w, 9);
  addLean(w, job.town, -5);
  const held = w.temper >= 60 || w.war;
  if (held) arrest(w, who); else p.trust = clamp(p.trust - 8, 0, 100);
  beats.push({ kind: 'secret', town: job.town, ok: false, text: held ? `${p.name} is caught and taken to the Castle.` : `The work is found out. ${p.name} gets clean away.` });
  note(w, `Secret work went wrong at ${nameOf(job.town)}.`);
  hid(w).notices.push(held ? `r-taken:${who}` : `r-caught:${job.town}`);
}

export function secretSpecs(w: War, town: TownId): Spec[] {
  const h = hid(w);
  return jobs(w, town).flatMap((job): Spec[] => {
    const near = job.who.filter((p) => free(w, p));
    const asked = h.queue.find((q) => q.key === `${job.kind}|${town}|${job.id}`)?.person;
    const who = asked ?? near.find((p) => !w.people[p].spent && canReach(w, p, town)) ?? near.find((p) => canReach(w, p, town)) ?? near[0];
    if (!who) return [];
    const key = `${job.kind}|${town}|${job.id}`;
    const cool = `${job.kind}|${job.id}`;
    const cold = w.when.month < (h.cool[cool] ?? 0) ? 'Too soon to try that again.' : null;
    const [, odds] = riskOf(w, town, job.base);
    // when being caught means arrest, the card says whose neck it is
    const risk = w.war || w.temper >= 60 ? `${odds}, and ${w.people[who].name} is taken to the Castle` : odds;
    const barred = job.kind === 'spy' && job.id === 'ring' && !isOurs(w, town) && town !== 'boston' && town !== 'ticonderoga' ? `${TOWNS[town].name} is not friendly enough to hide your people.` : null;
    return [{
      key, kind: job.kind, group: 'Secret', title: job.title, does: job.does, cost: job.cost, town, person: who, road: job.road, risk,
      says: says(w, who, 'secret') || undefined, why: (canReach(w, who, town) ? null : tooFar(w, who)) ?? job.why ?? barred ?? cold, heat: (job.heat ?? 0) + 9,
      run(w, beats) {
        const hh = hid(w);
        w.people[who].at = town;
        w.people[who].where = `At ${nameOf(town)}`;
        if (job.cool) hh.cool[cool] = w.when.month + job.cool;
        const [stated] = riskOf(w, town, job.base);
        const told = w.people.church.side === 'us' && !hh.leaked;
        // the informer passes one secret a turn to the Crown
        const p = trueRisk(w, stated, hh.leaked);
        if (told) hh.leaked = true;
        if (rand(w) < p) {
          caught(w, job, who, beats);
          if (told) word(beats, 'The other side seemed to know you were coming.', town);
          return;
        }
        beats.push({ kind: 'secret', town, ok: true, text: job.ok(w, beats) });
      },
    }];
  });
}
