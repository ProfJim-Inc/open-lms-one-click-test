import { describe, expect, it } from 'vitest';
import { createMakerTheme } from '../createMakerTheme';
import { MAKER_FONT_FAMILY } from '../fonts';
import { makerAdditiveTokens, makerTokens } from '../tokens';

const theme = createMakerTheme();

describe('createMakerTheme palette', () => {
  it.each([
    ['primary.main', theme.palette.primary.main, '#10515A'],
    ['primary.contrastText', theme.palette.primary.contrastText, makerTokens.text.onAction],
    ['secondary.main', theme.palette.secondary.main, makerTokens.gold['700']],
    ['error.main', theme.palette.error.main, makerTokens.status.error.solid],
    ['success.main', theme.palette.success.main, makerTokens.status.success.solid],
    ['warning.main', theme.palette.warning.main, makerTokens.status.warning.solid],
    ['info.main', theme.palette.info.main, makerTokens.status.info.solid],
    ['text.primary', theme.palette.text.primary, '#1A1D1C'],
    ['text.secondary', theme.palette.text.secondary, makerTokens.text.secondary],
    ['background.default', theme.palette.background.default, '#FCF6EC'],
    ['background.paper', theme.palette.background.paper, makerTokens.surface.card],
    ['divider', theme.palette.divider, makerTokens.border.default],
  ])('maps %s', (_name, actual, expected) => {
    expect(actual).toBe(expected);
  });
});

describe('createMakerTheme layout', () => {
  it('uses the default corner as the base radius', () => {
    expect(theme.shape.borderRadius).toBe(8);
  });

  it.each([
    [1, '4px'],
    [2, '8px'],
    [3, '12px'],
    [4, '16px'],
    [6, '24px'],
    [8, '32px'],
  ])('spacing(%i) is %s on the 4px base', (factor, expected) => {
    expect(theme.spacing(factor)).toBe(expected);
  });

  it('takes breakpoints from the additive tokens', () => {
    expect(theme.breakpoints.values).toEqual(makerAdditiveTokens.breakpoints);
  });

  it('fills all 25 shadow levels from the warm set', () => {
    expect(theme.shadows).toHaveLength(25);
    expect(theme.shadows[0]).toBe('none');
    expect(theme.shadows[1]).toBe(makerTokens.shadows.soft);
    expect(theme.shadows[8]).toBe(makerTokens.shadows.overlay);
    expect(theme.shadows[24]).toBe(makerTokens.shadows.overlay);
  });
});

describe('createMakerTheme motion', () => {
  it('uses the quick and open durations', () => {
    expect(theme.transitions.duration.shortest).toBe(150);
    expect(theme.transitions.duration.standard).toBe(250);
    expect(theme.transitions.duration.complex).toBe(520);
  });

  it('uses the standard easing for every curve', () => {
    const { easeInOut, easeOut, easeIn, sharp } = theme.transitions.easing;
    expect(new Set([easeInOut, easeOut, easeIn, sharp])).toEqual(
      new Set([makerTokens.motion.easing.standard]),
    );
  });
});

describe('createMakerTheme typography', () => {
  it('leads with the bundled Inter Variable face, then a self-served Inter, then fallbacks', () => {
    expect(theme.typography.fontFamily).toMatch(/^"Inter Variable", "Inter", /);
    expect(theme.typography.fontFamily).toContain(`"${MAKER_FONT_FAMILY}"`);
    expect(theme.typography.fontFamily).toContain('sans-serif');
  });

  it('gives every type role the same font stack as the theme', () => {
    expect(theme.typography.body.fontFamily).toBe(theme.typography.fontFamily);
    expect(theme.typography.statValue.fontFamily).toBe(theme.typography.fontFamily);
  });

  it('keeps the vendored token stack verbatim', () => {
    expect(makerTokens.fontFamily).toMatch(/^"Inter", /);
  });

  it('exposes every JSON typography role as a variant in px', () => {
    for (const [role, spec] of Object.entries(makerTokens.typography)) {
      const variant = theme.typography[role as keyof typeof makerTokens.typography];
      expect(variant.fontSize).toBe(`${spec.fontSize}px`);
      expect(variant.fontWeight).toBe(spec.fontWeight);
      expect(variant.lineHeight).toBe(spec.lineHeight);
    }
  });

  it('keeps uppercase only where the JSON asks for it', () => {
    expect(theme.typography.eyebrow.textTransform).toBe('uppercase');
    expect(theme.typography.body.textTransform).toBeUndefined();
  });

  it('resolves the Maker variant aliases', () => {
    for (const [alias, role] of Object.entries(makerTokens.typographyVariants)) {
      const aliasKey = alias as keyof typeof makerTokens.typographyVariants;
      const roleKey = role as keyof typeof makerTokens.typography;
      expect(theme.typography[aliasKey]).toEqual(theme.typography[roleKey]);
    }
  });

  it.each([
    ['h1', 'display'],
    ['h2', 'pageTitle'],
    ['body1', 'body'],
    ['body2', 'bodySm'],
    ['button', 'buttonMd'],
    ['overline', 'eyebrow'],
  ] as const)('maps MUI %s onto %s', (muiVariant, role) => {
    expect(theme.typography[muiVariant].fontSize).toBe(
      `${makerTokens.typography[role].fontSize}px`,
    );
  });

  it('keeps button text in sentence case', () => {
    expect(theme.typography.button.textTransform).toBe('none');
  });
});

describe('theme.maker', () => {
  const groups = [
    'surface',
    'text',
    'border',
    'borderWidth',
    'ring',
    'status',
    'ai',
    'corner',
    'space',
    'controlHeight',
    'controlPaddingX',
    'iconSize',
    'shadows',
    'gradients',
    'focusRing',
    'motion',
    'rail',
    'input',
    'chip',
    'ground',
  ] as const;

  it.each(groups)('exposes the raw %s tokens', (group) => {
    expect(theme.maker[group]).toMatchObject(makerTokens[group]);
  });

  it('merges the additive action gradients and shadows into the JSON groups', () => {
    const { actionGradients, actionShadows } = makerAdditiveTokens;
    expect(theme.maker.gradients).toEqual({ ...actionGradients, ...makerTokens.gradients });
    expect(theme.maker.shadows).toEqual({ ...actionShadows, ...makerTokens.shadows });
    expect(theme.maker.gradients.actionDangerPressed).toBe(
      'linear-gradient(180deg, #6E2313 0%, #8A2C18 100%)',
    );
    expect(theme.maker.shadows.actionSecondaryPressed).toBe(
      'inset 0 2px 4px rgba(126, 95, 44, 0.22)',
    );
  });

  it('exposes the lozenge tones', () => {
    expect(theme.maker.lozenge).toEqual(makerAdditiveTokens.lozenge);
    expect(Object.keys(theme.maker.lozenge)).toEqual([
      'neutral',
      'info',
      'success',
      'warning',
      'error',
    ]);
  });

  it('exposes the primitive scales and additive tokens', () => {
    expect(theme.maker.scale.teal).toEqual(makerTokens.teal);
    expect(theme.maker.additive).toEqual(makerAdditiveTokens);
  });

  it('lets callers override palette options without losing tokens', () => {
    const custom = createMakerTheme({ palette: { mode: 'light' } });
    expect(custom.maker.surface.page).toBe(makerTokens.surface.page);
  });
});
