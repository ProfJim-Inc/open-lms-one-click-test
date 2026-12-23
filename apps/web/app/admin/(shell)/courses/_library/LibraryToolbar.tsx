'use client';

import { LibraryKind, MAX_SEARCH_LENGTH } from '@open-lms/contracts';
import { Select } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ListSearch } from '../../../_list/ListSearch';
import type { Navigate } from '../../../_list/navigation';
import { KIND_CHOICES, LIBRARY_COPY as C } from './copy';
import { withFilters, type LibraryState } from './library-state';
import * as S from './styles';

const ANY = 'any';
const OPTIONS = [{ value: ANY, label: C.anyType }, ...KIND_CHOICES];
const kindOf = (value: string): LibraryKind | null => LibraryKind.safeParse(value).data ?? null;

export interface LibraryToolbarProps {
  state: LibraryState;
  go: Navigate<LibraryState>;
}

/** The search and the type. Each change is a new address, starting again with the first few. */
export function LibraryToolbar({ state, go }: LibraryToolbarProps): JSX.Element {
  return (
    <S.Toolbar role="search" aria-label={C.list}>
      <ListSearch
        query={state.q}
        onQuery={(q) => go((asked) => withFilters(asked, { q }), 'replace')}
        label={C.search}
        placeholder={C.search}
        maxLength={MAX_SEARCH_LENGTH}
      />
      <S.TypeSelect>
        <Select
          size="lg"
          aria-label={C.type}
          options={OPTIONS}
          value={state.type ?? ANY}
          active={state.type !== null}
          onChange={(value) => go((asked) => withFilters(asked, { type: kindOf(value) }), 'push')}
        />
      </S.TypeSelect>
    </S.Toolbar>
  );
}
