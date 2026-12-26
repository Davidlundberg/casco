/** The news that opens a season, and what each answer does. A free answer is always offered. */
import type { Army, Beat, News, PersonId, TownId, War } from '../types';
import { TOWN_IDS } from './data';
import { sortie } from './crown';
import { heldBack } from './mirrors';
import { addLean, armiesAt, clamp, gain, garrison, hid, nameOf, note, ourArmies, ourMen } from './lib';

type C = News['choices'][number] | false;
const card = (id: string, title: string, text: string, by: PersonId | null, real: boolean, choices: C[]): News =>
  ({ id, title, text, by, real, choices: choices.filter((c): c is News['choices'][number] => !!c).map((c) => ({ ...c, key: `${id}:${c.key}` })) });
const c = (key: string, title: string, does: string): News['choices'][number] => ({ key, title, does });

const payFor = (w: War, per: number): number => Math.max(2, Math.ceil(ourMen(w) / per));
const lines = (w: War): Army[] => armiesAt(w, 'cambridge').concat(armiesAt(w, 'charlestown'));

/** the slowest towns: three that would be stirred, and the one that would turn its back */
function stir(w: War): { up: TownId[]; down: TownId } {
  const s = TOWN_IDS.filter((t) => t !== 'ticonderoga' && t !== 'boston').sort((a, b) => w.towns[a].lean - w.towns[b].lean);
  return { up: s.slice(1, 4), down: s[0]! };
}

