/** One finger pans, two pinch, a still finger (within 10 px) is a tap. Pointer events, safe on iOS Safari. */
const SLOP = 10;
export interface Gestures { tap(x: number, y: number): void; pan(dx: number, dy: number): void; zoom(f: number, x: number, y: number): void }

export function gestures(el: HTMLElement, on: Gestures) {
  const down = new Map<number, { x: number; y: number; x0: number; y0: number }>();
  let moved = false;
  let many = false;
  const at = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // a pointer whose end never arrived must not turn the next finger into a pinch
    if (e.isPrimary) down.clear();
    if (!down.size) { moved = false; many = false; }
    const p = at(e);
    down.set(e.pointerId, { ...p, x0: p.x, y0: p.y });
    if (down.size > 1) many = true;
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
  });
  el.addEventListener('pointermove', (e) => {
    const d = down.get(e.pointerId);
    if (!d) return;
    const p = at(e);
    const others = [...down].filter(([id]) => id !== e.pointerId).map(([, v]) => v);
    if (others.length) {
      const o = others[0];
      const was = Math.hypot(d.x - o.x, d.y - o.y), now = Math.hypot(p.x - o.x, p.y - o.y);
      if (was > 8 && now > 8) on.zoom(now / was, (p.x + o.x) / 2, (p.y + o.y) / 2);
      on.pan((p.x - d.x) / 2, (p.y - d.y) / 2);
    } else if (moved) on.pan(p.x - d.x, p.y - d.y);
    else if (Math.hypot(p.x - d.x0, p.y - d.y0) > SLOP) { moved = true; on.pan(p.x - d.x0, p.y - d.y0); }
    d.x = p.x; d.y = p.y;
  });
  const end = (e: PointerEvent, cancelled: boolean) => {
    const d = down.get(e.pointerId);
    if (!d) return;
    down.delete(e.pointerId);
    if (!cancelled && !moved && !many) on.tap(d.x0, d.y0);
  };
  el.addEventListener('pointerup', (e) => end(e, false));
  el.addEventListener('pointercancel', (e) => end(e, true));
  el.addEventListener('lostpointercapture', (e) => { down.delete(e.pointerId); });
  el.addEventListener('wheel', (e) => { e.preventDefault(); const p = at(e); on.zoom(Math.exp(-e.deltaY * 0.0015), p.x, p.y); }, { passive: false });
  // iOS: no page scroll, callout or loupe from the map
  for (const t of ['touchstart', 'touchmove']) el.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
