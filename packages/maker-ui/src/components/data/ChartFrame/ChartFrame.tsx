import { useId, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { SkeletonGroup } from '../../../motion/Skeleton';
import { EmptyState } from '../EmptyState';
import type { ChartFrameProps } from './ChartFrame.types';
import {
  ChartActions,
  ChartCard,
  ChartDescription,
  ChartHeader,
  ChartHeading,
  ChartPlot,
  ChartTitle,
} from './ChartFrame.styles';
import { defaultChartLabels } from './chartLabels';
import { ChartDataTable, ChartLegend, TableToggle } from './ChartParts';
import { ChartSkeleton } from './ChartSkeleton';

const DEFAULT_HEIGHT = 240;

function plotArea(props: ChartFrameProps, showTable: boolean): ReactNode {
  const height = props.height ?? DEFAULT_HEIGHT;
  if (props.empty) {
    return (
      <ChartPlot data-empty="true" style={{ minHeight: height }}>
        {props.emptyState ?? <EmptyState title="No data for this range" />}
      </ChartPlot>
    );
  }
  if (showTable) {
    return null;
  }
  return (
    <ChartPlot aria-hidden="true" data-chart-plot="" style={{ height }}>
      {props.children}
    </ChartPlot>
  );
}

interface FrameHeaderProps {
  props: ChartFrameProps;
  headingId: string;
  tableId: string;
  showTable: boolean;
  onToggle: () => void;
}

/** Title, description, the caller's actions and the chart/table toggle. */
function FrameHeader({ props, headingId, tableId, showTable, onToggle }: FrameHeaderProps) {
  return (
    <ChartHeader>
      <ChartHeading>
        <ChartTitle id={headingId}>{props.title}</ChartTitle>
        {props.description ? <ChartDescription>{props.description}</ChartDescription> : null}
      </ChartHeading>
      <ChartActions>
        {props.actions}
        {props.empty ? null : (
          <TableToggle
            shown={showTable}
            controls={tableId}
            labels={{ ...defaultChartLabels, ...props.labels }}
            onToggle={onToggle}
          />
        )}
      </ChartActions>
    </ChartHeader>
  );
}

/** Chart card (v14 `.card`): title, legend, plot, empty and loading states, data-table view. */
export function ChartFrame(props: ChartFrameProps): JSX.Element {
  const { title, description, legend, table, loading = false, empty = false } = props;
  const [showTable, setShowTable] = useState(false);
  const headingId = useId();
  const tableId = useId();
  return (
    <SkeletonGroup
      fill
      loading={loading}
      label={title}
      fallback={
        <ChartSkeleton
          height={props.height ?? DEFAULT_HEIGHT}
          described={Boolean(description)}
          className={props.className}
        />
      }
    >
      <ChartCard aria-labelledby={headingId} className={props.className} data-chart-frame="">
        <FrameHeader
          props={props}
          headingId={headingId}
          tableId={tableId}
          showTable={showTable}
          onToggle={() => setShowTable((v) => !v)}
        />
        {legend && legend.length > 1 && !showTable ? <ChartLegend series={legend} /> : null}
        {plotArea(props, showTable)}
        {empty ? null : (
          <ChartDataTable id={tableId} caption={title} table={table} visible={showTable} />
        )}
      </ChartCard>
    </SkeletonGroup>
  );
}
