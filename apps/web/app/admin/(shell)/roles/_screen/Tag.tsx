'use client';

import { styled } from '@mui/material/styles';

const HEIGHT = 26;
const PADDING = 10;

/** The design's round tag. Teal for a place in the organisation, plain for everything else. */
export const Tag = styled('span')<{ 'data-tone'?: 'teal' }>(({ theme }) => ({
  ...theme.typography.caption,
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: HEIGHT,
  padding: `0 ${PADDING}px`,
  border: `1px solid ${theme.maker.border.default}`,
  borderRadius: theme.maker.corner.pill,
  background: theme.maker.surface.card,
  color: theme.maker.text.secondary,
  fontWeight: theme.typography.fontWeightMedium,
  '&[data-tone="teal"]': {
    background: theme.maker.scale.teal['50'],
    borderColor: theme.maker.scale.teal['100'],
    color: theme.maker.scale.teal['600'],
  },
}));
