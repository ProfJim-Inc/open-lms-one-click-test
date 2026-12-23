import MuiCard from '@mui/material/Card';
import { styled } from '@mui/material/styles';

const DANGER = '[data-tone="danger"] &';

// Maker's card, with v14 `.card` padding: 32px, 20 on a phone.
export const CardRoot = styled(MuiCard)(({ theme }) => {
  const { space, status } = theme.maker;
  return {
    minWidth: 0,
    padding: space.xl,
    boxSizing: 'border-box',
    // MUI clips a card; a focus ring at its edge must stay whole.
    overflow: 'visible',
    [theme.breakpoints.down('md')]: { padding: space.md + space.xxs },
    '&[data-tone="danger"]': { borderColor: status.error.border },
  };
}) as typeof MuiCard;

// v14 `.chead`.
export const CardHead = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));

export const CardHeadText = styled('div')({ flex: '1 1 240px', minWidth: 0 });

// v14 `.card h3`: card title 17/500.
export const CardTitle = styled('h2')(({ theme }) => ({
  ...theme.typography.cardTitle,
  margin: 0,
  color: theme.maker.text.primary,
  overflowWrap: 'anywhere',
  [DANGER]: { color: theme.maker.status.error.fg },
}));

// v14 `.card .cs`.
export const CardDescription = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: `${theme.maker.space.xxs}px 0 0`,
  color: theme.maker.text.secondary,
}));

export const CardActions = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xs,
}));

export const CardBody = styled('div')(({ theme }) => ({
  marginTop: theme.maker.space.lg - theme.maker.space.xxs,
  minWidth: 0,
}));
