/** Along the foot when something is chosen: who it is, how it fares, what it can be told to do. */
import type { Building, BuildingType, Company, Game, Place, Ship, Target, TroopKind, Villager } from '../types';
import { btn, h, setAttr, setText } from '../../ui/dom';
import { art, type Art } from './icons';
import { asked, buildingLine, costRow, hostile, jobLine, sendable, shortWords } from './words';
import { choices, studySheet } from './studies';
import { captainSheet } from './captain';
import type { Ctx } from './ctx';

type Portrait = BuildingType | TroopKind | 'man' | 'woman';
interface Key { id: string; word: string; icon?: Art; face?: Portrait; level?: number; dim?: boolean; badge?: string; cost?: HTMLElement; act(): void }
interface Shown { name: string; line: string; face?: Portrait; icon?: Art; hp?: [number, number]; progress?: number; keys: Key[]; wide?: boolean; town?: { text: string; go(): void } }

export function createPanel(ctx: Ctx, onFindWork: (v: Villager) => void) {
  const face = h('canvas', { width: 112, height: 112, class: 'r-face', 'aria-hidden': 'true' });
  const faceBox = h('span', { class: 'r-facebox' }, face);
  const name = h('h2', {});
  const line = h('p', { class: 'r-doing' });
  const hp = h('progress', { max: 1, value: 1, 'aria-label': 'Health' });
  const hpText = h('span', { class: 'r-hp' });
  const keysEl = h('div', { class: 'r-cmds' });
  const close = btn(art('close'), () => ctx.select(null), { class: 'r-x', 'aria-label': 'Close panel' });
  let townGo = () => {};
  const town = btn('', () => townGo(), { class: 'key wood r-town', hidden: true });
  const captain = btn('Your captain can train the men. Choose', () => { if (ctx.sel?.kind === 'company') captainSheet(ctx, ctx.sel.id); }, { class: 'key brass r-captain', hidden: true });
  const el = h('section', { class: 'r-panel wood nails', hidden: true, 'aria-label': 'Selected' },
    h('div', { class: 'r-who' }, faceBox, h('div', { class: 'r-whotext' }, h('div', { class: 'r-namerow' }, name, hpText), hp, line), close),
    town, captain, keysEl);
  let keys: Key[] = [];
  let sig = '';
  let faceSig = '';
  let sure = '';

  function building(g: Game, b: Building): Shown {
    const { sim } = ctx;
    const def = sim.BUILDINGS[b.type];
    const shown: Shown = { name: def.name, line: buildingLine(b, sim), face: b.type, hp: [b.hp, b.maxHp], keys: [] };
    if (b.waiting || b.built < 1) {
      shown.progress = b.built;
      if (b.waiting) shown.line = `Staked out. ${shortWords(sim, g, def.cost) || 'Starting.'}`;
      if (!b.ruin) shown.keys.push(cancelKey(b.id, def.name));
      else shown.keys.push({ id: 'help', word: 'Send help', icon: 'build', act: () => sendHelp(b) });
      return shown;
    }
    if (b.ruin) { shown.keys.push({ id: 'help', word: 'Send help', icon: 'build', act: () => sendHelp(b) }); return shown; }
    if (b.queue[0]) shown.progress = 1 - b.queue[0].left / b.queue[0].total;
    else if (def.jobs?.length) {
      const slots = def.jobs.reduce((n, j) => n + j.slots, 0);
      shown.line = `${g.villagers.filter((v) => v.job.do === 'gather' && v.job.at === b.id).length} of ${slots} working. ${def.does}`;
    }
    const train = (kind: 'villager' | 'company', word: string, f: Portrait): Key => {
      const { cost, can } = sim.trainCost(g, kind);
      const queued = b.queue.filter((q) => q.kind === kind).length;
      return {
        id: `train-${kind}`, word, face: f, dim: !can.ok, badge: queued ? String(queued) : '', cost: costRow(g, cost),
        act: () => {
          const r = sim.train(ctx.g, b.id, kind);
          if (r.ok) ctx.toast(kind === 'villager' ? 'A villager is on the way.' : 'Men are being mustered.', 'good');
          else ctx.toast(/^Not enough/.test(r.why) ? shortWords(sim, ctx.g, sim.trainCost(ctx.g, kind).cost) || r.why : r.why, 'bad');
        },
      };
    };
    if (b.type === 'centre') {
      shown.keys.push(train('villager', 'Villager', 'man'));
      shown.keys.push({ id: 'age', word: 'Move on', icon: 'resolve', act: () => ctx.openAge() });
      shown.keys.push(bellKey(g), routesKey(g));
      if (g.advancing) { shown.progress = 1 - g.advancing.left / g.advancing.total; shown.line = `Advancing to the next age: ${Math.ceil(g.advancing.left)} s`; }
    } else if (b.type === 'garrison') {
      shown.keys.push(train('company', 'Company', 'militia'), bellKey(g));
    } else if (b.type === 'market' || b.type === 'post') {
      shown.keys.push(routesKey(g));
    } else if (b.type === 'smithy') {
      const n = choices(ctx).length;
      if (n) shown.keys.push({ id: 'tech-study', word: 'Study', icon: 'repair', badge: '', act: () => studySheet(ctx) });
      if (g.study) { shown.progress = 1 - g.study.left / g.study.total; shown.line = `Working on ${sim.TECH.find((t) => t.id === g.study!.id)?.name.toLowerCase() ?? 'it'}.`; }
    }
    // the next step up, where there is one; the line says what it gives
    const next = sim.upgradeInfo?.(g, b.id);
    if (next) {
      if (b.upgrading !== undefined) { shown.progress = b.upgrading; shown.line = `Being bettered: ${next.name.toLowerCase()}.`; }
      else {
        // what it gives next matters more than saying again what it does
        shown.line = `${shown.line.replace(def.does, '')} Next: ${next.name}. ${next.does}`.trim();
        shown.keys.push({
          id: 'improve', word: 'Improve', face: b.type, level: (b.level ?? 0) + 1, dim: !next.can.ok, cost: costRow(g, next.cost),
          act: () => {
            const r = sim.upgrade!(ctx.g, b.id);
            ctx.toast(r.ok ? `${next.name}. Hands are on their way.` : (/^Not enough/.test(r.why) && shortWords(sim, ctx.g, next.cost)) || r.why, r.ok ? 'good' : 'bad');
          },
        });
      }
    }
    // the town house says how the town fares, and leads to what it wants most
    if (b.type === 'centre' && sim.fares) {
      const f = sim.fares(g);
      shown.town = { text: f.want ? `${f.line} ${f.want.text}` : f.line, go: () => {
        const want = sim.fares!(ctx.g).want;
        if (want?.build) ctx.place(want.build);
        else if (want?.upgrade != null) { const q = ctx.g.buildings.find((x) => x.id === want.upgrade); ctx.select({ kind: 'building', id: want.upgrade }); if (q) ctx.show({ x: q.x + q.size / 2, y: q.y + q.size / 2 }); }
        else ctx.toast(want?.text ?? f.line);
      } };
    }
    return shown;
  }

  function cancelKey(id: number | 'ring', what: string): Key {
    const key = `cancel-${id}`;
    return {
      id: key, word: sure === key ? 'Sure?' : 'Cancel', icon: 'close',
      act: () => {
        if (sure !== key) { sure = key; ctx.toast(`Tap again to call off the ${what.toLowerCase()}.`); return; }
        sure = '';
        ctx.sim.cancel(ctx.g, id);
        ctx.select(null);
        ctx.toast(`${what} called off.`);
      },
    };
  }
  const bellKey = (g: Game): Key => ({
    id: 'bell', word: g.bell ? 'All clear' : 'Bell', icon: 'bell',
    act: () => { ctx.sim.bell(ctx.g); ctx.toast(ctx.g.bell ? 'The bell rings. Villagers run for shelter.' : 'All clear. Back to work.'); },
  });
  const routesKey = (g: Game): Key => ({ id: 'routes', word: 'Routes', icon: 'go', badge: g.routes.length ? String(g.routes.length) : '', act: () => ctx.openRoutes() });
  function sendHelp(b: Building) {
    const v = [...ctx.g.villagers].sort((a, c) => Number(c.job.do === 'idle') - Number(a.job.do === 'idle') || Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y))[0];
    const said = v && ctx.sim.order(ctx.g, { kind: 'villager', id: v.id }, { kind: 'building', id: b.id });
    ctx.toast(said || 'Nobody can be sent just now.', said ? 'good' : 'bad');
  }

  function villager(v: Villager): Shown {
    return {
      name: v.woman ? 'Townswoman' : 'Townsman', line: jobLine(ctx.g, v.job, ctx.sim), face: v.woman ? 'woman' : 'man', hp: [v.hp, v.maxHp],
      keys: [
        { id: 'build', word: 'Build', icon: 'build', act: () => ctx.openTray() },
        { id: 'find', word: 'Find work', icon: 'go', act: () => onFindWork(v) },
      ],
    };
  }

  function company(c: Company): Shown {
    const doing = { hold: 'Holding.', march: 'Marching.', fight: 'Firing.', charge: 'Charging!', retreat: 'Falling back.', burn: 'Burning.', refill: 'Refilling.', leave: 'Leaving.', dig: 'Digging in.', garrison: 'In garrison.' }[c.doing];
    const shown: Shown = {
      name: c.name, face: c.kind, hp: [Math.ceil(c.men), c.maxMen], wide: c.side === 'town',
      line: c.side === 'foe' && !hostile(c) ? `${Math.ceil(c.men)} men. Keeping the peace.` : `${c.captain ? `${c.captain}. ` : ''}${Math.ceil(c.men)} men. ${c.resolve < 25 ? 'Shaken! ' : ''}${doing}${c.side === 'town' ? ` Powder ${Math.floor(ctx.g.stores.powder)}.` : ''}`,
      keys: [],
    };
    if (c.side !== 'town') return shown;
    const order = (id: string, word: string, icon: Art, dim: boolean, badge: string, fn: () => { ok: boolean; why: string }, said: string): Key => ({
      id, word, icon, dim, badge, act: () => { const r = fn(); ctx.toast(r.ok ? said : r.why, r.ok ? 'good' : 'bad'); },
    });
    shown.keys.push(
      order('volley', 'Volley', 'volley', c.volley > 0 || c.loaded < 1, c.volley > 0 ? String(Math.ceil(c.volley)) : '', () => ctx.sim.volley(ctx.g, c.id), 'Volley!'),
      order('charge', 'Charge', 'charge', false, '', () => ctx.sim.charge(ctx.g, c.id), 'Charge!'),
      order('retreat', 'Fall back', 'fallback', false, '', () => { ctx.sim.retreat(ctx.g, c.id); return { ok: true, why: '' }; }, 'Falling back.'),
      order('dig', 'Dig in', 'cover', false, '', () => ctx.sim.dig(ctx.g, c.id), 'Throwing up a breastwork.'),
      { id: 'garrison', word: 'Garrison', icon: 'hold', act: () => garrison(c) },
      { id: 'attack', word: 'Attack', icon: 'aim', act: () => attack(c) },
    );
    return shown;
  }

  const nearest = <T extends { x: number; y: number }>(list: T[], from: { x: number; y: number }): T | undefined =>
    [...list].sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
  const offering = (act: 'attack' | 'garrison'): Place[] =>
    ctx.g.places.filter((p) => p.known && ctx.sim.placeActs(ctx.g, p.id).some((a) => a.id === act));
  function garrison(c: Company) {
    const p = nearest(offering('garrison'), c);
    if (p) { ctx.openPlace(p.id); return; }
    const house = nearest(ctx.g.buildings.filter((b) => b.type === 'garrison' && b.built >= 1 && !b.ruin), c);
    const said = house && ctx.sim.order(ctx.g, { kind: 'company', id: c.id }, { kind: 'building', id: house.id });
    ctx.toast(said || 'No post to hold yet. Build a garrison house.', said ? 'good' : 'bad');
  }
  /** an enemy in the field first, else the nearest place that can be taken, with its risk shown */
  function attack(c: Company) {
    const foe = nearest(ctx.g.companies.filter((x) => hostile(x) && x.men > 0 && Math.hypot(x.x - c.x, x.y - c.y) < 16), c);
    if (foe) {
      const said = ctx.sim.order(ctx.g, { kind: 'company', id: c.id }, { kind: 'company', id: foe.id });
      if (said) ctx.mark(foe, 'attack');
      ctx.toast(said || 'They cannot get at the enemy.', said ? 'good' : 'bad');
      return;
    }
    const p = nearest(offering('attack'), c);
    if (p) ctx.openPlace(p.id);
    else ctx.toast('No enemy in sight, and no fort known. Explore the country.', 'bad');
  }

  const SHIP = { fisher: 'Fishing boat', boat: 'Longboat', brig: 'Brig', privateer: 'Privateer', frigate: 'Frigate', sloopofwar: 'Sloop of war' } as const;
  const CART = { wagon: 'Wagon', sledge: 'Ox sledge', rider: 'Rider' } as const;
  function ship(s: Ship): Shown {
    const ours = s.side === 'town';
    const line = ours ? (sendable(s) ? 'Yours. Tap the water to send her.' : 'Yours, under way.') : 'Not yours. Keep your boats clear.';
    return { name: ours && s.kind === 'boat' ? 'Whaleboat' : SHIP[s.kind], icon: 'go', line, hp: [s.hp, s.maxHp], keys: [] };
  }

  function describe(g: Game, sel: Target): Shown | null {
    if (sel.kind === 'ship') { const s = g.ships.find((x) => x.id === sel.id); return s ? ship(s) : null; }
    if (sel.kind === 'cart') { const c = g.carts.find((x) => x.id === sel.id); return c ? { name: CART[c.kind], icon: 'go', line: c.load || 'On the road.', hp: [c.hp, c.maxHp], keys: [] } : null; }
    if (sel.kind === 'building') { const b = g.buildings.find((x) => x.id === sel.id); return b ? building(g, b) : null; }
    if (sel.kind === 'villager') { const v = g.villagers.find((x) => x.id === sel.id); return v ? villager(v) : null; }
    if (sel.kind === 'company') { const c = g.companies.find((x) => x.id === sel.id); return c && c.men > 0 ? company(c) : null; }
    if (sel.kind === 'ring' && g.ring) {
      const r = g.ring;
      return {
        name: 'Stockade', icon: 'stockade', hp: [r.hp, r.maxHp], progress: r.built < 1 ? r.built : undefined,
        line: r.waiting ? `Staked out. ${shortWords(ctx.sim, g, ctx.sim.BUILDINGS.stockade.cost) || 'Starting.'}` : r.built < 1 ? 'Going up.' : ctx.sim.BUILDINGS.stockade.does,
        keys: r.built < 1 ? [cancelKey('ring', 'Stockade')] : [],
      };
    }
    return null;
  }

  function draw(k: Key): HTMLButtonElement {
    const medal = h('span', { class: 'medal' });
    if (k.face) { const c = h('canvas', { width: 96, height: 96, 'aria-hidden': 'true' }); ctx.view.portrait(c, k.face, ctx.g.age, k.level); medal.append(c); }
    else medal.append(art(k.icon ?? 'go'));
    medal.append(h('span', { class: 'r-badge brass', hidden: true }));
    return btn([medal, h('span', { class: 'r-tag' }, k.word), h('span', { class: 'r-keycost' })], () => keys.find((x) => x.id === k.id)?.act(), { class: 'r-key', 'data-key': k.id });
  }

  const own = (id: number) => ctx.g.companies.find((c) => c.id === id && c.side === 'town');

  return {
    el,
    reset() { sure = ''; sig = ''; },
    update() {
      const sel = ctx.sel;
      const s = sel && describe(ctx.g, sel);
      el.hidden = !s;
      if (!s) { if (sel) ctx.select(null); return; }
      keys = s.keys;
      keysEl.classList.toggle('wide', !!s.wide || keys.length > 4);
      setText(name, s.name);
      setText(line, s.line);
      const value = s.progress ?? (s.hp ? s.hp[0] / s.hp[1] : null);
      hp.hidden = value === null;
      if (value !== null) hp.value = Math.max(0, Math.min(1, value));
      setAttr(hp, 'aria-label', s.progress === undefined ? 'Health' : 'Progress');
      hp.classList.toggle('work', s.progress !== undefined);
      setText(hpText, s.hp && s.progress === undefined && sel.kind !== 'company' ? `${Math.ceil(s.hp[0])}/${s.hp[1]}` : '');
      const f = `${s.face ?? s.icon}-${ctx.g.age}`;
      if (f !== faceSig) {
        faceSig = f;
        faceBox.replaceChildren(s.face ? face : art(s.icon ?? 'go'));
        if (s.face) { face.getContext('2d')?.clearRect(0, 0, face.width, face.height); ctx.view.portrait(face, s.face, ctx.g.age); }
      }
      const next = `${sel.kind}-${'id' in sel ? sel.id : ''}-${ctx.g.age}-${keys.map((k) => `${k.id}${k.level ?? ''}`).join()}`;
      if (next !== sig) { sig = next; keysEl.replaceChildren(...keys.map(draw)); }
      keysEl.hidden = !keys.length;
      town.hidden = !s.town;
      if (s.town) { setText(town, s.town.text); townGo = s.town.go; }
      captain.hidden = !(sel.kind === 'company' && own(sel.id)?.choices?.length);
      // the key the goal line is asking for glows
      const goal = asked(ctx.sim, ctx.g).find((q) => q.lead?.open === 'select' && 'id' in sel && q.lead.id === sel.id);
      const want = goal
        ? ({ villager: 'train-villager', company: 'train-company', advance: 'age', volley: 'volley', study: 'tech-', bell: 'bell', attack: 'attack', dig: 'dig', routes: 'routes', better: 'improve', great: 'improve' } as Record<string, string>)[goal.id] : undefined;
      const lead = want ? keys.findIndex((k) => k.id === want || (want === 'tech-' && k.id.startsWith(want))) : -1;
      keys.forEach((k, i) => {
        const b = keysEl.children[i] as HTMLElement;
        b.classList.toggle('lead', i === lead);
        setAttr(b, 'aria-disabled', String(!!k.dim));
        setAttr(b, 'aria-label', k.badge && k.id.startsWith('train') ? `${k.word}, ${k.badge} queued` : k.word);
        setText(b.querySelector('.r-tag')!, k.word);
        const badge = b.querySelector<HTMLElement>('.r-badge')!;
        badge.hidden = !k.badge;
        setText(badge, k.badge ?? '');
        const cost = b.querySelector<HTMLElement>('.r-keycost')!;
        const html = k.cost?.outerHTML ?? '';
        if (cost.dataset.sig !== html) { cost.dataset.sig = html; cost.replaceChildren(...(k.cost ? [k.cost] : [])); }
      });
    },
  };
}
