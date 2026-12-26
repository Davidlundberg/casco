import { icon } from '../../ui/icons';
import type { Store } from '../types';

const made = new Map<Store, HTMLImageElement>();

/** The interface's own painted-look store icon, as a picture the canvas can draw. */
export function storeIcon(store: Store): HTMLImageElement {
  let img = made.get(store);
  if (img) return img;
  const svg = icon(store === 'powder' ? 'volley' : store).cloneNode(true) as SVGElement;
  svg.setAttribute('width', '64'); svg.setAttribute('height', '64');
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  for (const d of document.querySelectorAll('#k-defs linearGradient')) defs.appendChild(d.cloneNode(true));
  svg.prepend(defs);
  img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  made.set(store, img);
  return img;
}
