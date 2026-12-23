'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { requestStateFocus } from '../../admin/_ui/state-focus';
import { isTransient, type ClientFailure, type ClientResult } from '../_client/learner-api';
import type { MessageKind } from '../_ui/state-copy';

export interface Midway {
  kind: MessageKind;
  requestId: string | null;
}

export type Refusal = Pick<ClientFailure, 'code' | 'requestId'>;

export interface Live<T> {
  /** What the server last said. */
  now: T;
  /** Set once it can no longer be shown: the page becomes this message. */
  midway: Midway | null;
  change(next: (now: T) => T): void;
  /** Reads it again. */
  refresh(): Promise<void>;
  /** A call was refused for good. */
  fail(failure: Refusal): void;
}

// These are about the person, not the course: the page guard draws them.
const FOR_THE_GUARD = new Set(['deactivated', 'not_registered', 'email_not_verified']);
const MIDWAY: Readonly<Record<string, MessageKind>> = {
  unauthenticated: 'signed_out_midway',
  not_enrolled: 'unenrolled_midway',
  course_not_published: 'unpublished_midway',
  not_found: 'course_not_found',
  item_not_found: 'item_not_found',
};

interface State<T> {
  source: T;
  now: T;
  midway: Midway | null;
}

const start = <T>(source: T): State<T> => ({ source, now: source, midway: null });

function midwayOf({ code, requestId }: Refusal): Midway {
  const kind = MIDWAY[code];
  return kind ? { kind, requestId: null } : { kind: 'error_midway', requestId };
}

/** Drops the pages kept for Back once they say something old. */
function useStalePages(moved: boolean): void {
  const router = useRouter();
  const drop = useEffectEvent(() => router.refresh());
  useEffect(() => {
    if (moved) {
      drop();
    }
  }, [moved]);
}

/**
 * Something of the learner's on screen. All it shows comes from the server's answers. `stateOf`
 * says what other pages show of it too: when that changes, the pages kept for Back are dropped.
 */
export function useLive<T>(
  source: T,
  read: () => Promise<ClientResult<T>>,
  stateOf: (now: T) => string,
): Live<T> {
  const router = useRouter();
  const [state, setState] = useState(() => start(source));
  if (state.source !== source) {
    setState(start(source));
  }
  const { now, midway } = state;
  useStalePages(stateOf(now) !== stateOf(source));
  const change = useCallback((next: (now: T) => T) => {
    setState((held) => ({ ...held, now: next(held.now) }));
  }, []);
  const fail = useCallback(
    (failure: Refusal) => {
      if (FOR_THE_GUARD.has(failure.code)) {
        requestStateFocus();
        router.refresh();
        return;
      }
      setState((held) => ({ ...held, midway: midwayOf(failure) }));
    },
    [router],
  );
  const refresh = useCallback(async () => {
    const result = await read();
    if (result.ok) {
      change(() => result.data);
    } else if (!isTransient(result.failure)) {
      fail(result.failure);
    }
  }, [read, change, fail]);
  return { now, midway, change, refresh, fail };
}
