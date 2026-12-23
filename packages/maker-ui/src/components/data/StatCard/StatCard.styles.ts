import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { focusRing, quick } from '../../internal';
import { StatCardFrame } from '../../../motion/Skeleton/SkeletonPresets.styles';
import { toneRules } from '../shared/toneRules';

function iconTones(theme: Theme): CSSObject {
  const { status, additive, surface, text } = theme.maker;
  return toneRules({
    teal: { bg: surface.selectedSubtle, fg: text.link },
    success: { bg: status.success.bg, fg: status.success.fg },
    lilac: additive.statTint.lilac,
    warning: { bg: status.warning.bg, fg: status.warning.fg },
  });
}

// v14 `.stat .lab`.
export const StatLabel = styled('span')(({ theme }) => ({
  ...theme.typography.label,
  minWidth: 0,
  color: theme.maker.text.secondary,
}));

// v14 `.stat .si`.
export const StatIcon = styled('span')(({ theme }) => ({
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  width: 32,
  height: 32,
  borderRadius: theme.maker.corner.controlMd,
  '& svg': { width: 16, height: 16 },
  ...iconTones(theme),
}));

export const StatValueRow = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.maker.space.xs,
  minWidth: 0,
}));

// v14 `.stat .val`.
export const StatValue = styled('p')(({ theme }) => ({
  ...theme.typography.statValue,
  margin: 0,
  whiteSpace: 'nowrap',
  color: theme.maker.text.primary,
}));

// v14 `.stat .val small`.
export const StatUnit = styled('small')(({ theme }) => ({
  ...theme.typography.bodySm,
  marginLeft: theme.maker.space.xxs,
  color: theme.maker.text.secondary,
}));

export const StatSpark = styled('div')({
  display: 'flex',
  flex: '0 1 96px',
  height: 32,
  minWidth: 0,
  '& > *': { width: '100%', height: '100%' },
});

// v14 `.stat .note`: wraps rather than clipping, so "of 1,340 learners" stays readable in a narrow card.
export const StatNote = styled('div')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 6,
  minWidth: 0,
  color: theme.maker.text.secondary,
}));

// v14 `.delta`: up ok, flat neutral, down warn.
function deltaTones(theme: Theme): CSSObject {
  const { success, warning, neutral } = theme.maker.status;
  return toneRules({
    positive: { bg: success.bg, fg: success.fg },
    negative: { bg: warning.bg, fg: warning.fg },
    neutral: { bg: neutral.bg, fg: neutral.fg },
  });
}

export const DeltaPill = styled('span')(({ theme }) => ({
  ...theme.typography.micro,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 2,
  height: 20,
  padding: '0 6px',
  borderRadius: theme.maker.corner.controlXs,
  lineHeight: 1,
  letterSpacing: 0.4,
  textTransform: 'none',
  fontVariantNumeric: 'tabular-nums',
  ...deltaTones(theme),
}));

// v14 `button.stat`: a linked card is tighter (16 16 18, 6px gaps); its edge darkens on hover.
export const StatCardLink = styled(StatCardFrame)(({ theme }) => ({
  gap: 6,
  padding: `${theme.maker.space.md}px ${theme.maker.space.md}px 18px`,
  color: 'inherit',
  textDecoration: 'none',
  cursor: 'pointer',
  transition: quick(theme, ['border-color']),
  '&:hover': { borderColor: theme.maker.additive.card.edgeHover },
  '&:focus-visible': focusRing(theme),
}));
