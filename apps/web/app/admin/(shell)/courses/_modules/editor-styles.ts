'use client';

import { styled, type CSSObject, type Theme } from '@mui/material/styles';
import { IconTile, SHORT_SCREEN } from '@open-lms/maker-ui';
import { Card } from '../../../_ui/parts';

// Steps of the editor's own width, as the menu beside it takes a different part of each screen.
const M = '@container modules (min-width: 560px)';
const L = '@container modules (min-width: 720px)';
const TARGET = 44;

const line = (theme: Theme): string => `1px solid ${theme.maker.border.default}`;
const focusRing = (theme: Theme): CSSObject => ({
  outline: `2px solid ${theme.maker.border.focused}`,
  outlineOffset: 2,
});

export const Editor = styled('section')({
  containerType: 'inline-size',
  containerName: 'modules',
  display: 'grid',
  gap: 14,
  minWidth: 0,
});

export const Modules = styled('ol')({
  display: 'grid',
  gap: 14,
  minWidth: 0,
  margin: 0,
  padding: 0,
  listStyle: 'none',
});

/** Where something that is dragged lands: a line over the row it comes before, or under the last. */
const dropLine = (theme: Theme, gap: number): CSSObject => {
  const mark = (side: 'top' | 'bottom'): CSSObject => ({
    content: '""',
    position: 'absolute',
    insetInline: 0,
    [side]: -gap,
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

const lifted = (theme: Theme): CSSObject => ({
  '&[data-lifted]': {
    zIndex: 2,
    pointerEvents: 'none',
    background: theme.maker.input.color.dragoverFill,
  },
});

export const Module = styled('li')(({ theme }) => ({
  ...dropLine(theme, 8),
  minWidth: 0,
}));

export const ModuleCard = styled(Card)(({ theme }) => ({
  ...lifted(theme),
  display: 'grid',
  minWidth: 0,
  padding: '10px 16px 14px',
  borderRadius: 20,
  overflow: 'visible',
  [M]: { padding: '14px 22px 10px' },
}));

export const Head = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  gridTemplateAreas: '"place menu" "name name"',
  alignItems: 'center',
  columnGap: 10,
  paddingBottom: 8,
  '& > :last-child': { gridArea: 'menu', marginRight: -8 },
  [M]: {
    gridTemplateColumns: 'auto minmax(0, 1fr) auto auto',
    gridTemplateAreas: '"place name add menu"',
  },
  [L]: {
    gridTemplateColumns: 'auto auto minmax(0, 1fr) auto auto',
    gridTemplateAreas: '"grip place name add menu"',
  },
});

export const Place = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  gridArea: 'place',
  color: theme.maker.scale.gold['700'],
  fontSize: 11.5,
  fontWeight: 600,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  whiteSpace: 'nowrap',
}));

/**
 * The name reads as a heading, and is a field. On a phone it has a row of its own, and the line
 * under it ends the head. Beside the buttons the head has its own line, so this one waits for the
 * pointer.
 */
export const NameField = styled('input')(({ theme }) => ({
  ...theme.typography.h3,
  gridArea: 'name',
  width: '100%',
  minWidth: 0,
  height: TARGET,
  padding: '0 2px',
  color: theme.maker.scale.teal['700'],
  background: 'transparent',
  border: 0,
  borderBottom: `1px solid ${theme.maker.border.bold}`,
  borderRadius: 0,
  fontSize: 19,
  textOverflow: 'ellipsis',
  [M]: { borderBottomColor: 'transparent' },
  '&:hover': { borderBottomColor: theme.maker.border.focused },
  '&:focus-visible': { ...focusRing(theme), borderRadius: theme.maker.corner.controlSm },
}));

/** "Add item" sits in the head where that has room, and under the items on a phone. */
export const HeadAdd = styled('div')({
  gridArea: 'add',
  display: 'none',
  [M]: { display: 'block' },
});
export const FootAdd = styled('div')({
  display: 'grid',
  paddingTop: 10,
  [M]: { display: 'none' },
});

/** Dragging is for a wide page. The menus do the same at every width, and by keyboard. */
export const Grip = styled('span')(({ theme }) => ({
  display: 'none',
  width: 28,
  height: TARGET,
  marginLeft: -10,
  color: theme.maker.border.bold,
  cursor: 'grab',
  touchAction: 'none',
  userSelect: 'none',
  '&[data-of="module"]': { gridArea: 'grip' },
  '&:hover': { color: theme.maker.text.secondary },
  '&:active': { cursor: 'grabbing' },
  [L]: { display: 'grid', placeItems: 'center' },
}));

export const Items = styled('ul')(({ theme }) => ({
  margin: 0,
  padding: 0,
  listStyle: 'none',
  // Where the name has a row of its own, its line is there already.
  '& > li + li': { borderTop: line(theme) },
  [M]: { '& > li': { borderTop: line(theme) } },
}));

export const Item = styled('li')(({ theme }) => ({
  ...dropLine(theme, 1),
  ...lifted(theme),
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: 12,
  minHeight: 64,
  padding: '10px 0',
  '& > :last-child': { marginRight: -8 },
  [M]: { gridTemplateColumns: 'auto minmax(0, 1fr) auto auto' },
  [L]: { gridTemplateColumns: 'auto auto minmax(0, 1fr) auto auto' },
}));

/** A plain line icon, as in the course's own curriculum. */
export const ItemIcon = styled('span')(({ theme }) => ({
  display: 'grid',
  color: theme.maker.text.secondary,
}));

export const ItemText = styled('div')({ display: 'grid', gap: 2, minWidth: 0 });

export const ItemName = styled('span')(({ theme }) => ({
  ...theme.typography.body1,
  color: theme.maker.text.primary,
  fontSize: 15.5,
  fontWeight: theme.typography.fontWeightMedium,
  lineHeight: 1.3,
  overflowWrap: 'anywhere',
}));

export const Soft = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  color: theme.maker.text.secondary,
  overflowWrap: 'anywhere',
}));

/** On a phone the type leads the line under the name; from a tablet it has a column. */
export const TypeInLine = styled('span')({ [M]: { display: 'none' } });
export const TypeColumn = styled(Soft)({ display: 'none', [M]: { display: 'block' } });

export const Empty = styled('div')(({ theme }) => ({
  display: 'grid',
  justifyItems: 'center',
  gap: theme.maker.space.xs,
  margin: '6px 0 4px',
  padding: '28px 20px',
  border: `1.5px dashed ${theme.maker.border.bold}`,
  borderRadius: theme.maker.corner.container,
  textAlign: 'center',
  '&[data-drop]': {
    borderColor: theme.maker.border.focused,
    background: theme.maker.input.color.dragoverFill,
  },
  '& > button': { marginTop: theme.maker.space.xs },
  [SHORT_SCREEN]: { paddingBlock: theme.maker.space.md },
}));

export const EmptyIcon = styled(IconTile)({ borderRadius: '50%' });

export const EmptyTitle = styled('b')(({ theme }) => ({ ...theme.typography.label }));

export const Foot = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.sm,
}));
