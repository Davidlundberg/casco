/** News the rules make from things the player caused. Never history: only the player's invented war. */
import type { Beat, News, PersonId, TownId, War } from '../types';
import { TOWN_IDS } from './data';
import { columnSize, menAt, needed } from './posts';
import { addLean, addTemper, addWill, clamp, gain, hid, nameOf, ourArmies, rand, word } from './lib';

export const RULE_IDS = ['r-column', 'r-taken', 'r-caught', 'r-seized', 'r-unpaid', 'r-over', 'r-grown', 'r-ask', 'r-camp'] as const;

type A = News['choices'][number];
const a = (id: string, key: string, title: string, does: string): A => ({ key: `${id}:${key}`, title, does });
const card = (id: string, title: string, text: string, by: PersonId | null, choices: A[]): News => ({ id, title, text, by, real: false, choices });

function column(w: War, town: TownId): News {
  const id = 'r-column', N = nameOf(town);
  const ours = menAt(w, town), theirs = columnSize(w), clearly = ours >= needed(theirs);
  const hide = a(id, 'hide', 'Hide the stores', `No shot is fired. ${N} warms 6.`);
  const stand = a(id, 'stand', 'Stand and meet them', 'War starts here.');
  const face = a(id, 'face', 'Face them down', `Your ${ours} men against their ${theirs}: they turn back with no shot. Temper rises 6.`);
  const pass = a(id, 'pass', 'Let them pass', 'No shot is fired. You lose stores.');
  // with a company in the way, standing is the first thing its captain asks for
  const list = clearly ? [face, hide, stand, pass] : ours && hid(w).pushed ? [stand, hide, pass] : [hide, stand, pass];
  return card(id, `A column for ${N}`, `${theirs} regulars mean to march on ${N} for your stores.${ours ? ` You have ${ours} men there.` : ''} What shall the town do?`, 'revere', list);
}

function make(w: War, notice: string): News | null {
  const [id, what] = notice.split(':') as [string, string];
  const town = what as TownId;
  switch (id) {
    case 'r-taken': {
      const p = w.people[what as PersonId];
      if (!p?.held) return null;
      const wait = a(id, `wait-${what}`, 'Leave him for now', `${p.name} trusts you less.`);
      const buy = a(id, `buy-${what}`, 'Buy him out', 'Costs 4 influence.');
      return card(id, `${p.name} is held`, `${p.name} sits in the Castle. Friends can get him out if you spend your name on it.`, null,
        w.stores.influence >= 4 ? [buy, wait] : [wait, buy]);
    }
    case 'r-caught':
      return card(id, 'Night work found out', `Questions are being asked at ${nameOf(town)} about who did it.`, 'revere', [
        a(id, `quiet-${what}`, 'Say nothing', "The Crown's temper falls 2."),
        a(id, `defend-${what}`, 'Defend them openly', `${nameOf(town)} warms 8. Temper rises 4.`),
      ]);
    case 'r-seized':
      return card(id, 'A cargo is seized', 'The customs men have taken one of your cargoes.', 'hancock', [
        a(id, 'lose', 'Let it go', 'Costs 3 coin.'),
        a(id, 'rouse', 'Rouse the waterfront', "The ports warm 5. Temper rises 6. London's will falls 1."),
      ]);
    case 'r-unpaid':
      return card(id, 'The men want their pay', 'Some have gone home already. The rest are asking where the money is.', 'warren', [
        a(id, 'borrow', 'Borrow on your name', 'Gain 6 coin. Costs 2 influence.'),
        a(id, 'plead', 'Ask them to stay', 'Spirit falls 5. It costs nothing.'),
      ]);
    case 'r-over':
      return card(id, `${nameOf(town)} is with you`, `The people of ${nameOf(town)} have come over, and ask what they can give.`, null, [
        a(id, `coin-${what}`, 'Take their coin', 'Gain 4 coin.'),
        a(id, `powder-${what}`, 'Take their powder', 'Gain 3 powder.'),
        a(id, `word-${what}`, 'Ask for their voices', 'Gain 2 influence.'),
      ]);
    case 'r-grown':
      return card(id, `${nameOf(town)} grows`, `There are new roofs at ${nameOf(town)} and more people under them.`, null, [
        a(id, `cheer-${what}`, 'Make a day of it', 'Gain 2 influence.'),
        a(id, `tax-${what}`, 'Ask them to pay in', `Gain 4 coin. ${nameOf(town)} cools 4.`),
      ]);
    default: return null;
  }
}

/** the column first, then at most two things the player set going */
export function ruleNews(w: War): News[] {
  const h = hid(w), out: News[] = [];
  if (h.column) out.push(column(w, h.column));
  const seen = new Set<string>();
  for (const n of h.notices) {
    const id = n.split(':')[0]!;
    if (seen.has(id) || seen.size >= 2) continue;
    const c = make(w, n);
    if (c) { out.push(c); seen.add(id); }
  }
  h.notices = [];
  return out;
}

