'use client';

import { styled } from '@mui/material/styles';
import { PHONE_CONTENT } from '../../../../_list/styles';
import { WideRows } from '../../sign-in/_screen/styles';

/** One small menu ends each row, so it stays beside the text on a phone too. */
export const ToolRows = styled(WideRows)({
  [PHONE_CONTENT]: { gridTemplateColumns: 'minmax(0, 1fr) auto' },
});

export const Privacy = styled('fieldset')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.sm,
  minWidth: 0,
  margin: 0,
  padding: 0,
  border: 0,
}));

export const Legend = styled('legend')(({ theme }) => ({
  ...theme.typography.label,
  padding: 0,
  marginBottom: theme.maker.space.xs,
  color: theme.maker.text.primary,
}));

export const Soft = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  color: theme.maker.text.secondary,
}));

/** What a test found: how it went, then what that means. */
export const Findings = styled('ul')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  margin: 0,
  padding: 0,
  listStyle: 'none',
}));

export const Finding = styled('li')(({ theme }) => ({
  ...theme.typography.body,
  display: 'grid',
  justifyItems: 'start',
  gap: theme.maker.space.xxs,
  color: theme.maker.text.primary,
}));
