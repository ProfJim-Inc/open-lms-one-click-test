'use client';

import { styled } from '@mui/material/styles';
import { createIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';

const SIZE = 14;
const NewTabIcon = createIcon('newTab', 'M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9');

const Name = styled('span')({ paddingRight: SIZE + 6 });

/** Sits in the room after the name and takes none of its own, so it never wraps to a line alone. */
const Mark = styled('span')(({ theme }) => ({
  display: 'inline-block',
  width: SIZE,
  marginLeft: -SIZE,
  color: theme.maker.text.secondary,
  verticalAlign: '-1px',
  '& > svg': { display: 'block' },
}));

/** The name of something that opens in a new tab, with the icon for it. The link says it in words. */
export const NewTabName = ({ name }: { name: string }): JSX.Element => (
  <>
    <Name>{name}</Name>
    <Mark>
      <NewTabIcon size={SIZE} strokeWidth={2} />
    </Mark>
  </>
);
