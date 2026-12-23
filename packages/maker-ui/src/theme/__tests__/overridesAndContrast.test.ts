import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { createMakerTheme } from '../createMakerTheme';
import { mergeOptions } from '../mergeOptions';
import { makerTokens } from '../tokens';

const channel = (hex: string, i: number): number => {
  const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string): number =>
  0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe('createMakerTheme overrides', () => {
  it('keeps a working spacing helper when spacing is overridden with a number', () => {
    const theme = createMakerTheme({ spacing: 8 });
    expect(theme.spacing(2)).toBe('16px');
  });

  it('builds breakpoint helpers from overridden values', () => {
    const theme = createMakerTheme({
      breakpoints: { values: { xs: 0, sm: 500, md: 800, lg: 1000, xl: 1300 } },
    });
    expect(theme.breakpoints.values.md).toBe(800);
    expect(theme.breakpoints.up('md')).toContain('800');
  });

  it('keeps Maker defaults that an override does not touch', () => {
    const theme = createMakerTheme({ palette: { primary: { main: makerTokens.teal['700'] } } });
    expect(theme.palette.primary.main).toBe(makerTokens.teal['700']);
    expect(theme.palette.secondary.main).toBe(makerTokens.gold['700']);
  });
});

describe('mergeOptions', () => {
  it('merges nested plain objects and replaces arrays and primitives', () => {
    const merged = mergeOptions({ a: { b: 1, c: [1, 2] }, d: 1 }, { a: { c: [3] }, d: 2 });
    expect(merged).toEqual({ a: { b: 1, c: [3] }, d: 2 });
  });

  it('replaces React elements instead of merging their props', () => {
    const first = createElement('svg', { 'data-size': 'small' });
    const second = createElement('span', { children: 'icon' });
    const merged = mergeOptions({ icon: first }, { icon: second });
    expect(merged.icon).toBe(second);
  });

  it('keeps an element-valued default prop intact inside theme components', () => {
    const icon = createElement('span', { children: 'check' });
    const theme = createMakerTheme(
      {
        components: {
          MuiButton: {
            defaultProps: { startIcon: createElement('svg', { 'data-size': 'small' }) },
          },
        },
      },
      { components: { MuiButton: { defaultProps: { startIcon: icon } } } },
    );
    expect(theme.components?.MuiButton?.defaultProps?.startIcon).toBe(icon);
  });

  it('treats keys set to undefined as unset', () => {
    const merged = mergeOptions(
      { spacing: 4, shape: { borderRadius: 8 } },
      { spacing: undefined, shape: { borderRadius: 10 } },
    );
    expect(merged).toEqual({ spacing: 4, shape: { borderRadius: 10 } });
    expect(createMakerTheme({ spacing: undefined }).spacing(4)).toBe('16px');
  });
});

describe('secondary colour contrast (WCAG AA 4.5:1)', () => {
  const theme = createMakerTheme();

  it('contrastText on secondary.main', () => {
    expect(
      contrast(theme.palette.secondary.contrastText, theme.palette.secondary.main),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('secondary.main as text on the page background', () => {
    expect(contrast(theme.palette.secondary.main, makerTokens.surface.page)).toBeGreaterThanOrEqual(
      4.5,
    );
  });
});
