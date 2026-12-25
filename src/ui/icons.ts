/** Illustrated icon set, lit from the top left. Gradients live in one hidden sheet of definitions. */
const grad = (id: string, stops: string[], x2 = 1, y2 = 1) =>
  `<linearGradient id="k-${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;

const DEFS = grad('straw', ['#ffe69a', '#d9a235', '#8a5c14']) + grad('wood', ['#d9a05c', '#96602c', '#4f2f12'], 0, 1) +
  grad('end', ['#f0cf96', '#b98548']) + grad('silver', ['#ffffff', '#b9c0c6', '#5f686f']) + grad('steel', ['#eef2f4', '#8d979e', '#40474d']) +
  grad('gold', ['#fff0b8', '#d2a548', '#7a5718']) + grad('red', ['#e2684a', '#a8321d', '#5c160a']) + grad('linen', ['#fffaea', '#d8c79f']) +
  grad('leather', ['#b4743f', '#6d3f1d', '#3b200c']) + grad('flame', ['#fff3b0', '#ff9a2e', '#c2390f'], 0, 1);

const g = (id: string) => `url(#k-${id})`;
const O = 'stroke="#2a1a0a" stroke-width="1" stroke-linejoin="round" stroke-linecap="round"';
/** a fowling piece lying from (4,y) to the right */
const musket = (y: number, rot = 0) => `<g transform="rotate(${rot} 16 ${y})"><path d="M3 ${y + 3.5}l6-4 3 .5v3l-7 4z" fill="${g('wood')}" ${O}/><path d="M10 ${y - 0.5}h18v2.200H11z" fill="${g('steel')}" ${O}/><path d="M11 ${y + 1.700}h10v1.800H11z" fill="${g('wood')}" ${O}/></g>`;
const hatchet = `<path d="M7 27L21 9l3 2.400L10 29.500z" fill="${g('wood')}" ${O}/><path d="M17 8c3-5 8-6 11-4-1 4-1 7 1 10-4 1-8 0-10-2z" fill="${g('steel')}" ${O}/>`;
const tricorn = (x: number, y: number) => `<g transform="translate(${x} ${y})"><circle cx="0" cy="5" r="4.500" fill="#d9a77e" ${O}/><path d="M-5.500 14c0-5 11-5 11 0z" fill="${g('leather')}" ${O}/><path d="M-7 3Q-3 1-2.500-2.500Q0-4 2.500-2.500Q3 1 7 3Q0 6-7 3z" fill="#2c2018" ${O}/></g>`;
const palisade = (x: number) => `<path d="M${x} 28V11l3-5 3 5v17z" fill="${g('wood')}" ${O}/>`;

const ART = {
  food: `<g ${O}><path d="M11 30l3-13h4l3 13z" fill="${g('straw')}"/><path d="M14 17C9 13 7 8 8 4c4 2 6 6 7 12zM18 17c5-4 7-9 6-13-4 2-6 6-7 12z" fill="${g('straw')}"/><path d="M15 17C13 11 13 6 16 2c3 4 3 9 1 15z" fill="${g('straw')}"/><path d="M13 17C8 16 4 12 3 9c4 0 8 3 11 7zM19 17c5-1 9-5 10-8-4 0-8 3-11 7z" fill="${g('straw')}"/><rect x="11.500" y="17" width="9" height="3.500" rx="1.500" fill="${g('red')}"/></g>`,
  timber: `<g ${O}><path d="M3 14l19-8 8 4-19 9z" fill="${g('end')}"/><path d="M11 19l19-9v9L11 29z" fill="${g('wood')}"/><path d="M3 14l8 5v10l-8-5z" fill="${g('end')}"/></g><path d="M5 18.500c2 0 4 2.500 4 5M5 21.500c1 .5 1.500 1 1.800 2.500M14 21l13-6M15 25l9-4" fill="none" stroke="#5a3812" stroke-width="1"/>`,
  coin: `<circle cx="16" cy="16" r="13.500" fill="${g('silver')}" ${O}/><circle cx="16" cy="16" r="10.500" fill="none" stroke="#6b747b" stroke-width="1.200" stroke-dasharray="1.500 1.300"/><path d="M11 13l2.500 2L16 10l2.500 5 2.500-2-1 7h-8z" fill="${g('steel')}" stroke="#4a5258" stroke-width=".8"/><path d="M11.500 22h9" stroke="#4a5258" stroke-width="1.500"/>`,
  build: `<g ${O}><path d="M3 22h22v7H3z" fill="${g('wood')}"/><path d="M25 22l4 2v3l-4 2z" fill="${g('end')}"/><path d="M8 19l13-12 3 3-13 12z" fill="${g('wood')}"/><path d="M16 5l5-4 10 10-4 5z" fill="${g('steel')}"/></g>`,
  improve: `<g ${O}><path d="M16 2l13 13h-7l-6-6-6 6H3z" fill="${g('gold')}"/><path d="M16 14l13 13h-7l-6-6-6 6H3z" fill="${g('gold')}"/></g>`,
  go: `<path d="M9 6l5-4 14 14-14 14-5-4 10-10z" fill="${g('gold')}" ${O}/>`,
  stockade: `<ellipse cx="16" cy="27" rx="15" ry="4" fill="#4a3318"/><g ${O}><path d="M2 27V11l2.5-5L7 11v17zM7 28V9l2.500-5L12 9v20zM12 29V8l2.500-5L17 8v21zM17 29V10l2.500-5L22 10v19zM22 28V8l2.500-5L27 8v20zM27 27V11l1.800-4 1.700 4v15z" fill="${g('wood')}"/><path d="M2 16.500l28.500 1v2.500L2 19z" fill="${g('wood')}"/></g><path d="M4.500 12v13M9.500 11v15M14.500 10v17M19.500 12v15M24.500 10v16" fill="none" stroke="#4f2f12" stroke-width=".7"/>`,
  drum: `<g ${O}><path d="M6 13v12c0 2.500 4.500 4.500 10 4.500S26 27.500 26 25V13z" fill="${g('red')}"/><path d="M6 14l5 12 5-10 5 10 5-12" fill="none" stroke="#f1e2b4" stroke-width="1.100"/><ellipse cx="16" cy="13" rx="10" ry="4" fill="${g('linen')}"/><path d="M6 24.500c0 2.500 4.500 4.500 10 4.500s10-2 10-4.500" fill="none" stroke="#d2a548" stroke-width="2"/><path d="M5 3l10 9M27 3L17 12" fill="none" stroke="#e8c58c" stroke-width="2.400"/></g>`,
  hold: `<g ${O}><path d="M9 28c-3-5-6-8-5-10s3-1 5 2V8c0-2.500 3.500-2.500 3.500 0v7V5c0-2.500 3.500-2.500 3.500 0v10V6.500c0-2.500 3.500-2.500 3.500 0V16v-6c0-2.500 3.500-2.500 3.500 0v10c0 5-2 8-4 10H11z" fill="${g('linen')}"/><path d="M10 27h12v4H10z" fill="${g('red')}"/></g>`,
  volley: `<g transform="rotate(-38 16 16)">${musket(12)}${musket(23)}</g><g fill="${g('linen')}" ${O}><path d="M21 9c-3-3 0-7 3-5 1-4 7-3 6 1 3 1 2 6-1 5-1 3-6 2-8-1z"/></g><path d="M20 12l3-7 1 4 5-3-3 5 4 1-7 2z" fill="${g('flame')}"/>`,
  charge: `${musket(16, 40)}${hatchet}`,
  fallback: `${palisade(3)}${palisade(10)}<path d="M25 4v13h5l-8 11-8-11h5V4z" fill="${g('gold')}" ${O}/>`,
  advance: `${palisade(3)}${palisade(10)}<path d="M25 28V15h5L22 4l-8 11h5v13z" fill="${g('gold')}" ${O}/>`,
  men: `${tricorn(10, 9)}${tricorn(22, 9)}${tricorn(16, 15)}`,
  aim: `<circle cx="16" cy="16" r="13" fill="${g('linen')}" ${O}/><circle cx="16" cy="16" r="8.500" fill="${g('red')}"/><circle cx="16" cy="16" r="4.500" fill="${g('linen')}"/><circle cx="16" cy="16" r="1.800" fill="#2a1a0a"/>`,
  reload: `<g ${O}><path d="M7 7c10-2 18 4 20 17-3 1-5 2-7 4C18 18 13 13 6 12z" fill="${g('end')}"/><path d="M6 12c-2-1-2-4 1-5" fill="${g('leather')}"/><path d="M19 29l8-5 2 3-7 4z" fill="${g('gold')}"/><path d="M9 6Q22 1 28 21" fill="none" stroke="#7a2b18" stroke-width="1.600"/></g>`,
  resolve: `<g ${O}><path d="M7 3h2.200v27H7z" fill="${g('wood')}"/><path d="M9 4c6-2 10 3 19 1-2 5-2 9 0 13-9 3-13-2-19 1z" fill="${g('red')}"/><path d="M9 4h9v8H9z" fill="${g('linen')}"/><path d="M13.500 4v8M9 8h9" stroke="#a8321d" stroke-width="1.600"/></g>`,
  cover: `${palisade(3)}${palisade(10)}${palisade(17)}${palisade(24)}<path d="M2 18h29v3H2z" fill="${g('steel')}" ${O}/>`,
  storage: `<g ${O}><path d="M9 4h14c4 7 4 17 0 24H9C5 21 5 11 9 4z" fill="${g('wood')}"/><path d="M7 10h18M7 22h18" fill="none" stroke="#c9d0d4" stroke-width="2.200"/><path d="M13 4c-2 8-2 16 0 24M19 4c2 8 2 16 0 24" fill="none" stroke="#4f2f12"/></g>`,
  time: `<g ${O}><path d="M8 3h16v3c0 5-6 7-6 10s6 5 6 10v3H8v-3c0-5 6-7 6-10s-6-5-6-10z" fill="${g('linen')}"/><path d="M11 27c1-4 3-4 5-7 2 3 4 3 5 7zM11.500 9h9c-1 3-3 3-4.500 5-1.500-2-3.500-2-4.500-5z" fill="${g('straw')}"/><path d="M6 2h20v3H6zM6 27h20v3H6z" fill="${g('wood')}"/></g>`,
  repair: `<path d="M6 27L19 12l3 3L10 30z" fill="${g('wood')}" ${O}/><path d="M13 9l6-6c4 0 7 2 10 6l-3 1-2 4-4-3-2 3z" fill="${g('steel')}" ${O}/>`,
  pull: `${hatchet}`,
  pause: `<g fill="${g('gold')}" ${O}><rect x="8" y="6" width="6" height="20" rx="1.500"/><rect x="18" y="6" width="6" height="20" rx="1.500"/></g>`,
  play: `<path d="M9 5l18 11L9 27z" fill="${g('gold')}" ${O}/>`,
  fast: `<g fill="${g('gold')}" ${O}><path d="M3 6l13 10-13 10zM16 6l13 10-13 10z"/></g>`,
  close: `<path d="M7 10l3-3 6 6 6-6 3 3-6 6 6 6-3 3-6-6-6 6-3-3 6-6z" fill="${g('gold')}" ${O}/>`,
  info: `<g fill="${g('gold')}" ${O}><circle cx="16" cy="8" r="3.500"/><path d="M11 13h8v12h3v4H11v-4h3v-8h-3z"/></g>`,
  tick: `<path d="M4 17l4-4 6 6L26 5l3 4-15 18z" fill="${g('gold')}" ${O}/>`,
  todo: `<circle cx="16" cy="16" r="8" fill="none" stroke="#6d5434" stroke-width="2.500" stroke-dasharray="4 3"/>`,
};
export type IconName = keyof typeof ART;
export const ICON_NAMES = Object.keys(ART) as IconName[];

const parse = (markup: string) => {
  const t = document.createElement('template');
  t.innerHTML = markup;
  return t.content.firstChild as SVGSVGElement;
};
export function icon(name: IconName): SVGElement {
  if (!document.getElementById('k-defs')) {
    document.body.append(parse(`<svg id="k-defs" class="defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>${DEFS}</defs></svg>`));
  }
  return parse(`<svg class="ico ico-${name}" viewBox="0 0 32 32" aria-hidden="true" focusable="false">${ART[name]}</svg>`);
}
