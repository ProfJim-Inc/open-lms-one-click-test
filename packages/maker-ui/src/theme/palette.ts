import type { PaletteOptions } from '@mui/material/styles';
import type { MakerTokens } from './tokens';

type StatusKey = 'info' | 'success' | 'warning' | 'error';

function statusColor(t: MakerTokens, key: StatusKey, dark: string): PaletteOptions['info'] {
  const status = t.status[key];
  return { main: status.solid, light: status.bg, dark, contrastText: status.onSolid };
}

/** Maps Maker colour roles onto the MUI palette. */
export function makerPalette(t: MakerTokens): PaletteOptions {
  return {
    mode: 'light',
    primary: {
      main: t.teal['600'],
      light: t.teal['300'],
      dark: t.teal['700'],
      contrastText: t.text.onAction,
    },
    // gold 700 keeps secondary text and labels at WCAG AA (4.5:1) on paper and with cream text.
    secondary: {
      main: t.gold['700'],
      light: t.gold['200'],
      dark: t.gold['800'],
      contrastText: t.text.onAction,
    },
    error: statusColor(t, 'error', t.error['800']),
    success: statusColor(t, 'success', t.success['700']),
    warning: statusColor(t, 'warning', t.gold['800']),
    info: statusColor(t, 'info', t.teal['700']),
    text: { primary: t.text.primary, secondary: t.text.secondary, disabled: t.text.disabled },
    background: { default: t.surface.page, paper: t.surface.card },
    divider: t.border.default,
    common: { white: t.paper.white, black: t.ink['900'] },
    action: {
      hover: t.surface.tertiaryHover,
      selected: t.surface.selectedSubtle,
      disabled: t.text.disabled,
      disabledBackground: t.surface.disabled,
      focus: t.surface.tertiaryPressed,
    },
  };
}
