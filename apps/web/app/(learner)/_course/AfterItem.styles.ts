'use client';

import { styled } from '@mui/material/styles';
import { ShellLink } from '../../admin/_ui/parts';

export const StepsRow = styled('nav')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.maker.space.sm,
  [theme.breakpoints.down('sm')]: { '& > a': { flex: '1 1 0' } },
}));

/** A link in the look of a button: the main one once the item is done. */
export const Step = styled(ShellLink)(({ theme }) => ({
  ...theme.typography.buttonMd,
  boxSizing: 'border-box',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: theme.maker.space.xxs,
  minHeight: 48,
  paddingInline: theme.maker.space.md,
  whiteSpace: 'nowrap',
  textDecoration: 'none',
  color: theme.maker.text.primary,
  border: `1px solid ${theme.maker.border.bold}`,
  borderRadius: theme.maker.corner.controlLg,
  '&:hover': { textDecoration: 'underline' },
  '&[data-main="true"]': {
    color: theme.maker.text.onAction,
    background: theme.maker.surface.action,
    borderColor: theme.maker.surface.action,
  },
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
}));
