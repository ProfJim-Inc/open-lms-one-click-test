import { styled } from '@mui/material/styles';

// Maker `IconTile`: an 8px-cornered teal-wash square behind a card icon.
export const TileRoot = styled('span')(({ theme }) => {
  const { fill, ink } = theme.maker.additive.card.iconTile;
  return {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    borderRadius: theme.maker.corner.default,
    backgroundColor: fill,
    color: ink,
  };
});
