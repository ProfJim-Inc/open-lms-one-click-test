'use client';

import type { VideoUpload } from '@open-lms/contracts';
import { useState, useSyncExternalStore } from 'react';
import { browserApi, cancelUpload, startUpload } from './api';
import { aloneWith, waitOrWake } from './waiting';
import { UploadDesk, type DeskState } from './desk';

/** This page's uploads, in this browser. */
export function useDesk(
  courseId: string,
  found: readonly VideoUpload[],
): { desk: UploadDesk; state: DeskState } {
  const [desk] = useState(
    () =>
      new UploadDesk(
        {
          ...browserApi,
          start: (body) => startUpload(courseId, body),
          cancel: cancelUpload,
          alone: aloneWith,
          wait: waitOrWake,
          now: () => Date.now(),
        },
        found,
      ),
  );
  return { desk, state: useSyncExternalStore(desk.subscribe, desk.state, desk.state) };
}
