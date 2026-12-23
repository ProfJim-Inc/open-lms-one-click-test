import { styled } from '@mui/material/styles';

// v14 `.empty`: centred stack, 40px block padding.
export const EmptyRoot = styled('div')(({ theme }) => ({
  display: 'grid',
  justifyItems: 'center',
  gap: theme.maker.space.xs,
  padding: `40px ${theme.maker.space.md}px`,
  textAlign: 'center',
  minWidth: 0,
}));

export const EmptyIcon = styled('span')(({ theme }) => ({
  display: 'grid',
  placeItems: 'center',
  width: 40,
  height: 40,
  marginBottom: theme.maker.space.xxs,
  borderRadius: theme.maker.corner.controlLg,
  background: theme.maker.surface.inset,
  color: theme.maker.text.secondary,
  '& svg': { width: 20, height: 20 },
}));

export const EmptyTitle = styled('p')(({ theme }) => ({
  ...theme.typography.cardTitle,
  margin: 0,
  color: theme.maker.text.primary,
}));

export const EmptyBody = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  maxWidth: 420,
  color: theme.maker.text.secondary,
}));

export const EmptyAction = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: theme.maker.space.xs,
  marginTop: theme.maker.space.xs,
}));
