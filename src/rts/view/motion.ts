import { lerp } from './math';

interface Track { fx: number; fy: number; tx: number; ty: number; t: number; dur: number; x: number; y: number; travelled: number; moving: number; frame: number }

/** Glides things between the rules' steps, which come less often than frames. */
export class Motion {
  private tracks = new Map<number, Track>();
  private frame = 0;

  tick(): void {
    this.frame++;
    if (this.frame % 600 === 0) for (const [k, t] of this.tracks) if (this.frame - t.frame > 300) this.tracks.delete(k);
  }
  at(key: number, x: number, y: number, dt: number) {
    let t = this.tracks.get(key);
    if (!t || Math.abs(t.tx - x) + Math.abs(t.ty - y) > 3) {
      t = { fx: x, fy: y, tx: x, ty: y, t: 1, dur: 0.1, x, y, travelled: 0, moving: 0, frame: this.frame };
      this.tracks.set(key, t);
      return t;
    }
    t.frame = this.frame;
    if (x !== t.tx || y !== t.ty) {
      t.fx = t.x; t.fy = t.y; t.tx = x; t.ty = y;
      t.dur = Math.min(0.3, Math.max(0.03, t.t));
      t.t = 0;
    }
    t.t += dt;
    const k = Math.min(1, t.t / t.dur), nx = lerp(t.fx, t.tx, k), ny = lerp(t.fy, t.ty, k), d = Math.hypot(nx - t.x, ny - t.y);
    t.x = nx; t.y = ny; t.travelled += d;
    t.moving = d > 0.0005 ? 0.15 : Math.max(0, t.moving - dt);
    return t;
  }
}
