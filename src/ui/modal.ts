import { btn, h } from './dom';

export interface Modals {
  el: HTMLElement;
  readonly open: boolean;
  show(label: string, body: HTMLElement[], cls?: string, art?: HTMLElement | null): () => void;
  confirm(title: string, text: string, yes: string, onYes: () => void): void;
  clear(): void;
}
/** Blocking cards. Town time stops while one is up. */
export function createModals(): Modals {
  const el = h('div', { class: 'modals' });
  const api: Modals = {
    el,
    get open() { return el.childElementCount > 0; },
    show(label, body, cls = '', art = null) {
      const card = h('div', { class: `frame wood nails ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: '-1' }, art, h('div', { class: 'leaf linen' }, ...body));
      const scrim = h('div', { class: 'scrim' }, card);
      el.append(scrim);
      document.querySelector('.toast')?.classList.remove('on');
      card.focus({ preventScroll: true });
      return () => scrim.remove();
    },
    confirm(title, text, yes, onYes) {
      const close = api.show(title, [
        h('h2', {}, title), h('p', {}, text),
        h('div', { class: 'row' }, btn('Keep it', () => close(), { class: 'key iron' }), btn(yes, () => { close(); onYes(); }, { class: 'key brass' })),
      ]);
    },
    clear() { el.replaceChildren(); },
  };
  return api;
}
