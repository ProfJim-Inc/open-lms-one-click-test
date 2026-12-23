import type { JSX } from 'react';
import { Listbox, optionId } from '../shared/Listbox';
import { ListNote } from '../shared/Listbox.styles';
import { SearchSelectShell } from '../shared/SearchSelectShell';
import { listName } from '../shared/SelectFrame';
import { defaultCountText } from './SearchSelect.styles';
import type { SearchSelectProps } from './SearchSelect.types';
import { useSearchSelect } from './useSearchSelect';
import type { SearchSelectState } from './useSearchSelect';

function Results({ props, state }: { props: SearchSelectProps; state: SearchSelectState }) {
  const { core, visible, choose } = state;
  if (visible.length === 0) {
    return (
      <ListNote id={core.ids.list} role="status">
        {props.emptyText ?? 'No matches'}
      </ListNote>
    );
  }
  return (
    <Listbox
      id={core.ids.list}
      label={listName(props)}
      options={visible}
      value={core.selected}
      active={state.active}
      onChoose={choose}
      onActivate={core.setActive}
    />
  );
}

/** Maker select with a search field on top that filters the options locally. */
export function SearchSelect(props: SearchSelectProps): JSX.Element {
  const state = useSearchSelect(props);
  const { core, visible } = state;
  const highlighted = state.active >= 0;
  const count = (props.countText ?? defaultCountText)(visible.length);
  return (
    <SearchSelectShell
      field={props}
      core={core}
      search={state.search}
      display={props.options.find((o) => o.value === core.selected)?.label ?? null}
      searchLabel={props.searchLabel ?? 'Search'}
      activeDescendant={highlighted ? optionId(core.ids.list, state.active) : undefined}
      onQuery={state.onQuery}
      onInputKeyDown={state.onInputKeyDown}
      startIndex={state.start}
      body={<Results props={props} state={state} />}
      footer={<span aria-live="polite">{count}</span>}
    />
  );
}
