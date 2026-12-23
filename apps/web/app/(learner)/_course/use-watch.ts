import { useEffect, useEffectEvent, useState } from 'react';
import type { PackageOpening } from '../_player/package-launch';
import { guardPlayback, openTabChannel } from '../_player/takeover';
import type { CoverNote } from './package-copy';
import type { PackageCourse } from './use-package';

const READ_EVERY_MS = 30_000;
const ON_RETURN_WITHIN_MS = 500;

const isInView = (): boolean => document.visibilityState === 'visible';

interface Watching {
  opening: PackageOpening;
  /** What is open, by its name between the tabs. */
  at: string;
  course: PackageCourse;
  /** Takes the content away, once it has had time to save. */
  close: (note: CoverNote) => Promise<void>;
}

/** Reads the course now and then, and at once when the learner comes back to this page. */
function useReading({ again }: PackageCourse, onReturn: () => void): void {
  const returned = useEffectEvent(onReturn);
  useEffect(() => {
    const read = (ms: number): void => (isInView() ? again.within(ms) : undefined);
    const comeBack = (): void => {
      read(ON_RETURN_WITHIN_MS);
      returned();
    };
    const every = setInterval(() => read(0), READ_EVERY_MS);
    document.addEventListener('visibilitychange', comeBack);
    window.addEventListener('focus', comeBack);
    return () => {
      clearInterval(every);
      document.removeEventListener('visibilitychange', comeBack);
      window.removeEventListener('focus', comeBack);
    };
  }, [again]);
}

/**
 * For as long as a launch is open, in a frame or a tab of its own: reads what came of it, and
 * ends it when its time is up or another tab opens the course.
 */
export function useWatch({ opening, at, course, close }: Watching): void {
  const [endsAt] = useState(() => Date.now() + opening.lastsMs);
  const end = useEffectEvent(close);
  // A sleeping computer stops its timers, so the clock is looked at again on the way back.
  useReading(course, () => (Date.now() >= endsAt ? void close('expired') : undefined));
  useEffect(() => {
    const timer = setTimeout(() => void end('expired'), endsAt - Date.now());
    return () => clearTimeout(timer);
  }, [endsAt]);
  useEffect(() => {
    const channel = openTabChannel(at);
    if (channel === null) {
      return undefined;
    }
    const stop = guardPlayback(channel, () => end('taken_over'));
    return () => {
      stop();
      channel.close();
    };
  }, [at]);
}

/** Whether the browser has a network at all. True is no promise that the server answers. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const look = (): void => setOnline(navigator.onLine);
    window.addEventListener('online', look);
    window.addEventListener('offline', look);
    return () => {
      window.removeEventListener('online', look);
      window.removeEventListener('offline', look);
    };
  }, []);
  return online;
}
