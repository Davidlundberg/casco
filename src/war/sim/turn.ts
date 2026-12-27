/** A turn, played in steps. A battle or a mirror stops it; go() carries on from the next step. */
import type { Beat, TownId, War } from '../types';
import { findSpec } from './choices';
import { chooseAim, column, crownMoves, WAR_AT } from './crown';
import { colonyWith, free, gain, hid, nameOf, note, ourTowns, short, word } from './lib';
import { newsFor } from './news';
import { ending, refresh } from './roads';
import { LAST_MONTH, turnAt } from './time';
import { upkeep } from './upkeep';
import { siege, startWar } from './war';

export function openTurn(w: War): void {
  const h = hid(w);
  w.orders = [];
  h.queue = [];
  h.warned = [];
  h.stage = 0;
  h.leaked = false;
  h.lines = w.chronicle.length;
  for (const p of Object.values(w.people)) p.spent = false;
  for (const a of w.armies) a.spent = false;
  h.was = [w.temper, w.will, colonyWith(w)];
  keepGuards(w);
  refresh(w);
  chooseAim(w);
  w.news = newsFor(w);
  w.phase = w.news.length ? 'news' : 'orders';
}

/** a company told to guard goes on guarding until it is told something else */
function keepGuards(w: War): void {
  const h = hid(w);
  h.kept = [];
  for (const a of w.armies) delete a.guarding;
  if (w.war) return;
  for (const key of h.standing) {
    const [, town, id] = key.split('|') as [string, TownId, string];
    const a = w.armies.find((x) => x.id === id && x.side === 'us' && x.at === town);
    if (!a) continue;
    a.guarding = true;
    h.kept.push(key);
    h.queue.push({ heat: 0, key, town, coin: 0, powder: 0, influence: 0, person: null, armies: [] });
    w.orders.push({ key, title: `${short(a)} keeps guarding ${nameOf(town)}` });
  }
}

function meters(w: War, beats: Beat[]): void {
  const [t, l, u] = hid(w).was;
  const meter = (what: 'temper' | 'will' | 'union', from: number, to: number, text: string): void => {
    if (from !== to) beats.push({ kind: 'meter', what, from, to, text });
  };
  meter('temper', t, w.temper, `The Crown's temper is ${w.temper > t ? 'up' : 'down'} to ${w.temper}.`);
  meter('will', l, w.will, `London's will is ${w.will > l ? 'up' : 'down'} to ${w.will}.`);
  meter('union', u, colonyWith(w), `${colonyWith(w)} of 13 colonies stand with you.`);
}

function close(w: War, beats: Beat[]): boolean {
  meters(w, beats);
  if (w.chronicle.length === hid(w).lines) {
    note(w, `${w.orders.length} orders given. ${ourTowns(w).length} towns with you, London's will at ${w.will}.`);
  }
  refresh(w);
  const end = ending(w);
  if (!end) return false;
  w.ending = end;
  w.phase = 'end';
  w.news = [];
  w.orders = [];
  hid(w).queue = [];
  note(w, end.title + '.');
  return true;
}

/** run on until the turn ends or something needs the player */
export function run(w: War, beats: Beat[]): void {
  const h = hid(w);
  for (;;) {
    if (w.battle) { w.phase = 'battle'; return; }
    if (h.pending.length) { w.mirrors.push(h.pending.shift()!); w.phase = 'mirror'; return; }
    refresh(w);
    if (h.stage === 0) {
      const o = h.queue.shift();
      if (!o) { h.stage = 1; continue; }
      const s = findSpec(w, o.key);
      if (o.person && !free(w, o.person)) {
        gain(w, o.coin, o.powder, o.influence);
        word(beats, `${w.people[o.person].name} can no longer carry out the order.`);
      } else if (s) s.run(w, beats);
      else word(beats, 'One order could no longer be carried out.');
    } else if (h.stage === 1) { h.stage = 2; column(w, beats); }
    else if (h.stage === 2) { h.stage = 3; crownMoves(w, beats); }
    else if (h.stage === 3) { h.stage = 4; if (!w.war && w.temper >= WAR_AT) { word(beats, 'The quarrel breaks into open war.', 'boston'); startWar(w, 'boston', beats); } }
    else if (h.stage === 4) { h.stage = 5; siege(w, beats); }
    else if (h.stage === 5) { h.stage = 6; upkeep(w, beats); }
    else {
      if (close(w, beats)) return;
      if (w.when.month > LAST_MONTH) return;
      w.when = turnAt(w.when.n + 1, w.when.month + (w.war ? 1 : w.when.pace === 'month' ? 1 : 3), w.war);
      openTurn(w);
      return;
    }
  }
}
