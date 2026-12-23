import { styled } from '@mui/material/styles';
import { visuallyHidden } from '../../internal';

// v14 `.pm-history-page-stepper`: 4px gaps, tabular position at least 40px wide.
export const CompactRoot = styled('nav')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'inline-flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xxs,
  minWidth: 0,
  color: theme.maker.text.primary,
  '&[data-ends="text"]': { display: 'flex', justifyContent: 'space-between', width: '100%' },
}));

export const CompactSteps = styled('span')(({ theme }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: theme.maker.space.xxs,
}));

export const CompactPosition = styled('span')(({ theme }) => ({
  minWidth: theme.maker.controlHeight.md,
  textAlign: 'center',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
}));

export const SpokenPosition = styled('span')(visuallyHidden);
