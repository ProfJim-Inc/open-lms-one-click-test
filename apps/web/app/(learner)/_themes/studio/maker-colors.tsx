'use client';

import { ThemeProvider, type ThemeOptions } from '@mui/material/styles';
import { createMakerTheme, makerAdditiveTokens as extra } from '@open-lms/maker-ui';
import type { JSX, ReactNode } from 'react';

const WHITE = '#ffffff';
const SOFT = 'rgb(255 255 255 / 82%)';
const NIGHT = '#1a1817';
const GLASS = 'rgb(255 255 255 / 12%)';
const LINE = 'rgb(255 255 255 / 30%)';
// The organisation's button color, when it has one: see `learnerStyle`.
const SOLID = `var(--solid, ${WHITE})`;
const ON_SOLID = `var(--on-solid, ${NIGHT})`;
const PRESSED = `color-mix(in srgb, ${SOLID} 80%, transparent)`;
const CLEAR = 'transparent';
const TITLE = { fontSize: 30, fontWeight: 300, lineHeight: 1.2, letterSpacing: '-0.02em' };

const surface = {
  card: 'rgb(12 12 13 / 72%)',
  overlay: '#171719',
  inset: 'rgb(0 0 0 / 42%)',
  muted: GLASS,
  action: SOLID,
  actionPressed: PRESSED,
  actionSecondary: CLEAR,
  tertiaryHover: GLASS,
  tertiaryPressed: LINE,
  disabled: GLASS,
};
// Red does not read under dark text, so a button that takes something away is white here too.
const whole = `linear-gradient(${WHITE}, ${WHITE})`;
const flat = {
  actionDanger: whole,
  actionDangerHover: whole,
  actionDangerPressed: whole,
  actionPrimary: 'none',
  actionPrimaryHover: 'none',
  actionPrimaryPressed: 'none',
  actionSecondary: 'none',
  actionSecondaryHover: `linear-gradient(${GLASS}, ${GLASS})`,
  actionSecondaryPressed: `linear-gradient(${LINE}, ${LINE})`,
};
const noShadow = {
  actionDanger: 'none',
  actionDangerHover: 'none',
  soft: 'none',
  actionPrimary: 'none',
  actionPrimaryHover: 'none',
  actionPrimaryPressed: 'none',
  actionSecondary: 'none',
  actionSecondaryHover: 'none',
  actionSecondaryPressed: 'none',
};
const notice = { bg: 'rgb(0 0 0 / 42%)', bar: WHITE };

/** The shared parts read Maker's tokens. These are the same tokens in Studio's dark glass. */
const colors = {
  maker: {
    surface,
    gradients: flat,
    shadows: noShadow,
    text: { primary: WHITE, secondary: SOFT, onAction: ON_SOLID, disabled: SOFT },
    border: { default: LINE, bold: WHITE, focused: WHITE },
    lozenge: { success: { bg: GLASS, fg: WHITE } },
    scale: {
      teal: { 500: 'rgb(255 255 255 / 88%)', 600: WHITE, 700: WHITE, 800: WHITE },
      ink: { 700: SOFT },
      paper: { 400: 'rgb(255 255 255 / 22%)' },
    },
    additive: {
      notice: { info: notice, neutral: notice, warning: { ...notice, bar: '#E3C98E' } },
      skeleton: { highlight: LINE },
      card: { surface: surface.card, edge: CLEAR, shadow: { outer: 'none' } },
      shell: { ...extra.shell, pageTitleCompact: { fontSize: 28 } },
    },
  },
  typography: { pageTitle: TITLE, sectionTitle: { ...TITLE, fontSize: 22, lineHeight: 1.35 } },
  components: {
    MuiCard: {
      styleOverrides: {
        root: { background: GLASS, borderColor: CLEAR, boxShadow: 'none' },
      },
    },
  },
};

// `ThemeOptions` wants every Maker token; `createMakerTheme` lays these few over the full set.
const theme = createMakerTheme(colors as unknown as ThemeOptions);

export function MakerColors({ children }: { children: ReactNode }): JSX.Element {
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}
