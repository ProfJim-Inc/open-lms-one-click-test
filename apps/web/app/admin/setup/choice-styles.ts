'use client';

import { styled, type Theme, type CSSObject } from '@mui/material/styles';
import { DESKTOP } from './setup-styles';

function stepNumbers(maker: Theme['maker']): CSSObject {
  return {
    '& b': {
      display: 'grid',
      placeItems: 'center',
      width: 26,
      height: 26,
      borderRadius: '50%',
      fontSize: 12,
      fontWeight: 600,
      background: maker.surface.inset,
    },
    '& [data-done] b': { color: maker.text.onAction, background: maker.surface.action },
    '& [aria-current] b': { color: maker.scale.teal['900'], background: maker.scale.gold['400'] },
  };
}

function wideProgress(maker: Theme['maker']): CSSObject {
  return {
    display: 'flex',
    gap: 60,
    justifyContent: 'center',
    marginTop: 'auto',
    '& li, & li:is([data-done], [aria-current])': {
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      height: 'auto',
      background: 'none',
    },
    '& li + li::before': {
      content: '""',
      position: 'absolute',
      right: 'calc(100% + 12px)',
      width: 36,
      height: 1,
      background: maker.scale.stone['300'],
    },
    ...stepNumbers(maker),
    '& span': { fontWeight: 500 },
    '& :is([data-done], [aria-current]) span': { color: maker.text.primary },
    '& li span': {
      position: 'static',
      width: 'auto',
      height: 'auto',
      clipPath: 'none',
      overflow: 'visible',
      fontSize: 14,
    },
  };
}

export const Progress = styled('ol')(({ theme: { maker } }) => ({
  position: 'relative',
  display: 'grid',
  gridTemplateColumns: 'repeat(4, 1fr)',
  gap: 6,
  padding: 0,
  margin: 0,
  listStyle: 'none',
  color: maker.text.secondary,
  '& li': { height: 4, background: maker.border.default, borderRadius: 2 },
  '& li:is([data-done], [aria-current])': { background: maker.surface.action },
  '& b': { display: 'none' },
  '& li span': {
    position: 'absolute',
    clipPath: 'inset(50%)',
    width: 1,
    height: 1,
    overflow: 'hidden',
  },
  [DESKTOP]: wideProgress(maker),
}));

export const Choices = styled('div')({
  display: 'grid',
  gap: 12,
  [DESKTOP]: { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 20 },
});

const wideChoice = (gold: string): CSSObject => ({
  position: 'relative',
  display: 'block',
  padding: '40px 24px',
  borderRadius: 20,
  textAlign: 'center',
  '&:hover': { borderColor: gold },
  '&:has(:checked)': { borderColor: gold, outline: `1px solid ${gold}` },
  // The whole card shows the choice, so its circle is only there for the keyboard.
  '& input': { position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0 },
  '& img': {
    width: '100%',
    height: 'auto',
    aspectRatio: '16 / 9',
    marginBottom: 20,
  },
  '&:has(img)': { padding: '12px 12px 26px' },
});

export const Choice = styled('label')(({ theme: { maker } }) => ({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) 24px',
  alignItems: 'center',
  gap: 16,
  cursor: 'pointer',
  padding: 18,
  borderRadius: 18,
  border: `1px solid ${maker.scale.teal['100']}`,
  background: `linear-gradient(150deg, ${maker.surface.field}, ${maker.surface.cardFrost})`,
  '&:hover': { borderColor: maker.border.bold },
  '&:has(:checked)': {
    borderColor: maker.border.selected,
    outline: `1px solid ${maker.border.selected}`,
  },
  '&:has(:focus-visible)': { outline: `3px solid ${maker.border.focused}`, outlineOffset: 2 },
  '& input': {
    margin: 0,
    width: 24,
    height: 24,
    accentColor: maker.surface.action,
    cursor: 'inherit',
  },
  '&:has(:disabled)': { cursor: 'progress' },
  '&:has(img)': {
    gridTemplateColumns: '76px minmax(0, 1fr) 24px',
    paddingBlock: 12,
    paddingLeft: 12,
  },
  '& img': {
    display: 'block',
    width: 76,
    height: 76,
    objectFit: 'cover',
    objectPosition: '50% 25%',
    borderRadius: 12,
  },
  [DESKTOP]: wideChoice(maker.scale.gold['600']),
}));

export const Words = styled('span')(({ theme: { maker } }) => ({
  display: 'grid',
  alignContent: 'start',
  gap: 5,
  fontSize: 14.5,
  lineHeight: 1.45,
  color: maker.text.secondary,
  '& strong': { fontWeight: 500, fontSize: 17, color: maker.text.primary },
  '& em': { fontSize: 13, fontStyle: 'normal', fontWeight: 500, color: maker.scale.gold['700'] },
  [DESKTOP]: {
    gap: 12,
    '& strong': { fontSize: 20, lineHeight: 1.3 },
    '& em': {
      position: 'absolute',
      top: 0,
      left: '50%',
      transform: 'translate(-50%, -50%)',
      padding: '6px 12px',
      borderRadius: 999,
      fontSize: 12,
      lineHeight: 1,
      whiteSpace: 'nowrap',
      color: maker.text.onAction,
      background: maker.scale.gold['700'],
    },
  },
}));
