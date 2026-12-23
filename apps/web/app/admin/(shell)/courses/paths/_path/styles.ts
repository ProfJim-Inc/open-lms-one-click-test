'use client';

import { styled, type CSSObject, type Theme } from '@mui/material/styles';
import { SHORT_SCREEN } from '@open-lms/maker-ui';
import { Cover as Picture16x10, Empty, Module } from '../../_outline/outline-styles';

// Steps of the list's own width, as in the modules editor.
const M = '@container path (min-width: 480px)';
const L = '@container path (min-width: 560px)';
const TARGET = 44;

const line = (theme: Theme): string => `1px solid ${theme.maker.border.default}`;

export const TitleRow = styled('div')({
  gridArea: 'title',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  minWidth: 0,
});

export const CourseList = styled('section')({
  gridArea: 'modules',
  containerType: 'inline-size',
  containerName: 'path',
  display: 'grid',
  alignContent: 'start',
  minWidth: 0,
});

/** What came of a change. An empty message takes no room. */
export const Messages = styled('div')({ '& > :not(:empty)': { marginBottom: 14 } });

/** SHORT_SCREEN without its "@media", to join to another query: a second "@media" in one list is dropped. */
const SHORT_QUERY = SHORT_SCREEN.replace(/^@media\s+/, '');

/** Where the details card sits above the courses, or a phone is on its side, a small picture. */
const compact = (theme: Theme): string => `${theme.breakpoints.down('md')}, ${SHORT_QUERY}`;

export const Cover = styled(Picture16x10)(({ theme }) => ({
  [compact(theme)]: { display: 'none' },
}));

export const Head = styled('div')({ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 });

export const Thumb = styled('img')(({ theme }) => ({
  display: 'none',
  flex: 'none',
  width: 64,
  height: 44,
  objectFit: 'cover',
  borderRadius: theme.maker.corner.default,
  [compact(theme)]: { display: 'block' },
}));

export const Named = styled('div')({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '4px 10px',
  minWidth: 0,
  '& > h1': { minWidth: 0, maxWidth: '100%', margin: 0 },
});

export const What = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  color: theme.maker.text.secondary,
}));

/** The top row and what came of the menu. A long name is cut short, as in the row itself. */
export const Top = styled('div')({ minWidth: 0 });

/** Why the path was not deleted. Empty, it takes no room. */
export const Problem = styled('div')(({ theme }) => ({
  '&:not(:empty)': { marginTop: theme.maker.space.sm },
}));

/** The three steps of a path that has no courses yet. */
export const Steps = styled('ol')(({ theme }) => ({
  margin: 0,
  padding: 0,
  listStyle: 'none',
  '& > li': {
    display: 'grid',
    gridTemplateColumns: 'auto minmax(0, 1fr)',
    alignItems: 'start',
    gap: 12,
    padding: '12px 0',
  },
  '& > li + li': { borderTop: line(theme) },
}));

export const StepNumber = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'grid',
  placeItems: 'center',
  width: 26,
  height: 26,
  borderRadius: '50%',
  border: `1px solid ${theme.maker.border.bold}`,
  color: theme.maker.text.secondary,
  fontWeight: 600,
  '[data-now] > &': {
    color: theme.maker.text.onAction,
    background: theme.maker.surface.action,
    borderColor: 'transparent',
  },
}));

export const StepText = styled('div')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'grid',
  justifyItems: 'start',
  gap: 4,
  minWidth: 0,
  paddingTop: 3,
  fontSize: 14.5,
  '[data-now] > & > :first-of-type': { fontWeight: theme.typography.fontWeightMedium },
  '& > button': { marginTop: 6 },
  [theme.breakpoints.down('sm')]: { justifyItems: 'stretch' },
}));

export const ListCard = styled(Module)(({ theme }) => ({
  paddingBlock: 6,
  overflow: 'visible',
  [theme.breakpoints.down('sm')]: { paddingBlock: 6 },
}));
export const EmptyCard = styled(Empty)({ paddingBlock: 6 });

/** It takes focus when the row that had it goes, so it has no outline. */
export const Rows = styled('ol')({
  margin: 0,
  padding: 0,
  listStyle: 'none',
  '&:focus': { outline: 'none' },
});

/** Where a dragged row lands: a line over the row it comes before, or under the last. */
const dropLine = (theme: Theme): CSSObject => {
  const mark = (side: 'top' | 'bottom'): CSSObject => ({
    content: '""',
    position: 'absolute',
    insetInline: 0,
    [side]: -1,
    height: 2,
    borderRadius: 1,
    background: theme.maker.border.focused,
  });
  return {
    position: 'relative',
    '&[data-drop="before"]::before': mark('top'),
    '&[data-drop="after"]::after': mark('bottom'),
  };
};

export const Row = styled('li')(({ theme }) => ({
  ...dropLine(theme),
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: 12,
  minHeight: 68,
  padding: '10px 0',
  '& + &': { borderTop: line(theme) },
  '& > :last-child': { marginRight: -8 },
  '&[data-lifted]': {
    zIndex: 2,
    pointerEvents: 'none',
    background: theme.maker.input.color.dragoverFill,
  },
  [M]: { gridTemplateColumns: 'auto auto minmax(0, 1fr) auto' },
  [L]: { gridTemplateColumns: 'auto auto auto minmax(0, 1fr) auto' },
}));

/** Dragging is for a wide page. The menus do the same at every width, and by keyboard. */
export const Grip = styled('span')(({ theme }) => ({
  display: 'none',
  width: 28,
  height: TARGET,
  marginLeft: -10,
  marginRight: -8,
  color: theme.maker.border.bold,
  cursor: 'grab',
  touchAction: 'none',
  userSelect: 'none',
  '&:hover': { color: theme.maker.text.secondary },
  '&:active': { cursor: 'grabbing' },
  [L]: { display: 'grid', placeItems: 'center' },
}));

export const Place = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  minWidth: 18,
  color: theme.maker.scale.gold['700'],
  fontSize: 13,
  fontWeight: 600,
  textAlign: 'center',
  fontVariantNumeric: 'tabular-nums',
}));

export const Picture = styled('span')(({ theme }) => ({
  display: 'none',
  '& > img': {
    display: 'block',
    width: 64,
    height: 44,
    objectFit: 'cover',
    borderRadius: theme.maker.corner.default,
  },
  [M]: { display: 'block' },
}));
