import { useState } from 'react';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { weekday } from './dateModel';
import type { DateRange } from './dateModel';
import { DateRangePicker } from './DateRangePicker';
import type { DateRangePickerProps } from './DateRangePicker.types';
import { defaultDateRangePresets } from './presets';

const card = { maxWidth: 320 } as const;
const today = '2026-11-18';
const term = { start: '2026-09-01', end: '2026-12-18' };
const termPresets = defaultDateRangePresets({ term });
const weekendsOff = (day: string): boolean => [0, 6].includes(weekday(day));

function Demo(props: Partial<DateRangePickerProps>): JSX.Element {
  const [range, setRange] = useState<DateRange | null>(props.defaultValue ?? null);
  return (
    <div style={card}>
      <DateRangePicker
        label="Date range"
        today={today}
        max={today}
        presets={termPresets}
        {...props}
        value={range}
        onChange={setRange}
      />
    </div>
  );
}

export const dateRangePickerExamples: MakerExampleSet = {
  group: 'Pickers',
  component: 'DateRangePicker',
  examples: [
    {
      title: 'Last 30 days',
      render: () => <Demo defaultValue={{ start: '2026-10-20', end: today }} />,
    },
    {
      title: 'Custom range',
      render: () => <Demo defaultValue={{ start: '2026-11-01', end: '2026-11-14' }} />,
    },
    { title: 'Empty', render: () => <Demo hint="Pick a start and an end date." /> },
    {
      title: 'Term limits, weekends off, Sunday first',
      render: () => (
        <Demo min={term.start} isDateDisabled={weekendsOff} weekStartsOn={0} defaultValue={null} />
      ),
    },
    {
      title: 'Spanish',
      render: () => (
        <Demo
          locale="es"
          label="Fechas"
          defaultValue={{ start: '2026-11-01', end: '2026-11-14' }}
        />
      ),
    },
    { title: 'Error', render: () => <Demo error="Pick a range of 90 days or fewer." /> },
    {
      title: 'Disabled',
      render: () => <Demo disabled defaultValue={{ start: '2026-11-12', end: today }} />,
    },
  ],
};
