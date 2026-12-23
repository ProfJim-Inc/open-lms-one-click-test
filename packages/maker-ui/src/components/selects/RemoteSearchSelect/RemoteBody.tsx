import type { JSX } from 'react';
import { Skeleton } from '../../../motion/Skeleton';
import { Button } from '../../actions/Button';
import { Listbox } from '../shared/Listbox';
import { ListNote } from '../shared/Listbox.styles';
import { ErrorNote, HiddenStatus, LoadingList, LoadingRow } from './RemoteSearchSelect.styles';
import type { RemoteSelectState } from './useRemoteSelect';

const LOADING_ROWS = ['72%', '54%', '64%', '48%', '58%'];

export interface RemoteBodyProps {
  state: RemoteSelectState;
  listLabel: string;
  errorText: string;
}

function Loading({ id }: { id: string }): JSX.Element {
  return (
    <LoadingList id={id} aria-busy="true">
      <HiddenStatus role="status">Loading results</HiddenStatus>
      {LOADING_ROWS.map((width, index) => (
        <LoadingRow key={index} aria-hidden="true">
          <Skeleton variant="text" width={width} />
        </LoadingRow>
      ))}
    </LoadingList>
  );
}

/** Popover results: skeleton rows, an error with Retry, "No matches", or the listbox. */
export function RemoteBody({ state, listLabel, errorText }: RemoteBodyProps): JSX.Element {
  const { core, view, remote } = state;
  if (view === 'loading') {
    return <Loading id={core.ids.list} />;
  }
  if (view === 'error') {
    return (
      <ErrorNote id={core.ids.list} role="alert">
        <span>{errorText}</span>
        <Button variant="tertiary" size="sm" onClick={state.retry}>
          Retry
        </Button>
      </ErrorNote>
    );
  }
  if (view === 'empty') {
    return (
      <ListNote id={core.ids.list} role="status">
        No matches
      </ListNote>
    );
  }
  return (
    <Listbox
      id={core.ids.list}
      label={listLabel}
      options={remote.options}
      value={core.selected}
      active={state.active}
      onChoose={state.choose}
      onActivate={core.setActive}
    />
  );
}
