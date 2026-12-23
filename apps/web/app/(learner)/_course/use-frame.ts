import { useCallback, useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react';
import type { ScormPlayerMessage } from '@open-lms/contracts';
import { emptyFrame, hearFrame } from '../_player/package-frame';
import type { PackageOpening } from '../_player/package-launch';
import type { CoverNote } from './package-copy';
import type { PackageCourse } from './use-package';

const SAVED_READ_WITHIN_MS = 10_000;
// Long enough that content which opens at once says nothing about it.
const LOADING_AFTER_MS = 400;
const SLOW_AFTER_MS = 10_000;
const ON_ITS_SIDE = '(orientation: landscape)';

type FrameRef = RefObject<HTMLIFrameElement | null>;
type StopReason = Extract<ScormPlayerMessage, { event: 'stopped' }>['reason'];

interface Said {
  /** Why nothing is being saved right now, when that can pass. */
  trouble: 'offline' | 'too_large' | null;
  finished: boolean;
}

export interface FrameState extends Said {
  /** What to say while nothing shows that the content is there. */
  wait: 'loading' | 'slow' | null;
  /** The frame has a page. Content that reports says so itself, and later. */
  onLoad(): void;
}

const ENDS: Partial<Record<StopReason, CoverNote>> = {
  superseded: 'elsewhere',
  ended: 'ended',
  refused: 'refused',
};

/** Takes the content away: its page goes first, so it can save, and then the frame. */
export function useClosing(frame: FrameRef, { stop }: PackageCourse) {
  const [closing, setClosing] = useState(false);
  const going = useRef<Promise<void> | null>(null);
  const close = useCallback(
    (note: CoverNote): Promise<void> => {
      const empty = async (): Promise<void> => {
        setClosing(true);
        if (frame.current !== null) {
          await emptyFrame(frame.current);
        }
        // Without a frame this launch ended in another way meanwhile, and a new one may be open.
        if (frame.current !== null) {
          stop(note);
        }
      };
      return (going.current ??= empty());
    },
    [frame, stop],
  );
  return { closing, close };
}

/** Counts from when the frame was drawn until its content is there. */
function useWait() {
  const [wait, setWait] = useState<FrameState['wait']>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const arrived = useCallback(() => {
    timers.current.forEach(clearTimeout);
    setWait(null);
  }, []);
  useEffect(() => {
    timers.current = [
      setTimeout(() => setWait('loading'), LOADING_AFTER_MS),
      setTimeout(() => setWait('slow'), SLOW_AFTER_MS),
    ];
    return () => timers.current.forEach(clearTimeout);
  }, []);
  return { wait, arrived };
}

/** Listens for as long as the frame is there. */
function useMessages(
  frame: FrameRef,
  listens: boolean,
  onMessage: (message: ScormPlayerMessage) => void,
): void {
  const hear = useEffectEvent(onMessage);
  useEffect(() => {
    if (!listens || frame.current === null) {
      return undefined;
    }
    return hearFrame(frame.current, (message) => hear(message));
  }, [frame, listens]);
}

/** What the content's frame says about itself. Only a SCORM one says anything. */
export function useFrameState(
  frame: FrameRef,
  { reports }: PackageOpening,
  { check, stop, again }: PackageCourse,
): FrameState {
  const [state, setState] = useState<Said>({ trouble: null, finished: false });
  const { wait, arrived } = useWait();
  const stopped = async (reason: StopReason): Promise<void> => {
    const note = ENDS[reason];
    if (note !== undefined) {
      stop(note);
    } else if (reason === 'offline' || reason === 'too_large') {
      setState((now) => ({ ...now, trouble: reason }));
    } else if (await check()) {
      // The learner may still take the course, so it is only this launch that is over.
      stop('expired');
    }
  };
  const hear = (message: ScormPlayerMessage): void => {
    arrived();
    if (message.event === 'stopped') {
      void stopped(message.reason);
      return;
    }
    const finished = message.event === 'finished';
    setState((now) => ({ trouble: null, finished: now.finished || finished }));
    if (message.event !== 'ready') {
      again.within(finished ? 0 : SAVED_READ_WITHIN_MS);
    }
  };
  useMessages(frame, reports, hear);
  const onLoad = (): void => {
    if (!reports) {
      arrived();
    }
  };
  return { ...state, wait, onLoad };
}

/** Turning the phone moves the page around: content in use is brought back into view. */
export function useFrameInViewOnTurn(frame: FrameRef): void {
  useEffect(() => {
    const turned = window.matchMedia(ON_ITS_SIDE);
    const reveal = (): void => {
      if (frame.current !== null && document.activeElement === frame.current) {
        frame.current.scrollIntoView({ block: 'nearest' });
      }
    };
    turned.addEventListener('change', reveal);
    return () => turned.removeEventListener('change', reveal);
  }, [frame]);
}
