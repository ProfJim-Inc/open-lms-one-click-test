import type { CSSObject, Theme } from '@mui/material/styles';

export const MIN_TOUCH_TARGET = 44;

/** On touch screens, grows a control's hit area to 44px without changing how it is drawn. */
export function touchArea(drawn: number): CSSObject {
  const inset = Math.min(0, (drawn - MIN_TOUCH_TARGET) / 2);
  return {
    position: 'relative',
    '@media (pointer: coarse)': {
      '&::after': { content: '""', position: 'absolute', inset },
    },
  };
}

/**
 * On a phone-wide screen, draws a control at the design system's large height: as tall as a
 * finger needs, where the page's and a dialog's main actions already are.
 */
export function phoneTall(theme: Theme): CSSObject {
  return { [theme.breakpoints.down('sm')]: { height: theme.maker.controlHeight.lg } };
}
