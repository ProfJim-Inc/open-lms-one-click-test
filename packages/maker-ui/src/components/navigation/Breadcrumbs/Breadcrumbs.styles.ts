import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { focusRing, quick, resetButton, touchTarget } from '../../internal';

// Longest a single crumb grows before it truncates.
const CRUMB_MAX = 240;

// v14 `.pm-folder-breadcrumb ol`.
export const CrumbList = styled('ol')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xxs,
  minWidth: 0,
  margin: 0,
  padding: 0,
  listStyle: 'none',
  color: theme.maker.text.secondary,
}));

export const CrumbItem = styled('li')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.xxs,
  minWidth: 0,
  maxWidth: '100%',
}));

export const CrumbSeparator = styled('span')({ display: 'inline-flex', flex: 'none' });

function crumbText(theme: Theme): CSSObject {
  const space = theme.maker.space;
  return {
    display: 'block',
    maxWidth: `min(${CRUMB_MAX}px, 100%)`,
    padding: `${space.xxs}px ${space.xxs + 2}px`,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box',
  };
}

// v14 `.btn.tertiary.sm` crumb: teal ink, tertiary wash on hover.
export const CrumbAction = styled('a')(({ theme }) => {
  const { scale, surface, corner, controlHeight } = theme.maker;
  return {
    ...resetButton,
    ...crumbText(theme),
    ...touchTarget(controlHeight.sm),
    minHeight: controlHeight.sm,
    lineHeight: `${controlHeight.sm - theme.maker.space.xs}px`,
    borderRadius: corner.controlSm,
    color: scale.teal['600'],
    fontWeight: theme.typography.fontWeightMedium,
    textDecoration: 'none',
    transition: quick(theme, ['background-color', 'color']),
    '&:hover': { background: surface.tertiaryHover, color: scale.teal['800'] },
    '&:active': { background: surface.tertiaryPressed },
    '&:focus-visible': focusRing(theme),
  };
});

export const CrumbText = styled('span')(({ theme }) => ({
  ...crumbText(theme),
  '&[aria-current="page"]': {
    color: theme.maker.text.primary,
    fontWeight: theme.typography.fontWeightMedium,
  },
}));
