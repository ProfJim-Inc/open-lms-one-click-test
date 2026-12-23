import { styled } from '@mui/material/styles';
import type { JSX } from 'react';

// v14 `.maker-tooltip`: inverse teal, 10px corner, caption type.
const TooltipBox = styled('div')(({ theme }) => {
  const { surface, text, corner, space, shadows } = theme.maker;
  return {
    ...theme.typography.caption,
    display: 'grid',
    gap: 2,
    maxWidth: 240,
    padding: `${space.xxs}px ${space.xs}px`,
    borderRadius: corner.tooltip,
    background: surface.inverse,
    color: text.onAction,
    boxShadow: shadows.popover,
    pointerEvents: 'none',
  };
});

const TooltipRow = styled('span')({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  fontVariantNumeric: 'tabular-nums',
});

const Swatch = styled('span')(({ theme }) => ({
  width: 8,
  height: 8,
  borderRadius: 2,
  flex: 'none',
  boxShadow: `0 0 0 1px ${theme.maker.border.onDark}`,
}));

interface PayloadItem {
  dataKey?: string | number;
  name?: string | number;
  value?: unknown;
  color?: string;
}

export interface ChartTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: readonly PayloadItem[];
  formatValue: (value: number) => string;
  formatX: (value: string | number) => string;
}

/** Maker tooltip for Recharts `content`: the x label, then one row per series. */
export function ChartTooltip(props: ChartTooltipProps): JSX.Element | null {
  const { active, label, payload, formatValue, formatX } = props;
  if (!active || !payload?.length) {
    return null;
  }
  return (
    <TooltipBox data-chart-tooltip="">
      {label === undefined ? null : <strong>{formatX(label)}</strong>}
      {payload.map((item) => (
        <TooltipRow key={String(item.dataKey)}>
          <Swatch style={{ background: item.color }} />
          {item.name}: {typeof item.value === 'number' ? formatValue(item.value) : '—'}
        </TooltipRow>
      ))}
    </TooltipBox>
  );
}
