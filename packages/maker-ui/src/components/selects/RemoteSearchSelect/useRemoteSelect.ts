import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { handleListKey } from '../shared/listKeys';
import { isLocked } from '../shared/isLocked';
import { reconcileActive } from '../shared/listModel';
import type { SelectOption } from '../shared/option.types';
import { useDebouncedValue } from '../shared/useDebouncedValue';
import { useSearchPopover } from '../shared/useSearchPopover';
import type { SearchPopover } from '../shared/useSearchPopover';
import { useSelectCore } from '../shared/useSelectCore';
import type { SelectCore } from '../shared/useSelectCore';
import { remoteView } from './remoteModel';
import type { RemoteState, RemoteView } from './remoteModel';
import type { RemoteSearchSelectProps } from './RemoteSearchSelect.types';
import { useRemotePage } from './useRemotePage';

export interface RemoteSelectState {
  core: SelectCore;
  search: SearchPopover;
  remote: RemoteState;
  view: RemoteView;
  page: number;
  pageSize: number;
  /** Highlighted option on the current page; -1 for none. */
  active: number;
  display: string | null;
  setPage: (page: number) => void;
  retry: () => void;
  choose: (index: number) => void;
  onQuery: (query: string) => void;
  onInputKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

function displayLabel(
  props: RemoteSearchSelectProps,
  selected: string | null,
  known: readonly SelectOption[],
): string | null {
  const match = known.find((o) => o.value === selected);
  if (selected === null) {
    return null;
  }
  const label = match?.label ?? props.valueLabel ?? selected;
  return props.prefix ? `${props.prefix}: ${label}` : label;
}

interface Paging {
  query: string;
  page: number;
  setPage: (page: number) => void;
}

// A page belongs to one query in one opening: a new query or a reopen starts at page 1, with no extra request.
function usePaging(typed: string, debounceMs: number, opening: number): Paging {
  const [paged, setPaged] = useState({ query: '', opening, page: 1 });
  const query = useDebouncedValue(typed, typed === '' ? 0 : debounceMs);
  const current = paged.query === query && paged.opening === opening;
  if (!current) {
    // Forget the old page on every query change, so a→b→a starts again at page 1.
    setPaged({ query, opening, page: 1 });
  }
  const page = current ? paged.page : 1;
  return { query, page, setPage: (next) => setPaged({ query, opening, page: next }) };
}

function useChoice(
  props: RemoteSearchSelectProps,
  core: SelectCore,
  list: readonly SelectOption[],
) {
  const [chosen, setChosen] = useState<SelectOption | null>(null);
  const choose = (index: number): void => {
    const option = list[index];
    if (isLocked(props) || !option || option.disabled) {
      return;
    }
    setChosen(option);
    if (option.value !== core.selected) {
      core.setSelected(option.value);
      props.onChange?.(option.value, option);
    }
    core.hide(true);
  };
  return { choose, known: chosen ? [chosen, ...list] : [...list] };
}

/** Debounced query, query-scoped paging, requests and choice for RemoteSearchSelect. */
export function useRemoteSelect(props: RemoteSearchSelectProps): RemoteSelectState {
  const pageSize = props.pageSize ?? 20;
  const core = useSelectCore(props);
  const [opening, setOpening] = useState(0);
  const search = useSearchPopover(
    core,
    () => -1,
    () => setOpening((n) => n + 1),
  );
  const paging = usePaging(search.query.trim(), props.debounceMs ?? 250, opening);
  const request = { enabled: core.open, query: paging.query, page: paging.page, pageSize };
  const { state: remote, retry } = useRemotePage({ ...request, loadPage: props.loadPage });
  const view = remoteView(remote);
  const list = view === 'list' ? remote.options : [];
  const active = reconcileActive(list, core.active, core.selected);
  const { choose, known } = useChoice(props, core, list);
  const restart = (): void => core.setActive(-1);
  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    handleListKey(event, {
      options: list,
      active,
      setActive: core.setActive,
      choose,
      close: core.hide,
    });
  };
  return {
    ...{ core, search, remote, view, page: paging.page, pageSize, active, retry, choose },
    display: displayLabel(props, core.selected, known),
    setPage: (next) => {
      restart();
      paging.setPage(next);
    },
    onQuery: (next) => {
      restart();
      search.setQuery(next);
    },
    onInputKeyDown,
  };
}
