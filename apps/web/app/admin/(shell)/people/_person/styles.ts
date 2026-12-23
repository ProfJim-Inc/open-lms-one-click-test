'use client';

import { styled } from '@mui/material/styles';
import { ShellLink } from '../../../_ui/parts';

const WRAP = 'anywhere';

export const Stack = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
}));

/** Label and value pairs; side by side on a wide screen, stacked on a phone. */
export const Facts = styled('dl')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: '160px minmax(0, 1fr)',
  gap: `${theme.maker.space.sm}px ${theme.maker.space.md}px`,
  margin: 0,
  minWidth: 0,
  [theme.breakpoints.down('sm')]: {
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: theme.maker.space.xxs,
    '& dd': { marginBottom: theme.maker.space.sm },
  },
}));

export const FactLabel = styled('dt')(({ theme }) => ({
  ...theme.typography.bodySm,
  color: theme.maker.text.secondary,
}));

export const FactValue = styled('dd')(({ theme }) => ({
  ...theme.typography.body,
  margin: 0,
  minWidth: 0,
  color: theme.maker.text.primary,
  overflowWrap: WRAP,
}));

export const Inline = styled('span')(({ theme }) => ({
  display: 'inline-flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xs,
}));

export const Buttons = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.maker.space.xs,
}));

export const Form = styled('form')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  maxWidth: 520,
  minWidth: 0,
}));

export const RoleList = styled('ul')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  margin: 0,
  padding: 0,
  listStyle: 'none',
  minWidth: 0,
}));

export const RoleItem = styled('li')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.xs,
  minWidth: 0,
  paddingBottom: theme.maker.space.md,
  borderBottom: `1px solid ${theme.maker.border.default}`,
  '&:last-of-type': { paddingBottom: 0, borderBottom: 0 },
}));

export const GroupItem = styled(RoleItem)(({ theme }) => ({
  gap: theme.maker.space.xxs,
  justifyItems: 'start',
}));

export const GroupLink = styled(ShellLink)(({ theme }) => ({
  ...theme.typography.label,
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 24,
  color: theme.maker.text.primary,
  textDecoration: 'none',
  overflowWrap: WRAP,
  borderRadius: theme.maker.corner.controlSm,
  '&:hover': { textDecoration: 'underline', textUnderlineOffset: 3 },
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
  '@media (pointer: coarse)': { minHeight: 44 },
}));

export const RoleName = styled('p')(({ theme }) => ({
  ...theme.typography.label,
  margin: 0,
  color: theme.maker.text.primary,
  overflowWrap: WRAP,
}));

export const Small = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  color: theme.maker.text.secondary,
  overflowWrap: WRAP,
}));

export const TeamRoles = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.xs,
  minWidth: 0,
  marginTop: theme.maker.space.md,
  paddingTop: theme.maker.space.md,
  borderTop: `1px solid ${theme.maker.border.default}`,
}));

export const TeamRole = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.xxs,
  minWidth: 0,
}));

export const TeamNames = styled('ul')(({ theme }) => ({
  ...theme.typography.body,
  display: 'grid',
  gap: theme.maker.space.xxs,
  margin: 0,
  padding: 0,
  listStyle: 'none',
  minWidth: 0,
  color: theme.maker.text.primary,
  overflowWrap: WRAP,
}));

// Lines up with the text beside a switch: its 40px track and the 12px gap after it.
/** A reason or a source under a switch's description, and read out as part of it. */
export const SwitchNote = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'block',
  marginTop: theme.maker.space.xs,
  color: theme.maker.text.secondary,
  overflowWrap: WRAP,
}));

export const Title = styled('span')({ overflowWrap: WRAP });
