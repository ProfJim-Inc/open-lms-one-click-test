import { useMemo } from 'react';
import type { KeyboardEvent } from 'react';
import { handleListKey } from '../shared/listKeys';
import { isLocked } from '../shared/isLocked';
import { filterOptions, openIndex, reconcileActive } from '../shared/listModel';
import type { SelectOption } from '../shared/option.types';
import { useSearchPopover } from '../shared/useSearchPopover';
import type { SearchPopover } from '../shared/useSearchPopover';
import { useSelectCore } from '../shared/useSelectCore';
import type { SelectCore } from '../shared/useSelectCore';
import type { SearchSelectProps } from './SearchSelect.types';

export interface SearchSelectState {
  core: SelectCore;
  search: SearchPopover;
  /** Options left after the query. */
  visible: readonly SelectOption[];
  /** Highlight within `visible`; -1 for none. */
  active: number;
  start: () => number;
  choose: (index: number) => void;
  onQuery: (query: string) => void;
  onInputKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

/** Local filtering, highlight and choice for SearchSelect. */
export function useSearchSelect(props: SearchSelectProps): SearchSelectState {
  const { options } = props;
  const core = useSelectCore(props);
  const start = (): number => openIndex(options, core.selected);
  const search = useSearchPopover(core, start);
  const visible = useMemo(() => filterOptions(options, search.query), [options, search.query]);
  const active = reconcileActive(visible, core.active, core.selected);
  const choose = (index: number): void => {
    const option = visible[index];
    if (isLocked(props) || !option || option.disabled) {
      return;
    }
    if (option.value !== core.selected) {
      core.setSelected(option.value);
      props.onChange?.(option.value, option);
    }
    core.hide(true);
  };
  const onQuery = (query: string): void => {
    search.setQuery(query);
    core.setActive(openIndex(filterOptions(options, query), core.selected));
  };
  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    const { setActive, hide } = core;
    handleListKey(event, { options: visible, active, setActive, choose, close: hide });
  };
  return { core, search, visible, active, start, choose, onQuery, onInputKeyDown };
}
