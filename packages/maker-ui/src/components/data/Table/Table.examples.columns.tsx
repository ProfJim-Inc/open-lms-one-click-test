import { styled } from '@mui/material/styles';
import { Menu } from '../../overlays/Menu';
import type { MenuEntry } from '../../overlays/Menu';
import { Lozenge } from '../Lozenge';
import { INVOICE_TONE, STATUS_TONE } from './Table.examples.data';
import type { ExampleInvoice, ExampleLearner } from './Table.examples.data';
import type { SortValue, TableColumn } from './Table.types';
import { ArrowRightIcon, CloseIcon, FileIcon } from '../../../icons';

// v14 `.t1` / `.t2`: name over a secondary line.
const Primary = styled('span')({ display: 'block', fontWeight: 500 });
const Secondary = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'block',
  color: theme.maker.text.secondary,
}));

const minutes = new Intl.NumberFormat('en-US');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const LEARNER_COLUMNS: readonly TableColumn<ExampleLearner>[] = [
  {
    key: 'name',
    header: 'Learner',
    sortable: true,
    width: '34%',
    cell: (r) => (
      <>
        <Primary>{r.name}</Primary>
        <Secondary>{r.email}</Secondary>
      </>
    ),
  },
  { key: 'school', header: 'School', sortable: true, cell: (r) => r.school },
  {
    key: 'status',
    header: 'Status',
    sortable: true,
    cell: (r) => <Lozenge tone={STATUS_TONE[r.status]}>{r.status}</Lozenge>,
  },
  {
    key: 'minutes',
    header: 'Minutes',
    align: 'end',
    sortable: true,
    sortFirst: 'descending',
    cell: (r) => (r.minutes === null ? '—' : minutes.format(r.minutes)),
  },
  { key: 'lastSeen', header: 'Last seen', cell: (r) => r.lastSeen },
];

/** Sort values for the local example data. */
export function learnerSortValue(row: ExampleLearner, key: string): SortValue {
  const value = row[key as keyof ExampleLearner];
  return value ?? null;
}

export const INVOICE_COLUMNS: readonly TableColumn<ExampleInvoice>[] = [
  { key: 'id', header: 'Invoice', cell: (r) => r.id.toUpperCase() },
  { key: 'period', header: 'Period', cell: (r) => r.period },
  { key: 'seats', header: 'Seats', align: 'end', cell: (r) => minutes.format(r.seats) },
  { key: 'amount', header: 'Amount', align: 'end', cell: (r) => money.format(r.amount) },
  {
    key: 'status',
    header: 'Status',
    cell: (r) => (
      <Lozenge tone={INVOICE_TONE[r.status]} dot>
        {r.status}
      </Lozenge>
    ),
  },
];

// Example row actions: Open, Rename, then Archive as the danger item.
const ROW_ACTIONS = [
  { id: 'open', label: 'Open', icon: <ArrowRightIcon /> },
  { id: 'rename', label: 'Rename', icon: <FileIcon /> },
  { id: 'archive', label: 'Archive', icon: <CloseIcon />, danger: true },
] as const;

/** Row actions on the overlay Menu; `onChoose` gets the item label and the row. */
export function exampleRowActions<Row extends { name: string }>(
  onChoose: (action: string, row: Row) => void,
) {
  return function RowActions(row: Row) {
    const items: MenuEntry[] = [
      ...ROW_ACTIONS.slice(0, 2).map((item) => ({
        ...item,
        onSelect: () => onChoose(item.label, row),
      })),
      { kind: 'divider', id: 'divider' },
      { ...ROW_ACTIONS[2], onSelect: () => onChoose(ROW_ACTIONS[2].label, row) },
    ];
    return <Menu label={`Actions for ${row.name}`} header={{ title: row.name }} items={items} />;
  };
}
