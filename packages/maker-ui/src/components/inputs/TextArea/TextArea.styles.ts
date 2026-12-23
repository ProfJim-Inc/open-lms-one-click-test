import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { fieldSurface, innerInput } from '../../internal/fieldStyles';
import type { TextAreaResize } from './TextArea.types';

/** Clear space above and below the lines. It is part of the textarea's own height. */
const BAND = 12;
/** How far the scrollbar stays from the field's right edge, and how wide it is. */
const BAR_INSET = 4;
const BAR = 6;
/** Between the lines and the scrollbar's room. */
const BAR_GAP = 4;
const FORCED_COLORS = '@media (forced-colors: active)';

// The surface is what resizes, so the grip sits in the field's own corner, below the scrollbar's
// end and clear of it; the textarea stretches to the surface. Not below what the textarea needs.
const RESIZABLE: CSSObject = { resize: 'vertical', overflow: 'hidden', minHeight: 'min-content' };

/** The Maker field surface around a multi-line value; the ring shows while the textarea has focus. */
export const TextAreaBox = styled('div', {
  shouldForwardProp: (prop) => prop !== 'resize',
})<{ resize: TextAreaResize }>(({ theme, resize }) => ({
  ...fieldSurface(theme),
  display: 'flex',
  minWidth: 0,
  ...(resize === 'vertical' ? RESIZABLE : {}),
  // A shadow is not painted in forced colours, so the edge and the focus mark are outlines there.
  [FORCED_COLORS]: {
    outline: '1px solid ButtonBorder',
    outlineOffset: -1,
    '&:focus-within': { outline: '2px solid Highlight' },
  },
}));

// Narrower than the page's bars and on a clear track: the field's own edge frames it.
function innerScrollbar(theme: Theme): CSSObject {
  const { thumb, radius } = theme.maker.additive.scrollbar;
  return {
    // Its room is always kept, so the lines do not re-wrap when the bar first shows.
    scrollbarGutter: 'stable',
    '&::-webkit-scrollbar': { width: BAR, height: BAR },
    '&::-webkit-scrollbar-track': { backgroundColor: 'transparent' },
    '&::-webkit-scrollbar-thumb': { backgroundColor: thumb, borderRadius: radius },
    '@supports not selector(::-webkit-scrollbar)': {
      scrollbarWidth: 'thin',
      scrollbarColor: `${thumb} transparent`,
    },
  };
}

/**
 * The textarea fills the surface and paints none of it. Its clear borders are the space around
 * the lines: text scrolls inside them, so no line or caret touches the field's edge, the
 * scrollbar ends short of the rounded corners, and a height set on the textarea still counts
 * the lines plus 12px above and below.
 */
export const TextAreaInput = styled('textarea')(({ theme }) => ({
  ...innerInput(theme),
  display: 'block',
  width: '100%',
  height: 'auto',
  minHeight: 120,
  boxSizing: 'border-box',
  borderStyle: 'solid',
  borderColor: 'transparent',
  borderWidth: `${BAND}px ${BAR_INSET}px ${BAND}px 0`,
  padding: `0 ${BAR_GAP}px 0 ${theme.maker.input.spacing.paddingX}px`,
  lineHeight: 1.6,
  resize: 'none',
  '&[readonly]': { cursor: 'default' },
  ...innerScrollbar(theme),
  // A clear border is painted in forced colours, so there it takes the colour of the page, and
  // the thumb a colour that is kept.
  [FORCED_COLORS]: {
    borderColor: 'Canvas',
    '&::-webkit-scrollbar-thumb': { backgroundColor: 'CanvasText' },
  },
}));
