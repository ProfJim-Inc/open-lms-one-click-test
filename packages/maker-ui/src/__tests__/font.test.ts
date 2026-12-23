import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMakerTheme } from '../theme';
import { MAKER_BUNDLED_FONT_FAMILY } from '../theme/fonts';

const require = createRequire(import.meta.url);
const pkg = JSON.parse(readFileSync(resolve(__dirname, '../../package.json'), 'utf8')) as {
  exports: Record<string, string>;
  dependencies: Record<string, string>;
};
const bundledCss = (): string =>
  readFileSync(require.resolve('@fontsource-variable/inter/index.css'), 'utf8');

describe('font entry', () => {
  it('is exported as @open-lms/maker-ui/font', () => {
    expect(pkg.exports['./font']).toBe('./src/font.ts');
  });

  it('ships the font as a runtime dependency, not a dev one', () => {
    expect(pkg.dependencies['@fontsource-variable/inter']).toBeDefined();
  });

  it('loads without error', async () => {
    await expect(import('../font')).resolves.toBeDefined();
  });
});

describe('bundled Inter face', () => {
  it('declares the family the theme font stack leads with', () => {
    expect(bundledCss()).toContain(`font-family: '${MAKER_BUNDLED_FONT_FAMILY}'`);
    expect(createMakerTheme().typography.fontFamily).toMatch(
      new RegExp(`^"${MAKER_BUNDLED_FONT_FAMILY}", `),
    );
  });

  it('swaps in once loaded and covers every Maker weight', () => {
    const css = bundledCss();
    expect(css).toContain('font-display: swap');
    expect(css).toContain('font-weight: 100 900');
  });
});
