'use client';

import { useEffect, useState } from 'react';
import { pictureOf, type Pictured } from './picture';

/** The picture to draw for a course: its own, or the default one when it has none or it fails. */
export function useCoursePicture({ title, thumbnailUrl }: Pictured): string {
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (thumbnailUrl === null) {
      return undefined;
    }
    // The picture in the server's HTML can fail before React listens to it, and that is never
    // told again. Asking for the same address here is what tells, early or late.
    const loader = new Image();
    loader.onerror = () => setFailed(thumbnailUrl);
    loader.src = thumbnailUrl;
    return () => {
      loader.onerror = null;
    };
  }, [thumbnailUrl]);

  return pictureOf({ title, thumbnailUrl: thumbnailUrl === failed ? null : thumbnailUrl });
}
