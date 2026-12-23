import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { focusRing, quick, resetButton, touchTarget } from '../../internal';

function track(theme: Theme): CSSObject {
  const { input, controlHeight, corner, border } = theme.maker;
  return {
    ...resetButton,
    position: 'relative',
    flex: 'none',
    width: input.size.toggleWidth,
    height: controlHeight.xs,
    borderRadius: corner.pill,
    background: input.color.toggleOff,
    boxShadow: `inset 0 0 0 1px ${border.bold}`,
    transition: quick(theme, ['background-color']),
    '&:hover': { background: input.color.toggleOffHover },
    '&:focus-visible': focusRing(theme),
  };
}

function thumb(theme: Theme): CSSObject {
  const { input, surface, shadows } = theme.maker;
  const inset = (theme.maker.controlHeight.xs - input.size.rangeThumb) / 2;
  return {
    content: '""',
    position: 'absolute',
    top: inset,
    left: inset,
    width: input.size.rangeThumb,
    height: input.size.rangeThumb,
    borderRadius: '50%',
    background: surface.actionSecondary,
    boxShadow: shadows.soft,
    transition: quick(theme, ['transform']),
  };
}

function onAndOff(theme: Theme): CSSObject {
  const c = theme.maker.input.color;
  const travel = theme.maker.input.size.toggleWidth - theme.maker.controlHeight.xs;
  return {
    '&[aria-checked="true"]': { background: c.toggleOn, boxShadow: 'none' },
    '&[aria-checked="true"]:hover': { background: c.toggleOnHover },
    '&[aria-checked="true"]::before': { transform: `translateX(${travel}px)` },
    '&:disabled': { background: c.disabledFill, cursor: 'default', boxShadow: 'none' },
    '&[aria-checked="true"]:disabled': { background: c.toggleOnDisabled },
    '@media (prefers-reduced-motion: reduce)': {
      transition: 'none',
      '&::before': { transition: 'none' },
    },
  };
}

// v14 `.switch`: 40 x 24 pill, 18px thumb, cream off, teal on.
export const SwitchTrack = styled('button')(({ theme }) => ({
  ...track(theme),
  ...touchTarget(theme.maker.controlHeight.xs),
  '&::before': thumb(theme),
  ...onAndOff(theme),
}));
