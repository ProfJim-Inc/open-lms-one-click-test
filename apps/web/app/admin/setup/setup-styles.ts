'use client';

import { styled, type Theme } from '@mui/material/styles';
import { ShellLink } from '../_ui/parts';

export const DESKTOP = '@media (min-width: 860px)';
const PHONE = '@media (max-width: 859.95px) and (min-height: 500px)';
const SIDE = 'max(20px, (100% - 560px) / 2)';

/** Three soft pools of color behind the cards, on the page's own color. */
function pools({ scale, surface }: Theme['maker']): string {
  const pool = (size: string, at: string, color: string, percent: number) =>
    `radial-gradient(${size} at ${at}, color-mix(in srgb, ${color} ${percent}%, transparent), transparent 100%)`;
  return [
    pool('620px 520px', '30% 300px', scale.teal['500'], 17),
    pool('680px 480px', '62% 620px', scale.gold['400'], 17),
    pool('560px 560px', '94% 360px', scale.teal['500'], 15),
    surface.page,
  ].join(', ');
}

export const Page = styled('div')(({ theme: { maker } }) => ({
  display: 'flex',
  flexDirection: 'column',
  minHeight: '100dvh',
  background: `linear-gradient(${maker.surface.page}, ${maker.scale.paper['400']})`,
  color: maker.text.primary,
  overflowWrap: 'anywhere',
  '& a:focus-visible, & [role="alert"]:focus': {
    outline: `3px solid ${maker.border.focused}`,
    outlineOffset: 2,
  },
  '@media (prefers-reduced-motion: reduce)': {
    '&& *, && *::before, && *::after': { animation: 'none', transition: 'none' },
  },
  // On a short screen let the whole page scroll instead of pinning the buttons.
  [PHONE]: { height: '100dvh' },
  [DESKTOP]: { gap: 36, background: pools(maker) },
}));

export const Top = styled('header')({
  display: 'grid',
  gap: 18,
  padding: `20px ${SIDE} 0`,
  // The steps then stand right above the question, and share the middle of the page with it.
  [DESKTOP]: { display: 'contents' },
});

export const Bar = styled('div')(({ theme: { maker } }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  color: maker.text.secondary,
  fontSize: 14,
  [DESKTOP]: { padding: '32px clamp(32px, 4vw, 56px) 0' },
}));

export const HowLong = styled('span')({ display: 'none', [DESKTOP]: { display: 'inline' } });

/** Which step this is: in the corner on a phone, above the question on a wide screen. */
export const Corner = styled('span')({ [DESKTOP]: { display: 'none' } });

export const Eyebrow = styled('small')(({ theme: { maker } }) => ({
  display: 'none',
  fontSize: 12,
  lineHeight: 1,
  fontWeight: 600,
  letterSpacing: '0.14em',
  textAlign: 'center',
  textTransform: 'uppercase',
  color: maker.scale.gold['700'],
  [DESKTOP]: { display: 'block', marginBottom: -24 },
}));

export const Product = styled('span')(({ theme }) => ({
  fontSize: 19,
  fontWeight: 700,
  letterSpacing: '-0.02em',
  color: theme.maker.scale.teal['700'],
  '& img': { display: 'block', height: 24, maxWidth: 200, objectFit: 'contain' },
}));

export const Form = styled('form')({
  display: 'flex',
  flexDirection: 'column',
  flex: '1 0 auto',
  width: '100%',
  minHeight: 0,
  [PHONE]: { flex: 1 },
  [DESKTOP]: {
    flex: 'none',
    maxWidth: 1144,
    margin: '0 auto auto',
    padding: '0 32px 48px',
    '&[data-step="name"]': { maxWidth: 624 },
  },
});

export const Main = styled('main')({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignContent: 'start',
  gap: 24,
  flex: 1,
  padding: `32px ${SIDE} 24px`,
  [PHONE]: { overflowY: 'auto', minHeight: 0 },
  [DESKTOP]: { flex: 'none', padding: 0, gap: 36 },
});

export const Title = styled('h1')(({ theme }) => ({
  margin: 0,
  fontSize: 30,
  lineHeight: 1.12,
  fontWeight: theme.typography.fontWeightMedium,
  textWrap: 'balance',
  letterSpacing: '-0.035em',
  color: theme.maker.scale.teal['700'],
  '&:focus': { outline: 'none' },
  [DESKTOP]: { fontSize: 40, textAlign: 'center' },
}));

export const Field = styled('div')(({ theme: { maker } }) => ({
  minWidth: 0,
  '& input': { fontSize: 16 },
  [DESKTOP]: {
    padding: 28,
    borderRadius: 20,
    border: `1px solid ${maker.scale.teal['100']}`,
    background: `linear-gradient(150deg, ${maker.surface.field}, ${maker.surface.cardFrost})`,
  },
}));

export const Lead = styled('p')(({ theme }) => ({
  ...theme.typography.body,
  color: theme.maker.text.secondary,
  margin: 0,
  [DESKTOP]: { maxWidth: 680, marginInline: 'auto', textAlign: 'center' },
}));

export const Footer = styled('footer')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  gap: theme.maker.space.sm,
  padding: `14px ${SIDE} max(20px, env(safe-area-inset-bottom))`,
  background: theme.maker.surface.card,
  borderTop: `1px solid ${theme.maker.border.default}`,
  '& > button': { minHeight: 52, borderRadius: 14 },
  [DESKTOP]: {
    display: 'flex',
    justifyContent: 'space-between',
    padding: '36px 0 0',
    background: 'none',
    border: 0,
  },
}));

const Action = styled(ShellLink)(({ theme }) => ({
  ...theme.typography.buttonLg,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: 52,
  paddingInline: 22,
  borderRadius: 14,
  textDecoration: 'none',
}));

export const Back = styled(Action)(({ theme: { maker } }) => ({
  background: `linear-gradient(${maker.scale.paper.white}, ${maker.surface.card})`,
  border: `1px solid ${maker.border.bold}`,
  color: maker.text.primary,
  '&:hover': { background: maker.surface.inset },
  '&[aria-disabled]': { opacity: 0.6, cursor: 'default' },
}));

export const Reload = styled('a')(({ theme }) => ({
  ...theme.typography.buttonMd,
  display: 'flex',
  alignItems: 'center',
  width: 'fit-content',
  minHeight: 44,
  color: theme.maker.text.link,
}));

export const Ready = styled('main')({
  display: 'grid',
  alignContent: 'center',
  justifyItems: 'center',
  gap: 16,
  flex: '1 0 auto',
  marginInline: 'auto',
  width: 'min(600px, 100%)',
  padding: '32px 20px',
  textAlign: 'center',
});

export const Tasks = styled('ul')(({ theme: { maker } }) => ({
  display: 'grid',
  width: '100%',
  margin: 0,
  padding: '0 20px',
  textAlign: 'start',
  background: maker.surface.field,
  border: `1px solid ${maker.border.default}`,
  borderRadius: 18,
  '& li': {
    display: 'grid',
    justifyItems: 'start',
    paddingBlock: maker.space.md,
    '&:has(a)': { paddingBottom: 4 },
  },
  '& li + li': { borderTop: `1px solid ${maker.border.default}` },
}));

export const Home = styled(Action)(({ theme: { maker } }) => ({
  width: 'min(360px, 100%)',
  background: maker.surface.action,
  color: maker.text.onAction,
  '&:hover': { background: maker.surface.actionHover },
}));

/** Only a wide screen has room for it beside the word. */
export const Arrow = styled('span')({
  display: 'none',
  [DESKTOP]: { display: 'inline-flex' },
});
