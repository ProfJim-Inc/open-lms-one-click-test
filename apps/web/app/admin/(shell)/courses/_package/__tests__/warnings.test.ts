import { expect, it } from 'vitest';
import { sortWarnings } from '../warnings';

it('sorts what was noticed by who it is for', () => {
  const sorted = sortWarnings([
    'external-url',
    'sequencing-rules-not-enforced',
    'rollup-rules-not-enforced',
    'missing-title',
    'missing-title',
    'toString',
  ]);
  expect(sorted.told).toEqual([expect.stringMatching(/another web site/)]);
  expect(sorted.rules).toBe(true);
  expect(sorted.technical).toEqual(['missing-title', 'toString']);
});

it('says once what several codes mean alike', () => {
  expect(sortWarnings(['launch-on-web', 'href-on-web']).told).toHaveLength(1);
});

it('has nothing to say about a clean package', () => {
  expect(sortWarnings([])).toEqual({ told: [], rules: false, technical: [] });
});
