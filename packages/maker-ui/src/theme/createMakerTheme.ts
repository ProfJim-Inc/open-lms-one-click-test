import { createTheme } from '@mui/material/styles';
import type { Theme, ThemeOptions } from '@mui/material/styles';
import './augmentation';
import { makerCardComponents } from './cardComponents';
import {
  makerBreakpoints,
  makerShadows,
  makerShape,
  makerSpacing,
  makerTransitions,
} from './layout';
import { withBundledFont } from './fonts';
import { makerThemeTokens } from './makerField';
import { mergeOptions } from './mergeOptions';
import { makerPalette } from './palette';
import { makerAdditiveTokens, makerTokens } from './tokens';
import { makerTypography } from './typography';
import { makerAdditiveTypography } from './additiveTypography';

/** Base MUI options built from the Maker tokens. */
export function makerThemeOptions(): ThemeOptions {
  const t = { ...makerTokens, fontFamily: withBundledFont(makerTokens.fontFamily) };
  return {
    palette: makerPalette(t),
    typography: { ...makerTypography(t), ...makerAdditiveTypography(makerAdditiveTokens, t) },
    shape: makerShape(t),
    spacing: makerSpacing(t),
    shadows: makerShadows(t),
    breakpoints: makerBreakpoints(makerAdditiveTokens),
    transitions: makerTransitions(t),
    maker: makerThemeTokens(t, makerAdditiveTokens),
    components: makerCardComponents(t, makerAdditiveTokens),
  };
}

/**
 * Creates the Maker MUI theme. Overrides are deep-merged into the Maker options before MUI
 * builds the theme, so spacing and breakpoint overrides keep working helpers.
 */
export function createMakerTheme(...overrides: ThemeOptions[]): Theme {
  return createTheme(mergeOptions(makerThemeOptions(), ...overrides));
}
