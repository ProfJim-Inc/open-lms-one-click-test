import { styled } from '@mui/material/styles';

// One line, cut with an ellipsis; it shrinks inside a flex row.
export const TruncatedRoot = styled('span')({
  display: 'block',
  flex: '1 1 auto',
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
