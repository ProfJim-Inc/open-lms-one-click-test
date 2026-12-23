import { styled } from '@mui/material/styles';
import { makerAdditiveTokens, makerTokens } from '../../theme/tokens';

/** Card frame matching the Maker card: paper fill, hairline border, container radius. */
export const PresetCard = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(3),
  alignContent: 'start',
  minWidth: 0,
  padding: theme.spacing(6),
  background: theme.maker.surface.card,
  border: `${theme.maker.borderWidth.default}px solid ${theme.maker.border.default}`,
  borderRadius: theme.maker.corner.container,
}));

export const PresetRow = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(4),
  minWidth: 0,
}));

export const PresetTableRow = styled(PresetRow)(({ theme }) => ({
  padding: theme.spacing(3, 0),
  borderBottom: `${theme.maker.borderWidth.default}px solid ${theme.maker.border.default}`,
}));

export const PresetStack = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(2),
  flex: 1,
  minWidth: 0,
}));

export const PresetBars = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'space-around',
  gap: theme.spacing(2),
  height: 160,
}));

export const PresetBar = styled('div')({
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'center',
  flex: 1,
  height: '100%',
});

const lineBox = ({ fontSize, lineHeight }: { fontSize: number; lineHeight: number }): number =>
  Math.ceil(fontSize * lineHeight);

/** The additive v14 stat number role; its desktop size sets the value row. */
export const STAT_VALUE = makerAdditiveTokens.typeRoles.statValue;

/** v14 stat anatomy: top row (label + 32px icon tile), value, note. Fixed rows: zero shift. */
export const STAT_CARD_ROWS = {
  top: 32,
  value: lineBox(STAT_VALUE),
  note: lineBox(makerTokens.typography.caption),
} as const;

/** Stat card frame shared by the skeleton preset and real stat cards. */
export const StatCardFrame = styled('div')(({ theme }) => ({
  display: 'grid',
  gridTemplateRows: `${STAT_CARD_ROWS.top}px ${STAT_CARD_ROWS.value}px ${STAT_CARD_ROWS.note}px`,
  gap: theme.spacing(2),
  alignItems: 'center',
  minWidth: 0,
  padding: theme.spacing(6),
  background: theme.maker.surface.card,
  border: `${theme.maker.borderWidth.default}px solid ${theme.maker.border.default}`,
  borderRadius: theme.maker.corner.container,
}));

/** Top row of a stat card: label left, icon tile right. */
export const StatCardTop = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.spacing(2),
  minWidth: 0,
}));
