import type { SelectOption } from '../shared/option.types';
import type { RemotePage } from './RemoteSearchSelect.types';

export type RemoteStatus = 'idle' | 'loading' | 'ready' | 'error';

/** One request's lifecycle; `request` tags results so a stale answer is dropped. */
export interface RemoteState {
  status: RemoteStatus;
  request: number;
  options: readonly SelectOption[];
  hasMore: boolean;
  total: number | null;
  error: unknown;
}

export type RemoteAction =
  | { type: 'start'; request: number }
  | { type: 'success'; request: number; page: RemotePage }
  | { type: 'failure'; request: number; error: unknown };

export const initialRemoteState: RemoteState = {
  status: 'idle',
  request: 0,
  options: [],
  hasMore: false,
  total: null,
  error: null,
};

/** Loading keeps the last options for layout; only the latest request may settle. */
export function remoteReducer(state: RemoteState, action: RemoteAction): RemoteState {
  if (action.type === 'start') {
    return { ...state, status: 'loading', request: action.request, error: null };
  }
  if (action.request !== state.request) {
    return state;
  }
  if (action.type === 'failure') {
    return { ...state, status: 'error', error: action.error };
  }
  const { options, hasMore, total } = action.page;
  return { ...state, status: 'ready', options, hasMore, total: total ?? null, error: null };
}

export type RemoteView = 'loading' | 'error' | 'empty' | 'list';

/** What the popover body shows for a state. */
export function remoteView(state: RemoteState): RemoteView {
  if (state.status === 'loading' || state.status === 'idle') {
    return 'loading';
  }
  if (state.status === 'error') {
    return 'error';
  }
  return state.options.length === 0 ? 'empty' : 'list';
}

/** True when the user is on the last page of a settled result. */
export function isEndOfList(state: RemoteState): boolean {
  return state.status === 'ready' && !state.hasMore && state.options.length > 0;
}
