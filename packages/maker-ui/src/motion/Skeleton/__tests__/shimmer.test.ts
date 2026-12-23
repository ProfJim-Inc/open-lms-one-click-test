import { describe, expect, it } from 'vitest';
import { SHIMMER_TRAVEL, shimmerGradient } from '../shimmer';

const stops = (gradient: string): string[] =>
  gradient
    .replace(/^linear-gradient\(100deg, /, '')
    .replace(/\)$/, '')
    .split(/,\s(?![^(]*\))/);

describe('shimmerGradient', () => {
  const gradient = shimmerGradient('FILL', 'BAND');

  it('starts and ends on the plain fill', () => {
    const all = stops(gradient);
    expect(all[0]).toBe('FILL 0%');
    expect(all.at(-1)).toBe('FILL 100%');
  });

  it('peaks on the highlight once, in the middle', () => {
    const peaks = stops(gradient).filter((stop) => stop.includes('BAND 100%'));
    expect(peaks).toEqual(['color-mix(in srgb, BAND 100%, FILL) 50%']);
  });

  it('eases in and out through in-between shades, mirrored around the peak', () => {
    const all = stops(gradient);
    expect(all).toContain('color-mix(in srgb, BAND 35%, FILL) 40%');
    expect(all).toContain('color-mix(in srgb, BAND 35%, FILL) 60%');
    expect(all).toContain('color-mix(in srgb, BAND 75%, FILL) 46%');
    expect(all).toContain('color-mix(in srgb, BAND 75%, FILL) 54%');
  });

  it('keeps its stops in order', () => {
    const at = stops(gradient).map((stop) => Number(stop.match(/(\d+)%$/)?.[1]));
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
});

describe('shimmer cadence', () => {
  it('rests between passes instead of running back to back', () => {
    expect(SHIMMER_TRAVEL).toBeGreaterThan(0.5);
    expect(SHIMMER_TRAVEL).toBeLessThan(1);
  });
});
