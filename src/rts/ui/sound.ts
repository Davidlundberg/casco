/** Small synthesised cues; nothing depends on them and they are off until asked for. */
import type { Fx } from '../types';

export function createSound(on: () => boolean) {
  let ac: AudioContext | null = null;
  let quietUntil = 0;
  const tone = (f: number, len: number, type: OscillatorType, vol: number, to = f) => {
    if (!ac) return;
    const t = ac.currentTime, o = ac.createOscillator(), v = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    v.gain.setValueAtTime(vol, t);
    v.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(v).connect(ac.destination);
    o.start(t); o.stop(t + len);
  };
  return {
    /** call from a tap: iOS only starts audio there */
    wake() {
      if (!on()) return;
      try { ac ??= new AudioContext(); void ac.resume(); } catch { ac = null; }
    },
    tap() { if (on()) tone(520, 0.05, 'triangle', 0.05); },
    play(fx: Fx[]) {
      if (!on() || !ac || ac.currentTime < quietUntil) return;
      for (const f of fx) {
        if (f.t === 'shot' || f.t === 'volley') tone(140, 0.18, 'sawtooth', 0.12, 40);
        else if (f.t === 'done') tone(440, 0.3, 'triangle', 0.1, 660);
        else if (f.t === 'born') tone(660, 0.15, 'triangle', 0.07, 880);
        else if (f.t === 'treefall') tone(90, 0.25, 'square', 0.06, 30);
        else continue;
        quietUntil = ac.currentTime + 0.12;
        return;
      }
    },
  };
}
