import { styled } from '@mui/material/styles';
import { AvatarRoot } from '../../data/Avatar/Avatar.styles';
import { visuallyHidden } from '../../internal';

// On teal: the phone bar, or the sidebar's foot (`accountPlacement="rail"`).
const ON_PHONE = '[data-layout="phone"] &, [data-on-rail] &';

export const AccountRoot = styled('span')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));

// Paper on teal in the phone bar and on the rail, teal-50 on paper elsewhere.
export const Avatar = styled(AvatarRoot)(({ theme }) => ({
  [ON_PHONE]: { background: theme.maker.scale.paper['50'] },
}));

export const AccountText = styled('span')({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  textAlign: 'start',
  '&[data-compact="true"]': visuallyHidden,
});

export const AccountName = styled('span')(({ theme }) => ({
  ...theme.typography.label,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  color: theme.maker.text.primary,
  '[data-on-rail] &': { color: theme.maker.additive.shell.onRail },
}));

export const AccountRole = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  color: theme.maker.text.secondary,
  '[data-on-rail] &': { color: theme.maker.rail.label },
}));
