'use client';

import { styled } from '@mui/material/styles';
import { LineChartCard } from '@open-lms/maker-ui';
import { Card, ShellLink } from '../../../_ui/parts';

const WIDE = '@container page (min-width: 880px)';
const ROOMY = '@container page (min-width: 560px)';
const FADED = { opacity: 0.55 };
// Large on a phone too, yet a narrow one still fits six characters in a card.
const FIGURE_SIZE = 'clamp(32px, 11cqi, 44px)';

export const Eyebrow = styled('span')(({ theme }) => ({
  ...theme.typography.eyebrow,
  display: 'block',
  // The tabs come right under it.
  marginBottom: theme.maker.space.sm,
  color: theme.maker.scale.gold['700'],
}));

/** The page under its heading. The parts inside ask how wide it is, not the window. */
export const Page = styled('div')(({ theme }) => ({
  container: 'page / inline-size',
  display: 'grid',
  // The shell says how far apart the blocks of a page are.
  gap: `var(--maker-page-gap, ${theme.maker.space.xl}px)`,
  minWidth: 0,
}));

/** The figures and the chart under them, as far apart as the page's own blocks. */
export const Learning = styled('section')({ display: 'grid', gap: 'inherit', minWidth: 0 });

export const Figures = styled('dl')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: theme.maker.space.sm,
  margin: 0,
  '&[data-busy="true"]': FADED,
  [ROOMY]: { gap: theme.maker.space.lg },
  [WIDE]: { gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' },
}));

export const FigureCard = styled(Card)(({ theme }) => {
  const { scale, space, border, text } = theme.maker;
  return {
    display: 'flex',
    flexDirection: 'column',
    gap: space.sm,
    padding: space.md,
    color: text.primary,
    [ROOMY]: { padding: space.lg },
    // The design leads with one dark card. It starts one teal darker than drawn, so the gold label
    // has 4.5:1 in its lightest corner.
    '&:first-of-type': {
      borderColor: border.onDark,
      backgroundImage: `linear-gradient(150deg, ${scale.teal['600']} 0%, ${scale.teal['800']} 50%, ${scale.teal['900']} 100%)`,
      color: scale.paper['50'],
      '& > dt': { color: scale.gold['300'] },
      '& > dd': { color: 'inherit' },
    },
  };
});

export const Label = styled('dt')(({ theme }) => ({
  ...theme.typography.eyebrow,
  color: theme.maker.text.secondary,
}));

export const Value = styled('dd')(({ theme }) => ({
  ...theme.typography.statValue,
  margin: 0,
  fontSize: FIGURE_SIZE,
  lineHeight: 1.1,
  fontVariantNumeric: 'tabular-nums',
  // Maker's figure shrinks on a small screen; the design keeps it large.
  [theme.breakpoints.down('md')]: { fontSize: FIGURE_SIZE },
  [ROOMY]: { fontSize: 44 },
}));

export const Note = styled('dd')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  color: theme.maker.text.secondary,
}));

export const CoursesCard = styled(Card)(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.lg,
  padding: theme.maker.space.md + theme.maker.space.xxs,
  [ROOMY]: { padding: theme.maker.space.xl },
}));

export const CardHead = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: theme.maker.space.xs,
}));

export const CardTitle = styled('h2')(({ theme }) => ({
  ...theme.typography.eyebrow,
  margin: 0,
  color: theme.maker.scale.gold['700'],
}));

export const Small = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  color: theme.maker.text.secondary,
}));

export const Bars = styled('ul')(({ theme }) => ({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: theme.maker.space.xs,
  '&[aria-busy="true"]': FADED,
}));

/** A course: its name and count, then its bar and share. On a phone the bar goes under the name. */
export const Bar = styled('li')(({ theme }) => ({
  position: 'relative',
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) 48px',
  alignItems: 'center',
  columnGap: theme.maker.space.md,
  rowGap: theme.maker.space.xs,
  minHeight: 56,
  paddingBlock: theme.maker.space.xs,
  [ROOMY]: { gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr) 48px' },
}));

export const BarText = styled('div')({
  gridColumn: '1 / -1',
  display: 'grid',
  minWidth: 0,
  [ROOMY]: { gridColumn: 'auto' },
});

export const BarLink = styled(ShellLink)(({ theme }) => ({
  ...theme.typography.label,
  justifySelf: 'start',
  color: theme.maker.text.primary,
  textDecoration: 'none',
  overflowWrap: 'anywhere',
  // The whole row opens the course, not only the letters of its name.
  '&::after': { content: '""', position: 'absolute', inset: 0 },
  '&:hover': { textDecoration: 'underline', textUnderlineOffset: 3 },
  '&:focus-visible': { outline: 'none' },
  '&:focus-visible::after': {
    outline: `2px solid ${theme.maker.border.focused}`,
    borderRadius: theme.maker.corner.controlSm,
  },
}));

export const Track = styled('span')(({ theme }) => ({
  display: 'block',
  height: 10,
  overflow: 'hidden',
  borderRadius: theme.maker.corner.pill,
  background: theme.maker.scale.paper['400'],
  '& > span': {
    display: 'block',
    height: '100%',
    borderRadius: 'inherit',
    background: theme.maker.scale.teal['300'],
  },
  '& > span[data-low="true"]': { background: theme.maker.scale.gold['400'] },
}));

export const Share = styled('span')(({ theme }) => ({
  ...theme.typography.label,
  textAlign: 'end',
  fontVariantNumeric: 'tabular-nums',
}));

/** The activity chart, with its name set as the other cards on the page have theirs. */
export const ActivityCard = styled(LineChartCard)(({ theme }) => ({
  // The flat card of the theme, which the chart's own frame does not use.
  '&&': {
    borderRadius: theme.maker.additive.card.corner,
    borderColor: theme.maker.additive.card.edge,
    background: 'transparent',
    backgroundImage: theme.maker.additive.card.surface,
  },
  '& h3': { ...theme.typography.eyebrow, color: theme.maker.scale.gold['700'] },
  '&.is-busy': FADED,
}));
