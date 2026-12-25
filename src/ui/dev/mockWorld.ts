// Flat stand-in for src/world while developing the interface (?mock=1, dev server only).
import { PLOTS, POSTS } from '../../layout';
import type { BattleState, CreateWorld, TownState } from '../../types';

export const createWorld: CreateWorld = (canvas) => {
  const g = canvas.getContext('2d')!;
  let town: TownState | null = null;
  let battle: BattleState | null = null;
  let view = 'title';
  let selected: string | null = null;
  let tap: Parameters<ReturnType<CreateWorld>['onTap']>[0] = () => {};
  const spot = (x: number, z: number) => {
    const w = canvas.clientWidth, h = canvas.clientHeight, k = w / 40;
    return { x: w / 2 + x * k, y: h * 0.55 + (z - (view === 'battle' ? -16 : 8)) * k * 0.8 };
  };
  const targets = () => [
    ...PLOTS.map((p) => ({ kind: 'plot' as const, id: p.id, ...spot(p.x, p.z) })),
    { kind: 'stockade' as const, id: 'stockade', ...spot(-15, 9) },
    ...(view === 'battle' ? (['wall', 'road', 'woods'] as const).map((l) => ({ kind: 'lane' as const, id: l, ...spot(POSTS[l].forward.x, -30) })) : []),
    ...(battle?.companies ?? []).map((c) => ({ kind: 'company' as const, id: c.id, ...spot(c.x, c.z) })),
  ];
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    const hit = targets().find((t) => Math.hypot(t.x - (e.clientX - r.left), t.y - (e.clientY - r.top)) < 24);
    tap(hit ? { kind: hit.kind, id: hit.id } : null);
  });
  const resize = () => { canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight; };
  resize();
  return {
    setTown(s) { town = s; }, setBattle(b) { battle = b; }, setView(v) { view = v; }, select(id) { selected = id; },
    onTap(cb) { tap = cb; },
    anchor(id) { const t = targets().find((x) => x.id === id); return t ? { x: t.x, y: t.y } : null; },
    update() {
      if (canvas.width !== canvas.clientWidth) resize();
      g.fillStyle = '#7d8a54'; g.fillRect(0, 0, canvas.width, canvas.height);
      for (const t of targets()) {
        const built = town?.plots.find((p) => p.id === t.id)?.building;
        g.fillStyle = t.id === selected ? '#d3a94f' : t.kind === 'company' ? '#2b3d57' : built ? '#7a4a32' : '#b9a878';
        g.beginPath(); g.arc(t.x, t.y, 16, 0, 7); g.fill();
      }
    },
    thumb: () => '', focus() {},
    resize, stats: () => ({ calls: 0, triangles: 0 }),
  };
};
