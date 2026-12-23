import { styled } from '@mui/material/styles';
import { visuallyHidden } from '../../internal';

export const HiddenStatus = styled('span')(visuallyHidden);

// Loading rows keep the 40px option rhythm so the panel doesn't jump when results land.
export const LoadingList = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: 2,
  padding: theme.maker.input.spacing.popoverPadding,
}));

export const LoadingRow = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  minHeight: theme.maker.input.size.optionHeight,
  padding: `0 ${theme.maker.space.sm}px`,
}));

// v14 `.pm-picker-empty`, with a retry action under the message.
export const ErrorNote = styled('div')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'grid',
  justifyItems: 'center',
  gap: theme.maker.space.xs,
  padding: theme.maker.space.lg,
  textAlign: 'center',
  color: theme.maker.input.color.messageError,
}));

// The footer pager sits on one 32px row inside the panel.
export const FooterPager = styled('div')({
  minWidth: 0,
  '& nav': { rowGap: 4 },
});
