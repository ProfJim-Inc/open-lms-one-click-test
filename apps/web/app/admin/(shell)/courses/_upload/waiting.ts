'use client';

/** Waits, or less: a connection that is back or a page looked at again ends the wait. */
export function waitOrWake(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const seen = () => {
      if (document.visibilityState === 'visible') {
        done();
      }
    };
    const timer = window.setTimeout(done, ms);
    function done(): void {
      window.clearTimeout(timer);
      window.removeEventListener('online', done);
      document.removeEventListener('visibilitychange', seen);
      signal.removeEventListener('abort', done);
      resolve();
    }
    window.addEventListener('online', done);
    document.addEventListener('visibilitychange', seen);
    signal.addEventListener('abort', done);
    if (signal.aborted) {
      done();
    }
  });
}

/**
 * Runs `work` unless another tab of this browser is sending the same upload. An install served
 * without https has no locks; two tabs then send some parts twice, which does no harm.
 */
export async function aloneWith<T>(uploadId: string, work: () => Promise<T>): Promise<T | null> {
  // Typed as always there, but a page served without https has none.
  const locks = navigator.locks as LockManager | undefined;
  if (!locks) {
    return work();
  }
  return locks.request(`lms-video-upload:${uploadId}`, { ifAvailable: true }, (lock) =>
    lock ? work() : null,
  );
}
