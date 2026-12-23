import { useEffect, useReducer, useRef, useState } from 'react';
import { initialRemoteState, remoteReducer } from './remoteModel';
import type { RemoteState } from './remoteModel';
import type { RemotePageRequest, RemotePage } from './RemoteSearchSelect.types';

export interface RemotePageOptions {
  /** Requests run only while open. */
  enabled: boolean;
  query: string;
  page: number;
  pageSize: number;
  loadPage: (request: RemotePageRequest) => Promise<RemotePage>;
}

export interface RemotePageResult {
  state: RemoteState;
  /** Runs the same request again. */
  retry: () => void;
}

// A loader that throws before returning a promise fails like one that rejects.
function invoke(
  load: RemotePageOptions['loadPage'],
  request: RemotePageRequest,
): Promise<RemotePage> {
  try {
    return load(request);
  } catch (error: unknown) {
    return Promise.reject(error);
  }
}

/** One live request per query and page; a newer request aborts the older one. */
export function useRemotePage(options: RemotePageOptions): RemotePageResult {
  const { enabled, query, page, pageSize } = options;
  const [state, dispatch] = useReducer(remoteReducer, initialRemoteState);
  const [attempt, setAttempt] = useState(0);
  const counter = useRef(0);
  const loader = useRef(options.loadPage);
  useEffect(() => {
    loader.current = options.loadPage;
  }, [options.loadPage]);
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    counter.current += 1;
    const request = counter.current;
    const controller = new AbortController();
    const { signal } = controller;
    dispatch({ type: 'start', request });
    invoke(loader.current, { query, page, pageSize, signal }).then(
      (result) => signal.aborted || dispatch({ type: 'success', request, page: result }),
      (error: unknown) => signal.aborted || dispatch({ type: 'failure', request, error }),
    );
    return () => controller.abort();
  }, [enabled, query, page, pageSize, attempt]);
  return { state, retry: () => setAttempt((n) => n + 1) };
}
