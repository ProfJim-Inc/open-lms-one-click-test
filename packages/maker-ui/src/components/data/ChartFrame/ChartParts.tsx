import type { JSX } from 'react';
import { Button } from '../../actions/Button';
import type { ChartLabels } from './chartLabels';
import type { ChartTableData, ColouredSeries } from './ChartFrame.types';
import {
  DataCaption,
  DataTable,
  HiddenTable,
  LegendItem,
  LegendList,
  LegendSwatch,
} from './ChartFrame.styles';

/** Series swatches; the list is decorative text for sighted users and readable for all. */
export function ChartLegend({ series }: { series: readonly ColouredSeries[] }): JSX.Element {
  return (
    <LegendList data-chart-legend="">
      {series.map((s) => (
        <LegendItem key={s.key}>
          <LegendSwatch aria-hidden="true" style={{ background: s.color }} />
          {s.label}
        </LegendItem>
      ))}
    </LegendList>
  );
}

export interface ChartDataTableProps {
  id: string;
  caption: string;
  table: ChartTableData;
  visible: boolean;
}

/** The chart's data as a real table: always read by assistive tech, shown on request. */
export function ChartDataTable({ id, caption, table, visible }: ChartDataTableProps): JSX.Element {
  return (
    <HiddenTable id={id} data-visible={visible}>
      <DataTable>
        <DataCaption>{caption}</DataCaption>
        <thead>
          <tr>
            {table.headers.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, i) =>
                i === 0 ? (
                  <th key={i} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={i}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </DataTable>
    </HiddenTable>
  );
}

export interface TableToggleProps {
  shown: boolean;
  controls: string;
  labels: ChartLabels;
  onToggle: () => void;
}

/** Swaps the plot and the data table; `aria-expanded` follows the table. */
export function TableToggle({ shown, controls, labels, onToggle }: TableToggleProps): JSX.Element {
  return (
    <Button
      variant="tertiary"
      size="sm"
      aria-expanded={shown}
      aria-controls={controls}
      onClick={onToggle}
    >
      {shown ? labels.showChart : labels.showData}
    </Button>
  );
}
