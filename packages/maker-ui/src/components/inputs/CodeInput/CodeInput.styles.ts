import { styled } from '@mui/material/styles';
import { fieldSurface, visuallyHidden } from '../../internal';

const CARET_WIDTH = 2;

export const CodeRow = styled('div', {
  shouldForwardProp: (prop) => prop !== 'length',
})<{ length: number }>(({ theme, length }) => ({
  display: 'grid',
  gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))`,
  gap: theme.maker.space.xs,
  minWidth: 0,
  position: 'relative',
  '@media (max-width: 360px)': { gap: theme.maker.space.xxs + 2 },
}));

// v14 `.au-otp input`: 48px box, controlMd corner, 20px medium digits, teal caret.
export const CodeBox = styled('input')(({ theme }) => ({
  ...fieldSurface(theme, '&:focus'),
  ...theme.typography.sectionHeader,
  fontSize: 20,
  letterSpacing: 0,
  boxSizing: 'border-box',
  width: '100%',
  minWidth: 0,
  height: theme.maker.controlHeight.lg,
  borderRadius: theme.maker.corner.controlMd,
  border: 0,
  outline: 'none',
  padding: 0,
  textAlign: 'center',
  // The native caret spans the whole box; a short drawn one (digit height) shows in the empty box.
  caretColor: 'transparent',
  '&:focus[data-empty]': {
    backgroundImage: `linear-gradient(${theme.maker.border.focused}, ${theme.maker.border.focused})`,
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'center',
    backgroundSize: `${CARET_WIDTH}px 1.1em`,
    animation: 'makerCodeCaret 1s step-end infinite',
    '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
  },
  '@keyframes makerCodeCaret': { '50%': { backgroundSize: '0 0' } },
  '&:disabled': { cursor: 'not-allowed' },
  // Locked (too many tries, expired): the Maker read-only look (inset fill, quiet edge), not the pale disabled fill.
  '&[data-disabled="true"]': {
    background: theme.maker.surface.inset,
    boxShadow: `inset 0 0 0 1px ${theme.maker.border.default}`,
    color: theme.maker.input.color.disabledText,
  },
  // Busy keeps the rest fill, as a loading Button does; only the digits fade.
  '&[data-busy]': { color: theme.maker.input.color.disabledText, cursor: 'progress' },
}));

// The spinner over the middle of the boxes while busy; no cover, the boxes stay in view.
export const CodeBusy = styled('div')({
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'progress',
});

// The spinner's seat: a round card-coloured chip with the soft shadow, floating over the middle gap.
export const BusyChip = styled('span')(({ theme }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: theme.maker.controlHeight.sm,
  height: theme.maker.controlHeight.sm,
  borderRadius: '50%',
  background: theme.maker.surface.card,
  boxShadow: theme.maker.shadows.soft,
  color: theme.maker.border.focused,
}));

export const BusyLabel = styled('span')(visuallyHidden);
