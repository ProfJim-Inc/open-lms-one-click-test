'use client';

import type { OrgUnit } from '@open-lms/contracts';
import { Button, EmptyState, Spinner } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { VisuallyHidden } from '../../../_ui/parts';
import {
  CLEAR_SEARCH,
  KIND_LABELS,
  NOTHING_FOUND,
  nothingFoundFor,
  placeOf,
  RESULTS_LABEL,
  ROW_COPY,
  unitCount,
} from '../_copy/org-tree';
import { usePages, type Pages } from '../_data/usePages';
import { ListEnd } from '../_parts/ListEnd';
import { Quiet, ResultButton, ResultList, Stack, Typed } from './styles';

function status({ status: now, items, hasMore }: Pages<OrgUnit>): string {
  if (now === 'loading') {
    return ROW_COPY.loading;
  }
  return now === 'loaded'
    ? `${unitCount(items.length)} found${hasMore ? ', and there are more' : ''}`
    : '';
}

function Result({
  unit,
  onChoose,
}: {
  unit: OrgUnit;
  onChoose: (unit: OrgUnit) => void;
}): JSX.Element {
  return (
    <li>
      <ResultButton type="button" onClick={() => onChoose(unit)}>
        <span>{unit.name}</span>
        <Quiet>
          {KIND_LABELS[unit.kind]} · {placeOf(unit)}
        </Quiet>
      </ResultButton>
    </li>
  );
}

/** The units whose name holds the search, each with where it sits. */
export function UnitResults({
  search,
  onChoose,
  onClear,
}: {
  search: string;
  onChoose: (unit: OrgUnit) => void;
  onClear: () => void;
}): JSX.Element {
  const found = usePages<OrgUnit>({ view: 'units', q: search });
  const { items } = found;
  return (
    <Stack>
      <VisuallyHidden role="status">{status(found)}</VisuallyHidden>
      <ResultList aria-label={RESULTS_LABEL} aria-busy={found.status === 'loading'}>
        {items.map((unit) => (
          <Result key={unit.id} unit={unit} onChoose={onChoose} />
        ))}
      </ResultList>
      {found.status === 'loading' && items.length === 0 ? <Spinner /> : null}
      {found.status === 'loaded' && items.length === 0 ? (
        <Typed>
          <EmptyState
            title={nothingFoundFor(search)}
            body={NOTHING_FOUND}
            action={
              <Button size="sm" variant="secondary" onClick={onClear}>
                {CLEAR_SEARCH}
              </Button>
            }
          />
        </Typed>
      ) : null}
      <ListEnd pages={found} moreLabel={ROW_COPY.more} />
    </Stack>
  );
}
