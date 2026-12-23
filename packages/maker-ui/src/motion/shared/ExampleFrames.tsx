import { styled } from '@mui/material/styles';

/** Responsive grid shared by skeleton and loaded tiles, so the swap never shifts layout. */
export const ExampleGrid = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  width: '100%',
}));

/** A content card matching `SkeletonPresets.Card`: title over body copy. */
export const ExampleCardFrame = styled('article')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(3),
  alignContent: 'start',
  padding: theme.spacing(6),
  background: theme.maker.surface.card,
  border: `${theme.maker.borderWidth.default}px solid ${theme.maker.border.default}`,
  borderRadius: theme.maker.corner.container,
  '& > h4': { ...theme.typography.cardTitle, margin: 0, color: theme.maker.text.primary },
  '& > p': { ...theme.typography.bodySm, margin: 0, color: theme.maker.text.secondary },
}));
