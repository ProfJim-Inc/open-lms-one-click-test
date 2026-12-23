import { describe, expect, it } from 'vitest';
import { createMakerTheme } from '../createMakerTheme';
import { makerAdditiveTokens } from '../tokens';

describe('statValue type role', () => {
  const theme = createMakerTheme();

  it('is a theme typography variant at the v14 stat size', () => {
    expect(theme.typography.statValue).toMatchObject({
      fontSize: '28px',
      fontWeight: 500,
      lineHeight: 1.15,
      letterSpacing: '-0.6px',
      fontVariantNumeric: 'tabular-nums',
    });
  });

  it('drops to 24px below the md breakpoint', () => {
    const query = theme.breakpoints.down('md');
    expect(theme.typography.statValue).toMatchObject({ [query]: { fontSize: '24px' } });
  });

  it('is exposed as an additive token', () => {
    expect(theme.maker.additive.typeRoles.statValue).toEqual(
      makerAdditiveTokens.typeRoles.statValue,
    );
  });
});
