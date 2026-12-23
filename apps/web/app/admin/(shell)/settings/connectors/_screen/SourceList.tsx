'use client';

import { styled } from '@mui/material/styles';
import { Lozenge, Menu, Table, type TableColumn } from '@open-lms/maker-ui';
import { Fragment, useEffect, useState, type JSX } from 'react';
import { timeAgo } from '../../../../_ui/time-ago';
import { Card } from '../../../../_ui/parts';
import { readsText, usedBy } from './copy';
import { Logo } from './logos';
import type { Source } from './sources';

const LOGO_SIZE = 22;
const TILE_SIZE = 36;
const TABLE_MIN_WIDTH = 720;
const WIDE = `@container sources (min-width: ${TABLE_MIN_WIDTH}px)`;

// The table and the cards are both in the page, and its width decides which one is drawn.
const Frame = styled('div')({ container: 'sources / inline-size', minWidth: 0 });
const TableOnly = styled('div')({ display: 'none', [WIDE]: { display: 'block' } });
const CardsOnly = styled('ul')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.sm,
  margin: 0,
  padding: 0,
  listStyle: 'none',
  [WIDE]: { display: 'none' },
}));
const Name = styled('span')(({ theme }) => ({
  ...theme.typography.label,
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));
// White in every theme: the marks are drawn for a white ground.
const Tile = styled('span')(({ theme }) => ({
  display: 'grid',
  flex: 'none',
  placeItems: 'center',
  width: TILE_SIZE,
  height: TILE_SIZE,
  backgroundColor: theme.palette.common.white,
  border: `1px solid ${theme.maker.border.default}`,
  borderRadius: theme.maker.corner.controlSm,
}));
const Body = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.sm,
  padding: theme.maker.space.md,
}));
const Top = styled('div')({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
});
const Facts = styled('dl')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'grid',
  gridTemplateColumns: 'auto 1fr',
  gap: `${theme.maker.space.xs}px ${theme.maker.space.md}px`,
  margin: 0,
  '& dt': { color: theme.maker.text.secondary },
  '& dd': { margin: 0 },
}));

interface RowActions {
  onEdit: (source: Source) => void;
  onRemove: (source: Source) => void;
}

interface SourceListProps extends RowActions {
  sources: readonly Source[];
}

/** Drawn once the page runs in the browser, because only the reader's own clock can say it. */
function LastSync({ at }: { at: string | null }): JSX.Element {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), [at]);
  if (at === null) {
    return <>Never</>;
  }
  return <time dateTime={at}>{now === null ? null : timeAgo(at, now)}</time>;
}

const Status = (): JSX.Element => (
  <Lozenge tone="success" dot>
    Open to learners
  </Lozenge>
);

const SourceName = ({ source }: { source: Source }): JSX.Element => (
  <Name>
    <Tile>
      <Logo source={source} size={LOGO_SIZE} />
    </Tile>
    {source.name}
  </Name>
);

const COLUMNS: readonly TableColumn<Source>[] = [
  {
    key: 'source',
    header: 'Source',
    width: '20%',
    cell: (source) => <SourceName source={source} />,
  },
  { key: 'reads', header: 'Reads', width: '30%', cell: readsText },
  { key: 'used', header: 'Used by', cell: usedBy },
  { key: 'sync', header: 'Last sync', cell: ({ lastSyncedAt }) => <LastSync at={lastSyncedAt} /> },
  { key: 'status', header: 'Status', cell: () => <Status /> },
];
// The card shows the name on its own line.
const FACTS = COLUMNS.slice(1);

function RowMenu({ source, onEdit, onRemove }: RowActions & { source: Source }): JSX.Element {
  return (
    <Menu
      label={`Actions for ${source.name}`}
      items={[
        { id: 'edit', label: 'Edit', onSelect: () => onEdit(source) },
        { id: 'remove', label: 'Remove', danger: true, onSelect: () => onRemove(source) },
      ]}
    />
  );
}

function SourceCard({ source, ...actions }: RowActions & { source: Source }): JSX.Element {
  return (
    <Card>
      <Body>
        <Top>
          <SourceName source={source} />
          <RowMenu source={source} {...actions} />
        </Top>
        <Facts>
          {FACTS.map(({ key, header, cell }) => (
            <Fragment key={key}>
              <dt>{header}</dt>
              <dd>{cell(source, 0)}</dd>
            </Fragment>
          ))}
        </Facts>
      </Body>
    </Card>
  );
}

/** The sources that were added: a table, or a card each where that does not fit. */
export function SourceList({ sources, ...actions }: SourceListProps): JSX.Element {
  return (
    <Frame>
      <TableOnly>
        <Table
          caption="Connectors"
          columns={COLUMNS}
          rows={sources}
          getRowId={({ id }) => id}
          getRowLabel={({ name }) => name}
          rowActions={(source) => <RowMenu source={source} {...actions} />}
          minWidth={TABLE_MIN_WIDTH}
        />
      </TableOnly>
      <CardsOnly>
        {sources.map((source) => (
          <li key={source.id}>
            <SourceCard source={source} {...actions} />
          </li>
        ))}
      </CardsOnly>
    </Frame>
  );
}
