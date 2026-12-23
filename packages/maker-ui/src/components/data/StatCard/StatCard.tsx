import type { JSX, ReactNode } from 'react';
import { CountUp } from '../../../motion/CountUp';
import { SkeletonGroup, SkeletonPresets } from '../../../motion/Skeleton';
import { StatCardFrame, StatCardTop } from '../../../motion/Skeleton/SkeletonPresets.styles';
import type { StatCardProps } from './StatCard.types';
import {
  StatCardLink,
  StatIcon,
  StatLabel,
  StatNote,
  StatSpark,
  StatUnit,
  StatValue,
  StatValueRow,
} from './StatCard.styles';
import { StatDeltaPill } from './StatDeltaPill';

type ValueProps = Pick<StatCardProps, 'value' | 'unit' | 'format' | 'formatValue' | 'locale'>;

function Value({ value, unit, ...formatting }: ValueProps): JSX.Element {
  return (
    <StatValue data-stat-value="">
      {value === null ? '—' : <CountUp value={value} {...formatting} />}
      {unit ? <StatUnit>{unit}</StatUnit> : null}
    </StatValue>
  );
}

type NoteProps = Pick<StatCardProps, 'delta' | 'note' | 'locale'>;

function Note({ delta, note, locale }: NoteProps): JSX.Element {
  return (
    <StatNote>
      {delta ? <StatDeltaPill delta={delta} locale={locale} /> : null}
      {note}
    </StatNote>
  );
}

function iconTile(icon: ReactNode, tone: StatCardProps['iconTone']): ReactNode {
  return icon ? (
    <StatIcon data-stat-icon="" data-tone={tone ?? 'teal'} aria-hidden="true">
      {icon}
    </StatIcon>
  ) : null;
}

/** Dashboard KPI (v14 `.stat`): label and icon, counted value, toned delta, note. */
export function StatCard(props: StatCardProps): JSX.Element {
  const { label, value, unit, format, formatValue, locale, delta, note, icon, ...more } = props;
  const { iconTone, sparkline, loading = false, href, linkComponent = 'a', ...rest } = more;
  const link = href ? { as: linkComponent, href, 'data-stat-link': '' } : {};
  const Frame = href ? StatCardLink : StatCardFrame;
  return (
    <SkeletonGroup loading={loading} label={label} fallback={<SkeletonPresets.StatCard />}>
      <Frame {...rest} {...link} data-stat-card="loaded">
        <StatCardTop>
          <StatLabel>{label}</StatLabel>
          {iconTile(icon, iconTone)}
        </StatCardTop>
        <StatValueRow>
          <Value
            value={value}
            unit={unit}
            format={format}
            formatValue={formatValue}
            locale={locale}
          />
          {sparkline ? <StatSpark data-stat-spark="">{sparkline}</StatSpark> : null}
        </StatValueRow>
        <Note delta={delta} note={note} locale={locale} />
      </Frame>
    </SkeletonGroup>
  );
}
