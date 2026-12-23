import { describe, expect, it } from 'vitest';
import { MAKER_FONT_FAMILY, makerFontFaces } from '../fonts';
import { makerTokens } from '../tokens';

describe('makerFontFaces', () => {
  const css = makerFontFaces('/fonts');

  it('declares one variable face whose weight range covers every Maker weight', () => {
    expect(css.match(/@font-face/g)).toHaveLength(1);
    expect(css).toContain('font-weight: 100 900;');
    for (const weight of Object.values(makerTokens.fontWeight)) {
      expect(weight).toBeGreaterThanOrEqual(100);
      expect(weight).toBeLessThanOrEqual(900);
    }
  });

  it('loads InterVariable.woff2 from the base url', () => {
    expect(css).toContain('url("/fonts/InterVariable.woff2") format("woff2")');
  });

  it('uses the Inter family by default and swaps on load', () => {
    expect(MAKER_FONT_FAMILY).toBe('Inter');
    expect(css).toContain('font-family: "Inter";');
    expect(css.match(/font-display: swap;/g)).toHaveLength(1);
  });

  it('declares the face under a family the caller names', () => {
    const custom = makerFontFaces('/fonts', 'Brand Sans');
    expect(custom).toContain('font-family: "Brand Sans";');
    expect(custom).not.toContain('font-family: "Inter";');
  });

  it('trims a trailing slash and accepts absolute base urls', () => {
    const cdn = makerFontFaces('https://cdn.example.com/assets/fonts/');
    expect(cdn).toContain('url("https://cdn.example.com/assets/fonts/InterVariable.woff2")');
    expect(cdn).not.toContain('fonts//');
  });
});
