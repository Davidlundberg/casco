import type { BattleState, Company } from '../types';
import { btn, h, setAttr, setText } from './dom';
import { icon } from './icons';
import { shortName } from './placement';
import type { Ctx } from './ctx';

const W = 66, H = 45;
/** room under a standard for the chosen company's range arc */
export const UNDER = 30;

export function stateWord(c: Company) {
  if (c.status === 'broken') return 'Broken';
  if (c.status === 'charging') return 'Charge';
  if (c.status === 'moving') return 'Moving';
  return c.loaded >= 1 ? 'Loaded' : `Load ${Math.floor(c.loaded * 100)}%`;
}

/**
 * A small standard for each company, hung below its men on the village side so that nothing of
 * ours lies on the ground between a company and what it is shooting at.
 */
export function createStandards(ctx: Ctx, onTap: (id: string) => void) {
  const items = ctx.b!.companies.map((c) => {
    const men = h('span', {});
    const bar = h('progress', { max: '100', class: 'bar', 'aria-hidden': 'true' });
    const state = h('span', { class: 'state' });
    const el = btn(h('span', { class: 'flag linen' }, h('span', { class: 'men' }, icon('men'), men), bar, state),
      () => onTap(c.id), { class: 'standard', 'data-company': c.id });
    return { id: c.id, el, men, bar, state, at: { x: ctx.canvas.clientWidth / 2, y: ctx.canvas.clientHeight / 2 } };
  });
  const at = new Map<string, { x: number; y: number }>();
  return {
    els: items.map((i) => i.el),
    /** returns where each standard now hangs (top left corner) */
    update(b: BattleState, selected: string) {
      const width = ctx.canvas.clientWidth, height = ctx.canvas.clientHeight;
      // how far below the label anchor (over their heads) the men's feet are, in proportion to the lanes
      const wall = ctx.world.anchor('wall'), woods = ctx.world.anchor('woods');
      const drop = (wall && woods ? Math.abs(woods.x - wall.x) : width * 0.75) * 0.2 + 6;
      let floor = height;
      for (const el of items[0]?.el.parentElement?.querySelectorAll<HTMLElement>(':scope > .command, :scope > .coach, :scope > .caption') ?? []) {
        if (el.offsetHeight) floor = Math.min(floor, el.offsetTop);
      }
      for (const it of items) {
        const c = b.companies.find((x) => x.id === it.id)!;
        setText(it.men, String(c.men));
        it.bar.value = c.resolve;
        it.bar.classList.toggle('low', c.resolve < 35);
        setText(it.state, stateWord(c));
        it.el.classList.toggle('broken', c.status === 'broken');
        it.el.classList.toggle('holding', c.holding);
        setAttr(it.el, 'aria-pressed', String(c.id === selected));
        setAttr(it.el, 'aria-label', `${shortName(c.name)}: ${c.men} of ${c.maxMen} men, resolve ${Math.round(c.resolve)}, ${stateWord(c).toLowerCase()}, ${c.holding ? 'holding fire' : 'firing at will'}`);
        it.at = ctx.world.anchor(c.id) ?? it.at;
      }
      const placed: { x: number; y: number }[] = [];
      for (const it of [...items].sort((a, b2) => a.at.x - b2.at.x || a.id.localeCompare(b2.id))) {
        let x = Math.min(width - W - 4, Math.max(4, it.at.x - W / 2));
        const y = Math.max(60, Math.min(floor - H - UNDER - 4, it.at.y + drop));
        for (let tries = 0; tries < 4; tries++) {
          const hit = placed.find((p) => Math.abs(p.x - x) < W + 4 && Math.abs(p.y - y) < H + UNDER);
          if (!hit) break;
          x = hit.x + W + 4 <= width - W - 4 ? hit.x + W + 4 : hit.x - W - 4;
        }
        placed.push({ x, y });
        at.set(it.id, { x: Math.round(x), y: Math.round(y) });
        const move = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        if (it.el.style.transform !== move) it.el.style.transform = move;
      }
      return at;
    },
  };
}
export const STANDARD_HEIGHT = H;
