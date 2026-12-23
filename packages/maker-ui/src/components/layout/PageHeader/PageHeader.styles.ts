import { styled } from '@mui/material/styles';
import { SHORT_SCREEN } from '../../../theme/tokens/additive/breakpoints';
import { phoneAction } from '../../internal';

export const HeaderRoot = styled('div')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.maker.space.md,
  minWidth: 0,
}));

// v14 `.ph`: title block and actions on one row, wrapping actions under the title.
export const HeadRow = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-end',
  justifyContent: 'space-between',
  gap: `${theme.maker.space.md}px ${theme.maker.space.lg}px`,
  minWidth: 0,
}));

export const HeadText = styled('div')({ flex: '1 1 320px', minWidth: 0 });

// v14 `h1`: page title 36/500; 28 on a phone held sideways and below 760, 30 below 560.
export const Title = styled('h1')(({ theme }) => ({
  ...theme.typography.pageTitle,
  margin: 0,
  color: theme.maker.text.primary,
  overflowWrap: 'anywhere',
  textWrap: 'balance',
  [theme.breakpoints.down('md')]: { ...theme.maker.additive.shell.pageTitleCompact },
  [theme.breakpoints.down('sm')]: {
    fontSize: 30,
    lineHeight: '34px',
    letterSpacing: '-0.035em',
  },
  [SHORT_SCREEN]: { ...theme.maker.additive.shell.pageTitleCompact },
}));

// v14 `.subtitle`.
export const Description = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  maxWidth: '62ch',
  margin: `${theme.maker.space.xxs + 2}px 0 0`,
  color: theme.maker.text.secondary,
}));

// v14 `.acts`.
export const Actions = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.sm - 2,
  minWidth: 0,
  // A phone: their own row, the full width; the last one is the main one and takes what is left.
  [theme.breakpoints.down('sm')]: {
    flex: '1 1 100%',
    // `&&`: over the button's own size, whichever of the two styles is added to the page first.
    '&& > button': phoneAction(theme),
    '& > button:last-of-type': { flex: '1 1 auto' },
  },
}));

export const Slot = styled('div')({ minWidth: 0, maxWidth: '100%' });
