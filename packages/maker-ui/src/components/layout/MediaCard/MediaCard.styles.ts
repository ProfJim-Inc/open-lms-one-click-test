import { styled } from '@mui/material/styles';

// Cropped a little above the middle, so faces survive.
const INSET = { xs: '8px', md: '14px' } as const;

// Maker's course library card, with a little more air: the picture sits 14px inside a flat card, with an 8px corner.
export const PICTURE = {
  aspectRatio: '16 / 10',
  objectPosition: '50% 25%',
  width: '100%',
  margin: 0,
  borderRadius: '8px',
} as const;

/**
 * Three rows: the picture, the title and the foot. In a grid whose cell gives the card three rows
 * of subgrid, as `MEDIA_CARD_CELL` does, every card in a row has its title and its foot on the same
 * rows, so the hairlines and the bars stand at one height whatever the titles wrap to. Alone, the
 * foot takes the room left.
 */
const THREE_ROWS = {
  display: 'grid',
  gridRow: 'span 3',
  gridTemplateRows: 'subgrid',
  gridAutoRows: 'auto auto 1fr',
  rowGap: 0,
} as const;

/** For the grid cell that holds a card, such as an `li`, to line its rows up with the next card's. */
export const MEDIA_CARD_CELL = THREE_ROWS;

export const CARD = {
  ...THREE_ROWS,
  background: 'none',
  bgcolor: 'background.paper',
  borderRadius: '16px',
} as const;

const SIDES = { xs: '4px', md: '6px' } as const;

// Fills a card stretched by a taller neighbour, so the whole card stays one target.
export const FILL_CARD = {
  ...THREE_ROWS,
  alignItems: 'stretch',
  justifyItems: 'stretch',
  height: '100%',
  padding: INSET,
} as const;

/** The label and the meta line across from each other, then the note and the bar, under a hairline. */
export const CardFoot = styled('span')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.maker.space.xxs,
  margin: `0 ${SIDES.xs} 2px`,
  padding: '14px 0 2px',
  [theme.breakpoints.up('md')]: { marginInline: SIDES.md },
  // The line runs the width of the picture, a little past the words.
  borderTop: `1px solid ${theme.maker.border.default}`,
}));

export const CardRow = styled('span')({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: '2px 12px',
});

export const CardLabel = styled('span')(({ theme }) => ({
  ...theme.typography.eyebrow,
  color: theme.maker.scale.gold['700'],
}));

export const CardName = styled('span')(({ theme }) => ({
  ...theme.typography.cardTitle,
  display: 'block',
  margin: `12px ${SIDES.xs} 16px`,
  [theme.breakpoints.up('md')]: { margin: `18px ${SIDES.md} 16px` },
  color: theme.maker.text.primary,
  overflowWrap: 'anywhere',
}));

export const CardMeta = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'block',
  color: theme.maker.text.secondary,
  overflowWrap: 'anywhere',
}));

// At the very foot, under the words however many lines they take, so a row's bars stand at one height.
export const CardBar = styled('span')(({ theme }) => ({
  display: 'block',
  marginTop: 'auto',
  paddingTop: theme.maker.space.xxs,
}));

// The final admin design's course bar: 4px, teal 300 on paper 500.
export const ProgressTrack = styled('span')(({ theme }) => ({
  display: 'block',
  height: theme.maker.space.xxs,
  overflow: 'hidden',
  // Keeps the bar's room in a card with nothing to show yet, so it lines up with its neighbours.
  '&[data-empty]': { visibility: 'hidden' },
  borderRadius: theme.maker.corner.pill,
  background: theme.maker.additive.designColour.paper500,
  '& > i': {
    display: 'block',
    height: '100%',
    borderRadius: 'inherit',
    background: theme.maker.scale.teal['300'],
  },
}));
