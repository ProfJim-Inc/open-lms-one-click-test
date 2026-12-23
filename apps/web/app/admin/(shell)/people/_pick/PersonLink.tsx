'use client';

import { styled } from '@mui/material/styles';
import type { JSX } from 'react';
import { ShellLink } from '../../../_ui/parts';
import { personHref } from '../_list/ListResults';

const NameLink = styled(ShellLink)(({ theme }) => ({
  ...theme.typography.label,
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 24,
  color: theme.maker.text.primary,
  textDecoration: 'none',
  overflowWrap: 'anywhere',
  borderRadius: theme.maker.corner.controlSm,
  '&:hover': { textDecoration: 'underline', textUnderlineOffset: 3 },
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
  '@media (pointer: coarse)': { minHeight: 44 },
}));

/** A person's name, which opens their page. */
export function PersonLink({ id, name }: { id: string; name: string }): JSX.Element {
  return <NameLink href={personHref(id)}>{name}</NameLink>;
}