export function newsFor(w: War): News[] {
  const n = w.season.n, h = hid(w), coin = w.stores.coin, out: News[] = [];
  const living: PersonId = w.people.warren.alive ? 'warren' : 'knox';
  if (n === 0) out.push(card('alarm', 'The powder is gone', 'I rode all night. Gage has taken the province’s powder. Thousands marched on Cambridge with their guns before they learned nobody was shot. Will you hold them ready?', 'revere', true, [
    coin >= 4 && c('minutes', 'Form minute companies', '400 men for Ward, 4 coin'),
    coin >= 5 && c('buy', 'Buy powder', '6 powder for 5 coin'),
    c('calm', 'Send them home quietly', 'Wavering towns warm to us (+6)'),
  ]));
  if (n === 0) out.push(card('rouse', 'A letter from Philadelphia', 'The slow towns will not wake themselves. Give me leave, and our friends will read my letters in every meeting. Some will not thank us for it.', 'adams', false, [
    c('yes', 'Let the letters go', 'Three slow towns +12, one hardens'),
    c('no', 'Not yet', 'He will remember it'),
  ]));
  if (n === 1 && h.adamsNo === 1) out.push(card('rouse', 'Adams asks again', `I am home, and I ask once more. ${nameOf(stir(w).up[0]!)} sits on its hands. Let me stir them, or watch them drift to the Crown.`, 'adams', false, [
    c('yes', 'Let him loose', 'Three slow towns +12, one hardens'),
    c('no', 'No again', 'He will not ask a third time'),
  ]));
  else if (n === 1) out.push(card('portsmouth', 'The fort at Portsmouth', 'Portsmouth men have stormed Fort William and Mary! The powder has gone upriver and the cannon are following. Shots were fired. Shall I ask a share, or carry your praise?', 'revere', true, [
    c('powder', 'Ask for a share', '5 powder comes south'),
    c('thank', 'Praise them loudly', 'Portsmouth warms to us (+15)'),
  ]));
  if (h.adamsNo >= 2 && !h.seen.includes('adamsown')) {
    const s = stir(w);
    out.push(card('adamsown', 'Adams did not wait', `You told me no twice, so I went. ${s.up.map(nameOf).join(', ')} have met and voted with us. ${nameOf(s.down)} will not speak to me.`, 'adams', false, [
      c('so', 'So be it', 'Three towns +12, one -8'),
    ]));
  }
  if (!w.war && n >= 1 && n <= 3) {
    const t = nameOf(h.aim.town);
    out.push(card('column', `Regulars for ${t}`, n === 3 ? `They are marching on ${t}, and the men will not stand aside again. Meet them we will. Only tell me where.` : `Gage means to march on ${t} for powder and cannon. Stand, and there will be blood. Hide it all, and he finds nothing.`, 'revere', false, n === 3 ? [
      c('stand', 'Stand at the bridge', 'War starts here'),
      c('road', 'Meet them going back', 'War starts, they are tired, -10 spirit'),
    ] : n === 2 ? [
      c('stand', 'Stand and meet them', 'War starts here'),
      c('hide', 'Move the stores', 'No shot yet; the town warms (+8)'),
    ] : [
      c('hide', 'Move the stores', 'No shot fired; the town warms (+8)'),
      c('stand', 'Stand and meet them', 'War starts early; waverers cool (-8)'),
    ]));
  }
  if (w.war && n >= 3 && n <= 4 && !h.seen.includes('stockbridge') && (n === 4 || n - h.warAt > 1)) out.push(card('stockbridge', 'The Stockbridge men', 'Stockbridge Mohicans serve with us for reasons of their own. They hope their land claims will be honoured. I say we owe them a plain answer.', living, true, [
    coin >= 3 && c('honor', 'Promise to press it', 'A company joins, 3 coin'),
    c('thank', 'Make no promise', 'Nothing changes'),
  ]));
  if (w.war && n === 3) out.push(card('washington', 'Washington takes command', 'From Philadelphia: Congress has taken the army as its own and named Colonel Washington of Virginia to command it. He is coming to Cambridge. Use him well.', 'hancock', true, [
    c('give', 'Give him your largest army', 'Drill +20, one man in ten leaves'),
    c('keep', 'Keep your own captains', 'Spirit +10, he is put out'),
  ]));
  if (w.war && n >= 2 && n <= 3 && garrison(w) && sortie(w) >= 900 && lines(w).some((a) => a.men >= 600) && !h.seen.includes('hill')) {
    out.push(card('hill', 'The hill above Charlestown', 'To my mind, guns on that hill would trouble them sorely. Dig tonight, and I believe they will come at us by morning.', living, true, [
      c('dig', 'Dig in overnight', 'A battle, with us dug in'),
      w.people.warren.alive && c('warren', 'Dig, Warren beside them', '+20 spirit, he may fall'),
      c('hold', 'Stay behind the lines', 'No battle'),
    ]));
  }
  if (w.war && n === 4 && ourMen(w) > 0) out.push(card('harvest', 'The fields are waiting', 'My men have crops at home and they know it. The drilled ones will stay. The rest will walk unless you make it worth their while.', w.people.washington.here ? 'washington' : 'knox', false, [
    coin >= payFor(w, 1800) && c('pay', 'Pay them to stay', `${payFor(w, 1800)} coin keeps everyone`),
    c('go', 'Let them go', 'Raw companies lose one man in four'),
  ]));
  if (w.war && n === 5 && ourMen(w) > 0) out.push(card('newyear', 'Enlistments run out', 'Enlistments end with the year. Many men are going home, and I must raise a new army within musket shot of the old enemy.', 'washington', true, [
    coin >= payFor(w, 1600) && c('pay', 'Offer a bounty', `${payFor(w, 1600)} coin keeps everyone`),
    c('appeal', 'Appeal to them', 'One man in six leaves'),
  ]));
  if (n === 5) out.push(card('letter', 'A letter from London', 'The King’s friends have not forgotten Massachusetts. A town that stays quiet will be forgiven. I would not see my own country ruined.', 'hutchinson', false, [
    c('print', 'Print it and answer it', 'Every town warms to us (+3)'),
    c('hear', 'Hear out the waverers', 'The slowest town warms to us (+15)'),
  ]));
  if (n === 6) out.push(card('last', 'The last thaw', 'Spring is coming. I can press the men to finish this, or spend the season laying in what we lack. Tell me which.', w.people.washington.here ? 'washington' : living, false, [
    c('press', 'Finish it', 'All men gain 15 spirit'),
    c('supply', 'Gather supplies', '6 coin and 4 powder'),
  ]));
  return out;
}

function stirred(w: War, beats: Beat[]): void {
  const s = stir(w);
  for (const t of s.up) addLean(w, t, 12, beats, `${nameOf(t)} meets and votes.`);
  addLean(w, s.down, -8, beats, `${nameOf(s.down)} turns its back.`);
}

/** Washington minds how his army is used */
export const slight = (w: War, by: number): void => { w.people.washington.trust = clamp(w.people.washington.trust - by, 0, 100); };

