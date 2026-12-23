import { styled } from '@mui/material/styles';
import { focusRing, quick, resetButton } from '../../internal';

// Maker `MuiToggleButtonGroup`: card fill, hairline edge, 4px pad. Its corner is the option's 20
// plus that pad, so one row reads as a pill and options that wrap still sit inside it.
export const ToggleTrack = styled('div')(({ theme }) => {
  const { surface, border, borderWidth, space } = theme.maker;
  return {
    display: 'inline-flex',
    flexWrap: 'wrap',
    gap: space.xxs,
    maxWidth: '100%',
    padding: space.xxs,
    border: `${borderWidth.default}px solid ${border.default}`,
    borderRadius: 24,
    background: surface.card,
  };
});

// Maker `MuiToggleButton`: 16px sides, weight 500, 20 corner; the chosen one is the action fill.
export const ToggleOptionRoot = styled('button')(({ theme }) => {
  const { surface, text, space } = theme.maker;
  return {
    ...resetButton,
    ...theme.typography.bodySm,
    fontWeight: theme.typography.fontWeightMedium,
    // With the pad and edge: 48px, level with a large field beside it.
    minHeight: 38,
    padding: `6px ${space.md}px`,
    borderRadius: 20,
    color: text.secondary,
    whiteSpace: 'nowrap',
    transition: quick(theme, ['background-color', 'color']),
    '&:hover': { background: surface.tertiaryHover },
    '&[aria-pressed="true"]': { background: surface.action, color: text.onAction },
    '&[aria-pressed="true"]:hover': { background: surface.actionHover },
    '&:focus-visible': focusRing(theme),
    // Options sit side by side, so they grow for a finger instead of sharing a wider hit area.
    '@media (pointer: coarse)': { minHeight: 44, minWidth: 44 },
  };
});
