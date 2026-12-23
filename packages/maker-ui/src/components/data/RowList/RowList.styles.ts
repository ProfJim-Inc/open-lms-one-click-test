import { styled } from '@mui/material/styles';
import { focusRing, quick, resetButton } from '../../internal';
import { Meter } from '../Meter';
import { toneRules } from '../shared/toneRules';

// v14 `.rows`: a plain list; rows are split by a hairline that hides around the hovered row.
export const ListRoot = styled('ul')({ display: 'grid', margin: 0, padding: 0, listStyle: 'none' });

export const ListItem = styled('li')(({ theme }) => ({
  '& + &': { boxShadow: `0 -1px 0 ${theme.maker.border.default}` },
  '&:hover, &:hover + &': { boxShadow: 'none' },
}));

// v14 `.row`: 12/8 padding bled into the card gutter, 10px corners, hover wash when interactive.
export const Row = styled('div')(({ theme }) => {
  const { space, corner, surface } = theme.maker;
  return {
    ...resetButton,
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    width: `calc(100% + ${space.xs * 2}px)`,
    margin: `0 -${space.xs}px`,
    padding: `${space.sm}px ${space.xs}px`,
    borderRadius: corner.controlMd,
    color: 'inherit',
    textAlign: 'left',
    textDecoration: 'none',
    cursor: 'default',
    '&[data-interactive="true"]': {
      cursor: 'pointer',
      transition: quick(theme, ['background-color']),
      '&:hover': { background: surface.tertiaryHover },
    },
    '&:focus-visible': { ...focusRing(theme), outlineOffset: -2 },
  };
});

export const IconTile = styled('span')(({ theme }) => ({
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  width: 32,
  height: 32,
  borderRadius: theme.maker.corner.controlSm,
  '& svg': { width: theme.maker.iconSize.sm, height: theme.maker.iconSize.sm },
  ...toneRules(theme.maker.lozenge),
}));

// Wraps, so the badge and value drop under a name they no longer fit beside.
export const RowMain = styled('span')(({ theme }) => ({
  display: 'flex',
  flex: '1 1 0',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: `${theme.maker.space.xxs}px ${theme.maker.space.sm}px`,
  minWidth: 0,
}));

export const Text = styled('span')(({ theme }) => ({
  // The name's least width beside a value, in em so it grows with the reader's text size.
  flex: '1 1 min(8em, 100%)',
  minWidth: 0,
  overflowWrap: 'anywhere',
  '& b': { ...theme.typography.label, display: 'block', fontWeight: 500 },
  '& small': { ...theme.typography.caption, display: 'block', color: theme.maker.text.secondary },
}));

export const RowMeter = styled(Meter)(({ theme }) => ({ marginTop: theme.maker.space.xs }));

export const Value = styled('span')(({ theme }) => ({
  ...theme.typography.label,
  flex: 'none',
  minWidth: 32,
  fontWeight: 500,
  textAlign: 'right',
  fontVariantNumeric: 'tabular-nums',
}));

export const Chevron = styled('span')(({ theme }) => ({
  display: 'flex',
  flex: 'none',
  color: theme.maker.text.secondary,
}));