export function applyNews(w: War, key: string, beats: Beat[]): void {
  const [id, pick] = key.split(':') as [string, string];
  const h = hid(w);
  const slow = (): TownId[] => TOWN_IDS.filter((t) => t !== 'ticonderoga' && t !== 'boston').sort((a, b) => w.towns[a].lean - w.towns[b].lean);
  const all = (d: number): void => { for (const t of TOWN_IDS) if (t !== 'ticonderoga') addLean(w, t, d); };
  const cut = (frac: number, only: (a: Army) => boolean): void => {
    let gone = 0;
    for (const a of ourArmies(w)) if (only(a)) { const d = Math.round(a.men * frac); a.men -= d; gone += d; }
    if (gone) beats.push({ kind: 'stores', coin: 0, powder: 0, men: -gone, text: `${gone} men go home.` });
  };
  const men = (d: number): void => {
    const a = ourArmies(w).find((x) => x.id === 'ward') ?? ourArmies(w)[0];
    if (a) { a.men += d; beats.push({ kind: 'stores', coin: 0, powder: 0, men: d, text: `${d} men join ${a.leader}.` }); }
  };
  const stores = (coin: number, powder: number, text: string): void => { gain(w, coin, powder); beats.push({ kind: 'stores', coin, powder, men: 0, text }); };
  if (id === 'alarm') {
    if (pick === 'minutes') { stores(-4, 0, 'Minute companies form.'); men(400); }
    else if (pick === 'buy') stores(-5, 6, 'Powder is bought and hidden.');
    else for (const t of slow()) if (w.towns[t].lean < 34) addLean(w, t, 6);
  } else if (id === 'portsmouth') {
    if (pick === 'powder') stores(0, 5, 'Powder comes down from Portsmouth.'); else addLean(w, 'portsmouth', 15, beats, 'Portsmouth is proud of itself.');
  } else if (id === 'rouse') {
    if (pick === 'no') { h.adamsNo++; w.people.adams.trust = clamp(w.people.adams.trust - 25, 0, 100); }
    else stirred(w, beats);
  } else if (id === 'adamsown') {
    h.seen.push('adamsown');
    stirred(w, beats);
  } else if (id === 'column') {
    h.plan = pick as 'hide' | 'stand' | 'road';
  } else if (id === 'stockbridge') {
    h.seen.push('stockbridge');
    if (pick === 'honor') {
      stores(-3, 0, 'You promise to press their claim.');
      const a = ourArmies(w)[0];
      if (a) { a.men += 100; beats.push({ kind: 'word', town: a.at, text: `A company of Stockbridge men joins ${a.leader}.` }); }
      note(w, 'Stockbridge men serve with us, for their own land rights.');
    }
  } else if (id === 'washington') {
    const p = w.people.washington;
    p.here = true;
    p.at = 'cambridge';
    const a = ourArmies(w).slice().sort((x, y) => y.men - x.men)[0];
    if (pick === 'give' && a) {
      a.leader = p.name; a.leaderId = 'washington'; a.name = 'The Continental Army';
      a.drill = clamp(a.drill + 20, 0, 100);
      p.trust = 80;
      cut(0.1, (x) => x === a);
      note(w, 'Washington took command of the army.');
    } else {
      for (const x of ourArmies(w)) x.spirit = clamp(x.spirit + 10, 0, 100);
      p.trust = 25;
    }
  } else if (id === 'hill') {
    h.seen.push('hill');
    if (pick !== 'hold') h.plan = pick === 'warren' ? 'hillWarren' : 'hill';
    else { note(w, 'We left the hill above Charlestown alone.'); heldBack(w); }
  } else if (id === 'harvest') {
    if (pick === 'pay') stores(-payFor(w, 1800), 0, 'The men are paid and stay.'); else { cut(0.25, (a) => a.drill < 50); slight(w, 25); }
  } else if (id === 'newyear') {
    if (pick === 'pay') stores(-payFor(w, 1600), 0, 'The bounty holds them.'); else { cut(0.16, () => true); slight(w, 25); }
  } else if (id === 'letter') {
    if (pick === 'print') all(3); else addLean(w, slow()[0]!, 15, beats, 'They are heard, and soften.');
  } else if (id === 'last') {
    if (pick === 'press') for (const a of ourArmies(w)) a.spirit = clamp(a.spirit + 15, 0, 100);
    else stores(6, 4, 'Wagons come in.');
  }
}
