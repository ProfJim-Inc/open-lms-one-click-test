import { useState } from 'react';
import { copyFailed } from '../_copy/course-page';
import { learnerPath } from './model';

/** The address learners open. */
export const learnerLink = (id: string): string => `${window.location.origin}${learnerPath(id)}`;

export interface CopyLink {
  text: () => string;
  onCopied: () => void;
  onError: () => void;
}

/** For the button that copies it. Where the browser will not, `refused` says the address instead. */
export function useCopyLink(id: string): { copying: CopyLink; refused: string | null } {
  const [refused, setRefused] = useState<string | null>(null);
  const copying = {
    text: () => learnerLink(id),
    onCopied: () => setRefused(null),
    onError: () => setRefused(copyFailed(learnerLink(id))),
  };
  return { copying, refused };
}
