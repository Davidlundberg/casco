/** Watches how long frames take to come round, and steps the picture down when the device cannot keep up. */
export class Quality {
  level = 0;
  private last = 0;
  private mean = 17;
  private frames = 0;

  /** call once a frame; true when the level has just changed */
  tick(now: number): boolean {
    const gap = now - this.last;
    this.last = now;
    // the first seconds and any pause (a hidden tab, a sheet) say nothing about the device
    if (gap > 400) { this.frames = 0; return false; }
    this.mean += (gap - this.mean) * 0.05;
    if (++this.frames < 90 || this.mean <= 28 || this.level >= 2) return false;
    this.level++;
    this.frames = 0; this.mean = 17;
    return true;
  }
  /** the most device pixels per css px */
  get dpr(): number { return [2, 1.5, 1.25][this.level]!; }
}
