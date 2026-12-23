import type { TypographyStyle } from '@mui/material/styles';
import type { MakerAdditiveTokens, MakerTokens } from './tokens';

/** Type roles the v14 design adds on top of maker-tokens.json (see TOKENS.md). */
export type MakerAdditiveTypeRole = keyof MakerAdditiveTokens['typeRoles'];

type AdditiveTypeSpec = MakerAdditiveTokens['typeRoles'][MakerAdditiveTypeRole];

/** Max-width media query for "below breakpoint `key`", matching MUI's `down()`. */
function below(
  additive: MakerAdditiveTokens,
  key: keyof MakerAdditiveTokens['breakpoints'],
): string {
  return `@media (max-width:${additive.breakpoints[key] - 0.05}px)`;
}

function additiveStyle(
  spec: AdditiveTypeSpec,
  additive: MakerAdditiveTokens,
  fontFamily: string,
): TypographyStyle {
  return {
    fontFamily,
    fontSize: `${spec.fontSize}px`,
    fontWeight: spec.fontWeight,
    lineHeight: spec.lineHeight,
    letterSpacing: `${spec.letterSpacing}px`,
    fontVariantNumeric: spec.fontVariantNumeric,
    [below(additive, spec.compact.below)]: { fontSize: `${spec.compact.fontSize}px` },
  };
}

/** Typography variants for the additive roles (`statValue`). */
export function makerAdditiveTypography(
  additive: MakerAdditiveTokens,
  t: MakerTokens,
): Record<MakerAdditiveTypeRole, TypographyStyle> {
  return { statValue: additiveStyle(additive.typeRoles.statValue, additive, t.fontFamily) };
}
