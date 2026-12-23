import { describe, expect, it } from 'vitest';
import { swatchMove, swatchTabStop, toSwatches } from '../swatchKeys';

describe('swatchMove', () => {
  it.each([
    ['ArrowRight', 0, 1],
    ['ArrowRight', 4, 0],
    ['ArrowDown', 2, 3],
    ['ArrowLeft', 0, 4],
    ['ArrowUp', 3, 2],
    ['Home', 3, 0],
    ['End', 1, 4],
    ['Enter', 1, null],
  ])('%s from %i of 5 → %s', (key, from, to) => {
    expect(swatchMove(key, from, 5)).toBe(to);
  });

  it('does nothing in an empty group', () => {
    expect(swatchMove('ArrowRight', 0, 0)).toBeNull();
  });
});

describe('toSwatches and swatchTabStop', () => {
  const swatches = toSwatches(['#fff', { value: '10515a', label: 'Teal' }, 'nope']);

  it('normalises values, names unnamed swatches by hex and drops bad entries', () => {
    expect(swatches).toEqual([
      { value: '#FFFFFF', label: '#FFFFFF' },
      { value: '#10515A', label: 'Teal' },
    ]);
  });

  it('keeps one swatch per colour, the first entry winning', () => {
    expect(toSwatches(['#fff', { value: '#FFFFFF', label: 'White' }, '#000'])).toEqual([
      { value: '#FFFFFF', label: '#FFFFFF' },
      { value: '#000000', label: '#000000' },
    ]);
  });

  it('puts the chosen swatch in the tab order, else the first', () => {
    expect(swatchTabStop(swatches, '#10515a')).toBe(1);
    expect(swatchTabStop(swatches, '#123456')).toBe(0);
  });
});
