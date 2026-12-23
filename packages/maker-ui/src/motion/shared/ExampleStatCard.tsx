import { styled } from '@mui/material/styles';
import type { JSX } from 'react';
import { CountUp } from '../CountUp/CountUp';
import { StatCardFrame, StatCardTop } from '../Skeleton/SkeletonPresets.styles';

const Label = styled('span')(({ theme }) => ({
  ...theme.typography.label,
  color: theme.maker.text.secondary,
}));

const IconTile = styled('span')(({ theme }) => ({
  flex: 'none',
  width: 32,
  height: 32,
  borderRadius: theme.maker.corner.controlMd,
  background: theme.maker.surface.selectedSubtle,
}));

const Value = styled('p')(({ theme }) => ({
  ...theme.typography.statValue,
  margin: 0,
  color: theme.maker.text.primary,
}));

const Note = styled('p')(({ theme }) => ({
  ...theme.typography.caption,
  margin: 0,
  color: theme.maker.text.secondary,
}));

export interface ExampleStatCardProps {
  label: string;
  value: number;
  note: string;
}

/** A stat card in the v14 anatomy on the shared frame, so it matches the StatCard skeleton. */
export function ExampleStatCard({ label, value, note }: ExampleStatCardProps): JSX.Element {
  return (
    <StatCardFrame data-stat-card="loaded">
      <StatCardTop>
        <Label>{label}</Label>
        <IconTile aria-hidden="true" />
      </StatCardTop>
      <Value>
        <CountUp value={value} locale="en-US" />
      </Value>
      <Note>{note}</Note>
    </StatCardFrame>
  );
}
