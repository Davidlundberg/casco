type Attrs = Record<string, string | number | boolean | null | undefined | ((e: Event) => void)>;
type Child = Node | string | null | undefined | false;

/** Tiny element builder. No style attributes: the CSP forbids them. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c != null && c !== false) el.append(c);
  return el;
}
export const btn = (label: Child | Child[], onclick: () => void, attrs: Attrs = {}) =>
  h('button', { type: 'button', ...attrs, onclick }, ...(Array.isArray(label) ? label : [label]));
export function setText(el: Element, text: string) { if (el.textContent !== text) el.textContent = text; }
export function setAttr(el: Element, k: string, v: string) { if (el.getAttribute(k) !== v) el.setAttribute(k, v); }
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
