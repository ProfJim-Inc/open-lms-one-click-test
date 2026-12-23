import type { SelectBaseProps } from '../shared/base.types';
import type { SelectOption } from '../shared/option.types';

/** What `loadPage` is asked for; honour `signal` so stale requests stop. */
export interface RemotePageRequest {
  query: string;
  /** 1-based page. */
  page: number;
  pageSize: number;
  signal: AbortSignal;
}

/** One page of results. Give `total` when known; `hasMore` drives Next either way. */
export interface RemotePage {
  options: readonly SelectOption[];
  hasMore: boolean;
  total?: number | null;
}

export interface RemoteSearchSelectProps extends SelectBaseProps {
  /** Fetches one page; the component never touches the network itself. */
  loadPage: (request: RemotePageRequest) => Promise<RemotePage>;
  /** Selected value (controlled); null for none. */
  value?: string | null;
  defaultValue?: string | null;
  /** The chosen option travels along, so the label shows even when it is off the current page. */
  onChange?: (value: string, option: SelectOption) => void;
  /** Label for the current value when it is not in the loaded results. */
  valueLabel?: string;
  /** Inline name before the trigger text, as in `DateRangePicker`: "Made by: Maya Ruiz". */
  prefix?: string;
  /** Rows per page. Defaults to 20. */
  pageSize?: number;
  /** Wait after typing before a request. Defaults to 250ms. */
  debounceMs?: number;
  /** Search field placeholder and name. Defaults to "Search". */
  searchLabel?: string;
  /** Turns an error into a message. Defaults to "Couldn't load results." */
  errorText?: (error: unknown) => string;
}
