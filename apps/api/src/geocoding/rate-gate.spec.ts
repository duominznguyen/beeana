import { RateGate, RateGateBusyError } from './rate-gate.js';
import { TtlCache } from './ttl-cache.js';

describe('RateGate', () => {
  it('spaces tasks at least one interval apart and refuses when the queue is too long', async () => {
    let clock = 0;
    const waits: number[] = [];
    const gate = new RateGate(1000, 2500, () => clock, async (ms) => {
      waits.push(ms);
    });

    await gate.run(async () => 'a');
    await gate.run(async () => 'b');
    await gate.run(async () => 'c');
    expect(waits).toEqual([1000, 2000]);
    await expect(gate.run(async () => 'd')).rejects.toBeInstanceOf(RateGateBusyError);

    clock = 10_000;
    await gate.run(async () => 'e');
    expect(waits).toEqual([1000, 2000]);
  });
});

describe('TtlCache', () => {
  it('expires entries and drops the least recently used one when full', () => {
    let clock = 0;
    const cache = new TtlCache<number>(100, 2, () => clock);
    cache.set('a', 1);
    cache.set('b', 2);
    expect(cache.get('a')).toBe(1);
    cache.set('c', 3);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);

    clock = 100;
    expect(cache.get('a')).toBeUndefined();
  });
});
