import { styled } from '@mui/material/styles';

export const Layout = styled('div')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: '220px minmax(0, 1fr)',
  minHeight: '100vh',
  [theme.breakpoints.down('md')]: { gridTemplateColumns: '1fr' },
}));

export const Side = styled('nav')(({ theme }) => ({
  position: 'sticky',
  top: 0,
  alignSelf: 'start',
  display: 'grid',
  gap: theme.spacing(1),
  padding: theme.spacing(6, 4),
  borderRight: `1px solid ${theme.maker.border.default}`,
  [theme.breakpoints.down('md')]: { position: 'static', borderRight: 0 },
}));

export const NavButton = styled('button')(({ theme }) => ({
  all: 'unset',
  cursor: 'pointer',
  padding: theme.spacing(2, 3),
  borderRadius: theme.maker.corner.default,
  ...theme.typography.label,
  color: theme.maker.text.primary,
  '&:hover': { background: theme.maker.surface.tertiaryHover },
  '&[aria-current="page"], &[aria-pressed="true"]': {
    background: theme.maker.surface.selected,
    color: theme.maker.text.onAction,
  },
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
}));

export const Main = styled('main')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(8),
  alignContent: 'start',
  padding: theme.spacing(6, 8),
  minWidth: 0,
  [theme.breakpoints.down('sm')]: { padding: theme.spacing(4) },
}));

export const Toolbar = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.spacing(2),
}));

export const Toggle = styled(NavButton)(({ theme }) => ({
  border: `1px solid ${theme.maker.border.bold}`,
}));

export const Section = styled('section')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(4),
}));

export const CardGrid = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(4),
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))',
}));

export const Card = styled('article')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(3),
  alignContent: 'start',
  padding: theme.spacing(6),
  background: theme.maker.surface.overlay,
  border: `1px solid ${theme.maker.border.default}`,
  borderRadius: theme.maker.corner.container,
  minWidth: 0,
}));

// Block wrapper so inline components keep their natural width inside the grid card.
export const Stage = styled('div')({ minWidth: 0 });
