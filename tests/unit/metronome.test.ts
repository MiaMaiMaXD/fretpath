import { describe, expect, it } from 'vitest';
import { accentOf, beatIntervalMs, clampBpm, scheduleClicks } from '@/lib/audio/metronome';

function fakeCtx() {
  const node = () => ({ connect: () => {}, disconnect: () => {}, start: () => {}, stop: () => {}, onended: null });
  const ctx = {
    currentTime: 0,
    destination: {},
    createGain: () => ({ ...node(), gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} } }),
    createOscillator: () => ({ ...node(), type: 'sine', frequency: { value: 0 } }),
  };
  return ctx as unknown as AudioContext;
}

describe('clampBpm', () => {
  it('clamps to 40..208 and rounds', () => {
    expect(clampBpm(10)).toBe(40);
    expect(clampBpm(300)).toBe(208);
    expect(clampBpm(120.4)).toBe(120);
    expect(clampBpm(Number.NaN)).toBe(40);
  });
});

describe('beatIntervalMs', () => {
  it('is 60000 / bpm', () => {
    expect(beatIntervalMs(120)).toBe(500);
    expect(beatIntervalMs(60)).toBe(1000);
  });
});

describe('scheduleClicks', () => {
  it('returns AudioContext-clock times spaced by the beat interval', () => {
    expect(scheduleClicks(fakeCtx(), 120, 1.0, 4)).toEqual([1, 1.5, 2, 2.5]);
  });
  it('returns nothing for count 0', () => {
    expect(scheduleClicks(fakeCtx(), 120, 1.0, 0)).toEqual([]);
  });
});

describe('accentOf', () => {
  it('puts the weight on the first beat of 2/4, 3/4 and 4/4', () => {
    expect([0, 1, 2, 3].map((b) => accentOf(b, 4))).toEqual([2, 0, 0, 0]);
    expect([0, 1, 2, 3].map((b) => accentOf(b, 3))).toEqual([2, 0, 0, 2]);
  });
  it('puts the weight on 1 and 4 of 6/8', () => {
    expect([0, 1, 2, 3, 4, 5].map((b) => accentOf(b, 6))).toEqual([2, 0, 0, 1, 0, 0]);
  });
});
