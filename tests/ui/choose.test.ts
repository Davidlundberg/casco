import { describe, expect, it } from 'vitest';
import { PLOTS } from '../../src/layout';
import { sim, repairCost } from '../../src/sim';
import type { BuildingType, TownState } from '../../src/types';
import { affordableNow, buildTiles, freePlot, goalFor, improveTiles, stepFor, stillShort } from '../../src/ui/choose';

const town = () => sim.newTown(1);
const rich = (s: TownState) => { s.res = { food: 150, timber: 150, coin: 150 }; return s; };
const poor = (s: TownState) => { s.res = { food: 0, timber: 0, coin: 0 }; return s; };
const kind = (id: string) => PLOTS.find((p) => p.id === id)!.kind;
const put = (s: TownState, id: string, type: BuildingType, progress = 1) => { s.plots.find((p) => p.id === id)!.building = { type, level: 1, progress, damaged: false }; };
const fillGreen = (s: TownState, type: BuildingType = 'smithy') => { for (const p of s.plots) if (kind(p.id) === 'green' && !p.building) put(s, p.id, type); };

describe('the ground is chosen for the player', () => {
  it('is free and of the right kind', () => {
    const s = town();
    for (const t of buildTiles(sim, s)) {
      if (t.key === 'stockade') continue;
      expect(kind(t.plot!)).toBe(sim.BUILDINGS[t.key].kind);
      expect(s.plots.find((p) => p.id === t.plot)!.building).toBeNull();
      expect(sim.build(rich(structuredClone(s)), t.plot!, t.key), t.key).toBe(true);
    }
  });
  it('is none when that kind of ground is full', () => {
    const s = town();
    fillGreen(s);
    expect(freePlot(s, 'green')).toBeNull();
    const tile = buildTiles(sim, s).find((t) => t.key === 'meetinghouse')!;
    expect(tile.plot).toBeNull();
    expect(tile.affordable).toBe(false);
  });
});

describe('order of the build tray', () => {
  it('puts what the muster needs first, then what can be paid for, then the rest', () => {
    const tiles = buildTiles(sim, town());
    expect(tiles.slice(0, 3).map((t) => t.key)).toEqual(['meetinghouse', 'stockade', 'homestead']);
    expect(tiles.map((t) => t.needed)).toEqual(tiles.map((_, i) => i < 3));
    const rest = tiles.slice(3).map((t) => t.affordable);
    expect(rest).toEqual([...rest].sort((a, b) => Number(b) - Number(a)));
  });
  it('puts what has no ground last and leaves out what is at its limit', () => {
    const s = rich(town());
    fillGreen(s);
    const tiles = buildTiles(sim, s);
    expect(tiles.map((t) => t.key)).not.toContain('smithy');
    const first = tiles.findIndex((t) => !t.plot && !t.needed);
    expect(tiles.slice(first).every((t) => !t.plot)).toBe(true);
  });
  it('drops the stockade once it is started', () => {
    const s = rich(town());
    sim.raiseStockade(s);
    expect(buildTiles(sim, s).map((t) => t.key)).not.toContain('stockade');
  });
});

describe('order of the improve tray', () => {
  it('burned first, then what can be paid for, others, work in hand', () => {
    const s = town();
    s.res = { food: 0, timber: 20, coin: 10 };
    put(s, 'g1', 'meetinghouse', 0.4);
    put(s, 'f1', 'corn'); // upgrade: 20 timber, 10 food, 18 coin
    put(s, 'g3', 'smithy');
    put(s, 's1', 'sawmill');
    s.plots.find((p) => p.id === 's1')!.building!.damaged = true;
    const tiles = improveTiles(sim, s, repairCost);
    expect(tiles[0]).toMatchObject({ key: 's1', state: 'burned' });
    expect(tiles.at(-1)).toMatchObject({ key: 'g1', state: 'building' });
    s.res = { food: 40, timber: 35, coin: 10 }; // enough for the framed house only
    expect(improveTiles(sim, s, repairCost).map((t) => t.key)[1]).toBe('g2');
  });
  it('includes the second stockade once the first stands, and counts what is affordable', () => {
    const s = rich(town());
    s.stockade = { level: 1, progress: 1 };
    expect(improveTiles(sim, s).find((t) => t.key === 'stockade')!.state).toBe('upgrade');
    expect(affordableNow(sim, s).improve).toBe(2);
    expect(affordableNow(sim, poor(s))).toEqual({ build: 0, improve: 0 });
  });
});

describe('the goal always leads somewhere', () => {
  it('every need of a new town has a tile to go to', () => {
    const s = town();
    for (const n of sim.readiness(s).needs.filter((x) => !x.done)) {
      const to = stepFor(sim, s, n.text)!.to;
      expect(to.open, n.text).toBe('build');
      expect(buildTiles(sim, s).map((t) => t.key)).toContain((to as { key: string }).key);
    }
  });
  it('says what is short', () => {
    const s = town();
    s.res = { food: 35, timber: 43, coin: 20 };
    put(s, 'g1', 'meetinghouse');
    expect(goalFor(sim, s)).toEqual({ text: 'Build the stockade. 12 more timber.', to: { open: 'build', key: 'stockade' } });
    expect(stillShort(s, { timber: 55, food: 40 })).toBe('5 more food and 12 more timber');
  });
  it('turns to something to do while another thing goes up', () => {
    const s = rich(town());
    put(s, 'g1', 'meetinghouse', 0.5);
    expect(goalFor(sim, s).to).toEqual({ open: 'build', key: 'stockade' });
    s.stockade = { level: 1, progress: 0.5 };
    put(s, 'g3', 'homestead', 0.5);
    expect(goalFor(sim, s)).toEqual({ text: 'The meetinghouse is going up.', to: { open: 'improve', key: 'g1' } });
  });
  it('points at something to pull down when there is no ground', () => {
    const s = town();
    fillGreen(s);
    const goal = goalFor(sim, s);
    expect(goal.to).toEqual({ open: 'build', key: 'stockade' }); // the wall needs no plot
    const step = stepFor(sim, s, 'A meetinghouse')!;
    expect(step.text).toBe('No open ground. Pull something down.');
    expect(step.to.open).toBe('improve');
    expect(improveTiles(sim, s).map((t) => t.key)).toContain((step.to as { key: string }).key);
  });
  it('asks for repairs, and then for the muster', () => {
    const s = rich(town());
    put(s, 'g1', 'meetinghouse'); put(s, 'g3', 'homestead');
    s.stockade = { level: 1, progress: 1 };
    s.companies = [...s.companies, { id: 'c2', name: 'B', captain: 'B', veteran: 0 }];
    expect(goalFor(sim, s)).toEqual({ text: 'Ready. Call the muster.', to: { open: 'muster' } });
    s.plots.find((p) => p.id === 'g1')!.building!.damaged = true;
    expect(goalFor(sim, s, repairCost)).toEqual({ text: 'Repair the meetinghouse.', to: { open: 'improve', key: 'g1' } });
  });
  it('never mentions dragging or staked ground', () => {
    const s = town();
    expect(goalFor(sim, s).text).not.toMatch(/drag|staked/i);
    s.phase = 'won';
    expect(goalFor(sim, s).to).toEqual({ open: 'build' });
  });
});
