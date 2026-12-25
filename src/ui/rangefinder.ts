import { h, setText } from './dom';
import { METER_MAX, rangeColour, rangeWord } from './quality';

const NS = 'http://www.w3.org/2000/svg';
const PATH = 'M4 3 Q33 15 62 3';
function arc(colour: string, width: number) {
  const p = document.createElementNS(NS, 'path');
  for (const [k, v] of Object.entries({ d: PATH, fill: 'none', stroke: colour, 'stroke-width': String(width), 'stroke-linecap': 'round', pathLength: '100' })) p.setAttribute(k, v);
  return p;
}
/** A small range arc with one word, slung under the chosen company's standard. */
export function createRangefinder() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 66 14'); svg.setAttribute('aria-hidden', 'true');
  const fill = arc('#ffd873', 4);
  const mark = arc('#fff', 8);
  mark.setAttribute('stroke-dasharray', '2 100');
  mark.setAttribute('stroke-dashoffset', String(-(0.14 / METER_MAX) * 100));
  mark.setAttribute('stroke-linecap', 'butt');
  svg.append(arc('rgba(20,10,2,.8)', 7), fill, mark);
  const word = h('span', { class: 'rangeword tag', role: 'status' });
  const el = h('div', { class: 'rangefinder' }, svg as unknown as HTMLElement, word);
  let shown = '', half = 0;
  return {
    el,
    /** `under` is the bottom left corner of the standard, or null to hide */
    update(q: number, under: { x: number; y: number } | null) {
      el.hidden = !under;
      if (!under) return;
      setText(word, rangeWord(q));
      el.dataset.word = rangeWord(q);
      fill.setAttribute('stroke', rangeColour(q));
      fill.setAttribute('stroke-dasharray', `${(Math.min(q, METER_MAX) / METER_MAX) * 100} 100`);
      el.style.transform = `translate(${under.x}px, ${under.y}px)`;
      // a long word under a company at the side slides inwards instead of off the screen
      if (rangeWord(q) !== shown || !half) { shown = rangeWord(q); half = word.offsetWidth / 2; }
      const mid = under.x + 33, edge = half + 6;
      word.style.transform = `translateX(${Math.max(edge - mid, Math.min(innerWidth - edge - mid, 0))}px)`;
    },
  };
}
