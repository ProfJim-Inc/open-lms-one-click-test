import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { focusRing, quick, resetButton } from '../../internal';

// v14 `.cal-head`: previous, month title, next.
export const CalendarHead = styled('div')({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  margin: '2px -4px 4px',
});

export const CalendarTitle = styled('h2')(({ theme }) => ({
  ...theme.typography.label,
  margin: 0,
  color: theme.maker.text.primary,
}));

// v14 `.cal-grid`: seven equal columns, 2px between weeks.
export const CalendarGrid = styled('div')({ display: 'grid', rowGap: 2, minWidth: 0 });

export const CalendarRow = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
});

// v14 `.cal-grid .wd`.
export const Weekday = styled('span')(({ theme }) => ({
  ...theme.typography.micro,
  fontWeight: theme.typography.label.fontWeight,
  textTransform: 'none',
  letterSpacing: 0.4,
  lineHeight: '24px',
  textAlign: 'center',
  color: theme.maker.text.secondary,
}));

function edgeMarks(theme: Theme): CSSObject {
  const { surface, text, corner } = theme.maker;
  const solid = { background: surface.selected, color: text.onAction, fontWeight: 500 };
  const r = corner.controlSm;
  return {
    '&[data-mark="middle"]': { background: surface.selectedSubtle, borderRadius: 0 },
    '&[data-mark="start"]': { ...solid, borderRadius: `${r}px 0 0 ${r}px` },
    '&[data-mark="end"]': { ...solid, borderRadius: `0 ${r}px ${r}px 0` },
    '&[data-mark="single"]': solid,
  };
}

// Hover preview: a pale run that ends on an outlined day (v14 `.hov`, `.hov-end`).
function previewMarks(theme: Theme): CSSObject {
  const { surface, border, corner, text } = theme.maker;
  const r = corner.controlSm;
  return {
    '&[data-preview="true"][data-mark="middle"]': { background: surface.selectedSubtle },
    '&[data-preview-end="true"]': {
      background: surface.selectedSubtle,
      color: text.primary,
      fontWeight: 500,
      boxShadow: `inset 0 0 0 1.5px ${border.selected}`,
    },
    '&[data-preview-end="true"][data-mark="start"]': { borderRadius: `${r}px 0 0 ${r}px` },
    '&[data-preview-end="true"][data-mark="end"]': { borderRadius: `0 ${r}px ${r}px 0` },
  };
}

// v14 `.day`: 34px cell, controlSm corner, tabular digits.
export const DayCell = styled('button')(({ theme }) => {
  const { input, text, border, corner } = theme.maker;
  return {
    ...resetButton,
    ...theme.typography.caption,
    boxSizing: 'border-box',
    width: '100%',
    height: 34,
    display: 'grid',
    placeItems: 'center',
    borderRadius: corner.controlSm,
    color: text.primary,
    fontVariantNumeric: 'tabular-nums',
    transition: quick(theme, ['background-color', 'color']),
    '&:hover': { background: input.color.optionHover },
    // Outside-month days stay clickable, so they need AA: placeholder is Maker's muted AA text.
    '&[data-outside="true"]': { color: text.placeholder },
    '&[aria-current="date"]': { boxShadow: `inset 0 0 0 1px ${border.selected}` },
    ...edgeMarks(theme),
    ...previewMarks(theme),
    '&[aria-disabled="true"]': {
      color: text.disabled,
      opacity: 0.45,
      cursor: 'default',
      background: 'none',
    },
    '&:focus-visible': { ...focusRing(theme), outlineOffset: -2 },
  };
});
