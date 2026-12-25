/** Words and meter for sim.volleyQuality (a hit chance that peaks near 0.36). */
export const GOOD = 0.14;
export const METER_MAX = 0.36;
export const rangeWord = (q: number) => (q <= 0 ? 'no target' : q < 0.08 ? 'far' : q < GOOD ? 'fair' : q < 0.22 ? 'close' : 'point-blank');
/** cold while far, warming to red as the enemy closes */
export const rangeColour = (q: number) => (q <= 0 ? '#c9c2b0' : q < 0.08 ? '#cfd8e6' : q < GOOD ? '#ffd873' : q < 0.22 ? '#ff8a2a' : '#ff4a22');
