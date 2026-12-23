import type { JSX } from 'react';
import { optionId } from '../shared/Listbox';
import { SearchSelectShell } from '../shared/SearchSelectShell';
import { listName } from '../shared/SelectFrame';
import { RemoteBody } from './RemoteBody';
import { RemoteFooter } from './RemoteFooter';
import type { RemoteSearchSelectProps } from './RemoteSearchSelect.types';
import { useRemoteSelect } from './useRemoteSelect';

const defaultErrorText = (): string => "Couldn't load results.";

/** Maker select over a server: debounced search, aborted stale requests, paged results. */
export function RemoteSearchSelect(props: RemoteSearchSelectProps): JSX.Element {
  const state = useRemoteSelect(props);
  const { core, view, active, remote } = state;
  // The formatter only ever sees a real failure.
  const errorText = view === 'error' ? (props.errorText ?? defaultErrorText)(remote.error) : '';
  const highlighted = view === 'list' && active >= 0;
  return (
    <SearchSelectShell
      field={props}
      core={core}
      search={state.search}
      display={state.display}
      searchLabel={props.searchLabel ?? 'Search'}
      activeDescendant={highlighted ? optionId(core.ids.list, active) : undefined}
      onQuery={state.onQuery}
      onInputKeyDown={state.onInputKeyDown}
      startIndex={() => -1}
      body={<RemoteBody state={state} listLabel={listName(props)} errorText={errorText} />}
      footer={<RemoteFooter state={state} />}
    />
  );
}
