'use client';

import { styled, type CSSObject, type Theme } from '@mui/material/styles';
import { SHORT_SCREEN } from '@open-lms/maker-ui';
import { ActionLink, Card } from '../../../_ui/parts';
import { desk, pictureHeight } from './desk';

const SIDE = 22;
// Of the curriculum itself: beside the details it is narrower than a phone's on some tablets.
const WIDE = '@container curriculum (min-width: 520px)';

const beside = (columns: string): CSSObject => ({
  gridTemplateColumns: columns,
  gridTemplateRows: 'auto 1fr',
  gridTemplateAreas: '"title ." "modules details"',
});

/** Details then curriculum on a phone; from a tablet on its side, curriculum left, details right. */
export const Outline = styled('div')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gridTemplateAreas: '"details" "title" "modules"',
  gap: '18px 24px',
  minWidth: 0,
  [theme.breakpoints.up('md')]: beside('minmax(0, 1fr) clamp(300px, 32%, 340px)'),
  [SHORT_SCREEN]: beside('minmax(0, 1fr) 300px'),
}));

export const Title = styled('h2')(({ theme }) => ({
  ...theme.typography.sectionTitle,
  margin: 0,
  color: theme.maker.scale.teal['700'],
}));

export const Modules = styled('section')({
  containerType: 'inline-size',
  containerName: 'curriculum',
  gridArea: 'modules',
  display: 'grid',
  alignContent: 'start',
  gap: 14,
  minWidth: 0,
});

const line = (theme: Theme): string => `1px solid ${theme.maker.border.default}`;

export const Module = styled(Card)(({ theme }) => ({
  minWidth: 0,
  padding: `18px ${SIDE}px 8px`,
  borderRadius: 20,
  [theme.breakpoints.down('sm')]: { padding: '16px 16px 6px' },
}));

export const Empty = styled(Module)({ paddingBottom: 18 });

export const ModuleHead = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: 10,
  paddingBottom: 10,
  borderBottom: line(theme),
  '& > span:last-of-type': { flex: 'none' },
}));

export const ModuleName = styled('h3')(({ theme }) => ({
  ...theme.typography.h3,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  gap: '2px 10px',
  minWidth: 0,
  margin: 0,
  color: theme.maker.scale.teal['700'],
  fontSize: 18,
  lineHeight: 1.25,
  overflowWrap: 'anywhere',
}));

export const ModulePlace = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  color: theme.maker.scale.gold['700'],
  fontSize: 11.5,
  fontWeight: 600,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
}));

export const Items = styled('ul')(({ theme }) => ({
  margin: 0,
  padding: 0,
  listStyle: 'none',
  '& > li + li': { borderTop: line(theme) },
}));

export const Item = styled('li')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  alignItems: 'center',
  gap: 14,
  padding: '12px 0',
  color: theme.maker.text.secondary,
  [WIDE]: { gridTemplateColumns: 'auto minmax(0, 1fr) auto' },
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

export const ItemLink = styled(ItemName.withComponent('a'))(({ theme }) => ({
  // At least 24px to press, without moving the lines apart.
  justifySelf: 'start',
  padding: '4px 0',
  margin: '-4px 0',
  textDecoration: 'none',
  '&:hover': { color: theme.maker.text.link, textDecoration: 'underline' },
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
}));

export const Soft = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  color: theme.maker.text.secondary,
  overflowWrap: 'anywhere',
}));

/** What kind of item it is: first in the line under the name, or in a column where that has room. */
export const TypeInLine = styled('span')({ [WIDE]: { display: 'none' } });
export const TypeColumn = styled(Soft)({ display: 'none', [WIDE]: { display: 'block' } });

export const Details = styled(Card)({
  gridArea: 'details',
  display: 'flex',
  flexDirection: 'column',
  borderRadius: 20,
});

/** The picture fades into the card, so nothing cuts the card in two. */
export const Cover = styled('img')(({ theme }) => ({
  display: 'block',
  width: '100%',
  aspectRatio: '16 / 10',
  objectFit: 'cover',
  maskImage: 'linear-gradient(#000 58%, transparent)',
  [desk(theme)]: { maxHeight: pictureHeight(theme) },
  [theme.breakpoints.down('md')]: { maxHeight: 240 },
  [SHORT_SCREEN]: { maxHeight: 150 },
}));

export const About = styled('div')({
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  minWidth: 0,
  padding: `10px ${SIDE}px ${SIDE}px`,
  overflowWrap: 'anywhere',
});

export const Name = styled('h2')(({ theme }) => ({
  ...theme.typography.sectionTitle,
  margin: '0 0 6px',
  color: theme.maker.scale.teal['700'],
}));

export const Text = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  fontSize: 14.5,
  lineHeight: 1.45,
  whiteSpace: 'pre-line',
}));

export const Category = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  alignSelf: 'start',
  padding: '4px 12px',
  color: theme.maker.text.onAction,
  background: theme.maker.surface.action,
  borderRadius: 999,
  fontWeight: theme.typography.fontWeightMedium,
}));

export const Rows = styled('dl')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  fontSize: 14.5,
  '& > div': {
    display: 'flex',
    justifyContent: 'space-between',
    gap: 12,
    padding: '11px 0',
    borderTop: line(theme),
  },
  '& dt': { flex: 'none', color: theme.maker.text.secondary },
  '& dd': {
    margin: 0,
    color: theme.maker.text.primary,
    fontWeight: theme.typography.fontWeightMedium,
    textAlign: 'right',
  },
}));

/** Keeps "Edit details" at the foot of the card, however tall the curriculum makes it. */
export const Edit = styled('div')({ marginTop: 'auto', marginBottom: -10 });

const editLook = (theme: Theme): CSSObject => ({
  color: theme.maker.text.link,
  textDecoration: 'none',
  '&:hover': { textDecoration: 'underline' },
});

export const EditLink = styled(ActionLink)(({ theme }) => editLook(theme));

export const EditButton = styled('button')(({ theme }) => ({
  ...theme.typography.buttonMd,
  minHeight: 44,
  padding: 0,
  background: 'none',
  border: 0,
  borderRadius: theme.maker.corner.controlSm,
  cursor: 'pointer',
  ...editLook(theme),
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
}));
