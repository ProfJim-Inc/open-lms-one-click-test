import { styled } from '@mui/material/styles';

// v14 `.me`: 36px round initials, teal on the selected-subtle fill.
export const AvatarRoot = styled('span')(({ theme }) => {
  const { surface, scale, corner } = theme.maker;
  return {
    display: 'grid',
    placeItems: 'center',
    flex: 'none',
    width: 36,
    height: 36,
    overflow: 'hidden',
    borderRadius: corner.pill,
    background: surface.selectedSubtle,
    color: scale.teal['700'],
    fontSize: 13,
    fontWeight: 600,
    lineHeight: 1,
    '& img': { width: '100%', height: '100%', objectFit: 'cover' },
  };
});
