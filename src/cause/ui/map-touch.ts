/** Fingers on the map: one drags, two pinch, a still finger is a tap. */
const SLOP = 10;

export interface TouchOn { pan(dx: number, dy: number): void; zoom(f: number, x: number, y: number): void; /** where the finger first came down */ tap(target: Element, x: number, y: number): void }

export function touch(el: HTMLElement, { pan, zoom, tap }: TouchOn): void {
  const down = new Map<number, { x: number; y: number; x0: number; y0: number; target: Element }>();
  let moved = false, many = false;
  const at = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.isPrimary) down.clear();
    if (!down.size) { moved = false; many = false; }
    const p = at(e);
    down.set(e.pointerId, { ...p, x0: p.x, y0: p.y, target: e.target as Element });
    if (down.size > 1) many = true;
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
  });
  el.addEventListener('pointermove', (e) => {
    const d = down.get(e.pointerId);
    if (!d) return;
    const p = at(e);
    const other = [...down].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const was = Math.hypot(d.x - other.x, d.y - other.y), now = Math.hypot(p.x - other.x, p.y - other.y);
      if (was > 8 && now > 8) zoom(now / was, (p.x + other.x) / 2, (p.y + other.y) / 2);
      pan((p.x - d.x) / 2, (p.y - d.y) / 2);
    } else if (moved) pan(p.x - d.x, p.y - d.y);
    else if (Math.hypot(p.x - d.x0, p.y - d.y0) > SLOP) { moved = true; pan(p.x - d.x0, p.y - d.y0); }
    d.x = p.x; d.y = p.y;
  });
  el.addEventListener('pointerup', (e) => {
    const d = down.get(e.pointerId);
    if (!d) return;
    down.delete(e.pointerId);
    if (!moved && !many) tap(d.target, d.x0, d.y0);
  });
  const drop = (e: PointerEvent) => { down.delete(e.pointerId); };
  el.addEventListener('pointercancel', drop);
  el.addEventListener('lostpointercapture', drop);
  el.addEventListener('wheel', (e) => { e.preventDefault(); const p = at(e); zoom(Math.exp(-e.deltaY * .0015), p.x, p.y); }, { passive: false });
  for (const t of ['touchstart', 'touchmove']) el.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
