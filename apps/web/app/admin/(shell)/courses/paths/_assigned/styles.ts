'use client';

import { styled } from '@mui/material/styles';
import { Head as CourseHead } from '../../_assigned/styles';

/** The button stays on the right of the text, also on a phone. */
export const Head = styled(CourseHead)({
  flexWrap: 'nowrap',
  '& > :first-of-type': { minWidth: 0 },
  '& > button': { flex: 'none' },
});
