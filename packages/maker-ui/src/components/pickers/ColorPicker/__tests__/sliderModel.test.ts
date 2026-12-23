import { describe, expect, it } from 'vitest';
import type { Hsv } from '../colorModel';
import { hueAt, hueByKey, hueRail, shadeAt, shadeByKey, shadeFill } from '../sliderModel';

const START: Hsv = { h: 180, s: 0.5, v: 0.5 };

describe('shadeAt and hueAt', () => {
  it.each([
    [0, 0, { s: 0, v: 1 }],
    [1, 1, { s: 1, v: 0 }],
    [0.25, 0.75, { s: 0.25, v: 0.25 }],
    [-0.4, 1.6, { s: 0, v: 0 }],
  ])('area point (%s, %s) → %j', (x, y, out) => {
    expect(shadeAt(START, x, y)).toEqual({ h: 180, ...out });
  });

  it.each([
    [0, 0],
    [0.5, 180],
    [1, 359.9],
    [1.5, 359.9],
    [-1, 0],
  ])('rail point %s → hue %s', (x, h) => {
    expect(hueAt(START, x)).toEqual({ ...START, h });
  });
});

describe('shadeByKey', () => {
  it.each([
    ['ArrowRight', false, { s: 0.52, v: 0.5 }],
    ['ArrowLeft', false, { s: 0.48, v: 0.5 }],
    ['ArrowUp', false, { s: 0.5, v: 0.52 }],
    ['ArrowDown', false, { s: 0.5, v: 0.48 }],
    ['ArrowRight', true, { s: 0.6, v: 0.5 }],
    ['ArrowDown', true, { s: 0.5, v: 0.4 }],
  ])('%s (Shift %s) → %j', (key, shift, out) => {
    const next = shadeByKey(START, key, shift);
    expect(next?.h).toBe(180);
    expect(next?.s).toBeCloseTo(out.s, 9);
    expect(next?.v).toBeCloseTo(out.v, 9);
  });

  it('clamps at the edges', () => {
    expect(shadeByKey({ h: 0, s: 1, v: 0.05 }, 'ArrowRight', true)).toEqual({
      h: 0,
      s: 1,
      v: 0.05,
    });
    expect(shadeByKey({ h: 0, s: 1, v: 0.05 }, 'ArrowDown', true)).toEqual({ h: 0, s: 1, v: 0 });
  });

  it('ignores other keys', () => {
    expect(shadeByKey(START, 'Home', false)).toBeNull();
  });
});

describe('hueByKey', () => {
  it.each([
    ['ArrowRight', false, 184],
    ['ArrowUp', false, 184],
    ['ArrowLeft', false, 176],
    ['ArrowDown', false, 176],
    ['ArrowRight', true, 200],
    ['ArrowLeft', true, 160],
  ])('%s (Shift %s) → %s', (key, shift, h) => {
    expect(hueByKey(START, key, shift)).toEqual({ ...START, h });
  });

  it('wraps round 360 both ways', () => {
    expect(hueByKey({ ...START, h: 358 }, 'ArrowRight', false)?.h).toBe(2);
    expect(hueByKey({ ...START, h: 2 }, 'ArrowLeft', false)?.h).toBe(358);
  });

  it('ignores other keys', () => {
    expect(hueByKey(START, 'Enter', false)).toBeNull();
  });
});

describe('gradients', () => {
  it('paints the rail through every hue, red to red', () => {
    expect(hueRail).toBe(
      'linear-gradient(90deg, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
    );
  });

  it('paints the area white to the pure hue, over black at the bottom', () => {
    expect(shadeFill(240)).toBe(
      'linear-gradient(to top, #000000, transparent), linear-gradient(to right, #FFFFFF, #0000FF)',
    );
  });
});
