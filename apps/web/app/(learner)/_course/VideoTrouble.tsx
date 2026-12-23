'use client';

import { useEffect, useEffectEvent, type JSX, type ReactNode, type RefObject } from 'react';
import type { AuthPaths } from '../../admin/_ui/StateActions';
import { UNAUTHENTICATED, type Stopped } from '../_player/reporter';
import { LearnerMessage } from '../_ui/LearnerMessage';
import { Focused } from './Focused';
import { CannotPlay, CannotPlayUpload } from './VideoNotes';

interface InsteadProps {
  /** Gets the focus once this message has gone. */
  video: RefObject<HTMLVideoElement | null>;
  children: ReactNode;
}

/** A message that takes the focus while the learner has something to do about the video. */
function Instead({ video, children }: InsteadProps): JSX.Element {
  const giveFocusBack = useEffectEvent(() => video.current?.focus());
  useEffect(() => () => giveFocusBack(), []);
  return <Focused>{children}</Focused>;
}

export interface TroubleProps {
  stopped: Stopped | null;
  cannotPlay: boolean;
  /** The author's address for the video; null for an uploaded one. */
  url: string | null;
  paths: AuthPaths;
  video: RefObject<HTMLVideoElement | null>;
  onResume: () => Promise<void> | undefined;
  onReload: () => void;
}

/** What stands in the way of the video, if anything does. */
export function Trouble(props: TroubleProps): JSX.Element | null {
  const { stopped, cannotPlay, url, paths, video, onResume, onReload } = props;
  if (stopped?.code === UNAUTHENTICATED) {
    return (
      <Instead video={video}>
        <LearnerMessage kind="signed_out_midway" onRetry={onResume} {...paths} />
      </Instead>
    );
  }
  if (!cannotPlay) {
    return null;
  }
  return url === null ? (
    <Instead video={video}>
      <CannotPlayUpload onReload={onReload} />
    </Instead>
  ) : (
    <CannotPlay url={url} />
  );
}
