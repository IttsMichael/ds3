import { describe, it, expect } from 'vitest';
import { softCaps } from './softCaps';
import { lookupTables, weapons } from '../data';

describe('softCaps', () => {
  it('lists the breakpoints of the graphs a scaling stat uses, nothing for stats that do not scale', () => {
    const w = weapons.find((x) => x.id === 6020000)!;
    const inf = w.infusions.Heavy;
    const graph = lookupTables.calcCorrectGraph[String(inf.calcCorrectGraphIds.physical)];
    const caps = softCaps(w, 'Heavy', lookupTables);
    expect(caps.str).toEqual([...new Set(graph.maxVal.slice(1, 4))].sort((a, b) => a - b));
    expect(caps.int).toBeUndefined();
  });
});
