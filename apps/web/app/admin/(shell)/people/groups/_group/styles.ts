'use client';

import { styled } from '@mui/material/styles';
import { NarrowOnly, RowItem, WideOnly } from '../../../../_list/styles';

// Members sit inside a card and carry a button, so their table needs more room than a page's
// own list: any narrower and it breaks ordinary emails in two.
const NO_ROOM_FOR_TABLE = '@container page (max-width: 719.95px)';

export const MembersTable = styled(WideOnly)({ [NO_ROOM_FOR_TABLE]: { display: 'none' } });
export const MembersRows = styled(NarrowOnly)({ [NO_ROOM_FOR_TABLE]: { display: 'block' } });

/** A member as a row: the link takes the room the button leaves. */
export const MemberRowItem = styled(RowItem)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  minWidth: 0,
  '& > a': { flex: 1, paddingInline: 0 },
}));

/** Adding someone, set apart from the search of who is already in. */
export const AddBlock = styled('div')(({ theme }) => ({
  minWidth: 0,
  paddingBottom: theme.maker.space.lg,
  marginBottom: theme.maker.space.xs,
  borderBottom: `1px solid ${theme.maker.border.default}`,
}));

/** Under a member's status in the table. */
export const StatusNote = styled('div')(({ theme }) => ({
  ...theme.typography.caption,
  marginTop: theme.maker.space.xxs,
  color: theme.maker.text.secondary,
}));