const CAMP: [string, string, string, string, string, string, string][] = [
  ['shoes', 'Shoes are worn through', 'The men are tired and their shoes are worn through.', 'Send shoes and blankets', 'Costs 2 coin. Spirit rises 8.', 'Ask them to bear it', 'Spirit falls 4. It costs nothing.'],
  ['fever', 'Fever in the camp', 'A fever is going round the huts.', 'Pay for a surgeon', 'Costs 2 coin. Spirit rises 8.', 'Let it run its course', 'Spirit falls 4. It costs nothing.'],
  ['blankets', 'Cold nights', 'The nights are cold and the blankets are few.', 'Buy more blankets', 'Costs 2 coin. Spirit rises 8.', 'Tell them to share', 'Spirit falls 4. It costs nothing.'],
  ['letters', 'Letters from home', 'Families write that money is short at home.', 'Send something to the families', 'Costs 2 coin. Spirit rises 8.', 'Read the men a promise', 'Spirit falls 4. It costs nothing.'],
  ['harvest', 'The harvest calls', 'Men ask to go home and get the harvest in.', 'Hire hands for their farms', 'Costs 2 coin. Spirit rises 8.', 'Tell them to stay', 'Spirit falls 4. It costs nothing.'],
];

/** some quiet turns bring a small matter of their own */
export function quietNews(w: War): News[] {
  if (rand(w) >= 0.6) return [];
  if (w.war && ourArmies(w).length) {
    // each matter from the camp comes at most once a year
    const fresh = CAMP.filter((c) => w.when.month >= (hid(w).cool[`camp:${c[0]}`] ?? 0));
    const c = fresh[Math.floor(rand(w) * fresh.length)];
    if (!c) return [];
    const [key, title, text, yes, yesDoes, no, noDoes] = c;
    hid(w).cool[`camp:${key}`] = w.when.month + 12;
    return [card('r-camp', title, text, 'warren', [a('r-camp', key, yes, yesDoes), a('r-camp', `wait-${key}`, no, noDoes)])];
  }
  const towns = TOWN_IDS.filter((t) => t !== 'ticonderoga' && w.towns[t].held !== 'crown' && w.towns[t].lean < 70);
  const town = towns[Math.floor(rand(w) * towns.length)];
  if (!town) return [];
  const N = nameOf(town);
  return [card('r-ask', `${N} asks for help`, `Times are hard at ${N}, and people ask what their friends will do.`, null, [
    a('r-ask', `coin-${town}`, 'Send money', `Costs 2 coin. ${N} warms 7.`),
    a('r-ask', `word-${town}`, 'Send kind words', `${N} warms 3.`),
  ])];
}

export function ruleAnswer(w: War, key: string, beats: Beat[]): void {
  const [id, pick] = key.split(':') as [string, string];
  const h = hid(w);
  const [verb, what] = pick.split('-') as [string, string];
  const stores = (coin: number, powder: number, influence: number, text: string): void => {
    gain(w, coin, powder, influence);
    beats.push({ kind: 'stores', coin, powder, influence, men: 0, text });
  };
  if (id === 'r-camp') {
    const paid = verb !== 'wait';
    if (paid) stores(-2, 0, 0, 'Help goes up to the camp.');
    else word(beats, 'The men grumble and stay.');
    for (const x of ourArmies(w)) x.spirit = clamp(x.spirit + (paid ? 8 : -4), 20, 100);
  } else if (id === 'r-ask') {
    if (verb === 'coin') { stores(-2, 0, 0, `Money goes to ${nameOf(what as TownId)}.`); addLean(w, what as TownId, 7, beats, `${nameOf(what as TownId)} will remember it.`); }
    else addLean(w, what as TownId, 3, beats, `${nameOf(what as TownId)} hears you.`);
  } else if (id === 'r-column') h.plan = pick as 'hide' | 'stand' | 'pass' | 'face';
  else if (id === 'r-taken') {
    const p = w.people[what as PersonId];
    if (verb === 'buy' && w.stores.influence >= 4) {
      stores(0, 0, -4, `${p.name} is bought out of the Castle.`);
      p.held = false;
      p.where = 'In Boston';
      p.at = 'boston';
    } else p.trust = clamp(p.trust - 15, 0, 100);
  } else if (id === 'r-caught') {
    if (verb === 'quiet') addTemper(w, -2);
    else { addLean(w, what as TownId, 8, beats, `${nameOf(what as TownId)} takes their side.`); addTemper(w, 4); }
  } else if (id === 'r-seized') {
    if (verb === 'lose') stores(-3, 0, 0, 'The cargo is lost.');
    else {
      for (const t of ['boston', 'salem', 'gloucester', 'newburyport', 'plymouth', 'providence', 'portsmouth'] as TownId[]) addLean(w, t, 5);
      addTemper(w, 6);
      addWill(w, -1);
    }
  } else if (id === 'r-unpaid') {
    if (verb === 'borrow') stores(6, 0, -2, 'Money is found.');
    else { for (const x of ourArmies(w)) x.spirit = clamp(x.spirit - 5, 20, 100); word(beats, 'Most of the men agree to wait for their pay.'); }
  } else if (id === 'r-over') {
    if (verb === 'coin') stores(4, 0, 0, `${nameOf(what as TownId)} sends coin.`);
    else if (verb === 'powder') stores(0, 3, 0, `${nameOf(what as TownId)} sends powder.`);
    else stores(0, 0, 2, `${nameOf(what as TownId)} speaks up for you.`);
  } else if (id === 'r-grown') {
    if (verb === 'cheer') stores(0, 0, 2, `${nameOf(what as TownId)} makes a day of it.`);
    else { stores(4, 0, 0, `${nameOf(what as TownId)} pays in.`); addLean(w, what as TownId, -4); }
  }
}
