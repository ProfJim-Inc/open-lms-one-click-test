'use client';

import type { LaunchResponse } from '@open-lms/contracts';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  isTransient,
  OFFLINE,
  type ClientFailure,
  type ClientResult,
} from '../_client/learner-api';
import { launchAlone } from '../_player/launch-alone';
import { openingOf, type PackageOpening } from '../_player/package-launch';
import { rereader, type Rereader } from '../_player/rereader';
import type { CoverNote, LaunchProblem } from './package-copy';
import type { LivePlayable, Playable } from './use-course';

interface State {
  /** The launch that is open; null while the start button shows. */
  opening: PackageOpening | null;
  /** Counts launches, so each one gets a frame of its own. */
  run: number;
  starting: boolean;
  problem: LaunchProblem | null;
  note: CoverNote | null;
}

export interface PackageCourse {
  state: State;
  /** Launches the course. Only ever on the learner's press. */
  begin(): void;
  /** The content is gone: back to the start button. */
  stop(note: CoverNote): void;
  /** Reads the course again. False once it is no longer the learner's to open. */
  check(): Promise<boolean>;
  again: Rereader;
}

/** Where this page's launches stand, for what outlives a drawing of it. */
interface Marks {
  open: boolean;
  launched: boolean;
  gone: boolean;
}

const COVER: State = { opening: null, run: 0, starting: false, problem: null, note: null };
const TAKEN_OFFLINE = { code: 'course_not_published', requestId: null };
const GONE = new Set([TAKEN_OFFLINE.code, 'not_enrolled', 'not_found', 'deactivated']);
const LAST_SAVE_WITHIN_MS = 1000;

function problemOf(failure: ClientFailure): LaunchProblem | null {
  if (failure.code === 'content_unavailable') {
    return 'not_set_up';
  }
  if (failure.code === OFFLINE) {
    return 'offline';
  }
  return isTransient(failure) ? 'busy' : null;
}

function afterLaunch(now: State, result: ClientResult<LaunchResponse>): State {
  return result.ok
    ? { ...COVER, run: now.run + 1, opening: openingOf(result.data) }
    : { ...now, starting: false, problem: problemOf(result.failure) };
}

/** Why a course that was read can no longer be open; null while it can. */
function refusalOf(result: ClientResult<Playable>, open: boolean) {
  if (result.ok) {
    return result.data.available ? null : TAKEN_OFFLINE;
  }
  const { failure } = result;
  // Content saves in a way of its own, so an ended sign-in is no reason to take it away.
  const passes = isTransient(failure) || (open && !GONE.has(failure.code));
  return passes ? null : failure;
}

/** Reads what the content saved. It saves by itself: nothing goes through this page. */
function useReads({ read, took, fail }: LivePlayable, marks: RefObject<Marks>) {
  const drawn = useRef(true);
  const check = useCallback(async () => {
    const result = await read();
    if (!drawn.current) {
      return true;
    }
    const refusal = refusalOf(result, marks.current.open);
    if (refusal !== null) {
      marks.current.gone = true;
      fail(refusal);
    } else if (result.ok && result.data.attempt !== null) {
      took(result.data.attempt);
    }
    return refusal === null;
  }, [read, marks, took, fail]);
  const again = useMemo(() => rereader(() => void check()), [check]);
  useEffect(() => {
    drawn.current = true;
    return () => {
      drawn.current = false;
      again.stop();
    };
  }, [again]);
  return { check, again };
}

/** Courses, and the pages kept for Back, are read anew once the learner has left the course. */
function useStalePages(marks: RefObject<Marks>): void {
  const router = useRouter();
  useEffect(
    () => () => {
      // Its message says more than a fresh page would, so that one is left alone.
      if (marks.current.launched && !marks.current.gone) {
        setTimeout(() => router.refresh(), LAST_SAVE_WITHIN_MS);
      }
    },
    [marks, router],
  );
}

/** One SCORM, cmi5 or outside tool course: its launches, and what the server says came of them. */
export function usePackage(live: LivePlayable): PackageCourse {
  const router = useRouter();
  const [state, setState] = useState(COVER);
  const marks = useRef<Marks>({ open: false, launched: false, gone: false });
  const busy = useRef(false);
  const { check, again } = useReads(live, marks);
  useStalePages(marks);
  const { at, launch, took, fail } = live;
  const launchAndShow = useCallback(async () => {
    const result = await launchAlone(at, launch);
    setState((now) => afterLaunch(now, result));
    if (!result.ok) {
      return problemOf(result.failure) === null ? fail(result.failure) : undefined;
    }
    const open = openingOf(result.data) !== null;
    marks.current = { open, launched: true, gone: false };
    // Another kind of content by now: the page draws the player for it.
    return open ? took(result.data.attempt) : router.refresh();
  }, [at, launch, took, fail, router]);
  const begin = useCallback(() => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    setState((now) => ({ ...now, opening: null, starting: true, problem: null, note: null }));
    void launchAndShow().finally(() => (busy.current = false));
  }, [launchAndShow]);
  const stop = useCallback(
    (note: CoverNote) => {
      marks.current.open = false;
      setState((now) => ({ ...COVER, run: now.run, note }));
      again.settle();
    },
    [again],
  );
  return { state, begin, stop, check, again };
}
