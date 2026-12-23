'use client';

import { styled } from '@mui/material/styles';
import { ShellLink } from './parts';

export const Eyebrow = styled('span')(({ theme }) => ({
  ...theme.typography.eyebrow,
  display: 'block',
  minHeight: '1lh',
  color: theme.maker.scale.gold['700'],
}));

export const Section = styled('section')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
}));

export const SectionHead = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: theme.maker.space.sm,
}));

export const SectionTitle = styled('h2')(({ theme }) => ({
  ...theme.typography.sectionTitle,
  margin: 0,
  color: theme.maker.scale.teal['700'],
}));

export const SeeAll = styled(ShellLink)(({ theme }) => {
  const { space, text, corner, focusRing, border } = theme.maker;
  return {
    ...theme.typography.bodyLg,
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xxs,
    minHeight: 44,
    borderRadius: corner.controlSm,
    color: text.link,
    fontWeight: theme.typography.fontWeightMedium,
    textDecoration: 'none',
    '&:hover': { color: text.linkHover },
    '&:focus-visible': {
      outline: `${focusRing.width}px solid ${border.focused}`,
      outlineOffset: focusRing.offset,
    },
  };
});
