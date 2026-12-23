import { styled } from '@mui/material/styles';

// Maker `PanelCard` outer box: 16px round the card and 24px under it.
export const PanelOuter = styled('div')(({ theme }) => ({
  minWidth: 0,
  height: '100%',
  padding: theme.maker.space.md,
  paddingBottom: theme.maker.space.lg,
  boxSizing: 'border-box',
}));

// The same flat surface as the theme's Card.
export const PanelInner = styled('div')(({ theme }) => {
  const { additive, borderWidth } = theme.maker;
  const { card } = additive;
  return {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    boxSizing: 'border-box',
    backgroundImage: card.surface,
    border: `${borderWidth.default}px solid ${card.edge}`,
    borderRadius: card.corner,
    overflow: 'hidden',
  };
});
