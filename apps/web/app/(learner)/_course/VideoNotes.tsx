'use client';

import { Button, Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { SessionFlags } from '../_player/video-session';
import { Lines, Panel, PanelTitle, Quiet } from './CourseView.styles';
import { Focused } from './Focused';
import { NewTabLink } from './Video.styles';
import { useWords } from './words';

const NOT_COUNTED = 'Time watched there is not counted.';
const ENDED_TOO_SOON =
  'The video has ended, but not enough of it has played to complete the course. Play the parts you skipped.';
const FASTER = 'Faster than normal speed counts as real time, so the course takes just as long.';

export function CannotPlay({ url }: { url: string }): JSX.Element {
  return (
    <Focused>
      <Panel>
        <PanelTitle>This video cannot be played here</PanelTitle>
        <Lines>
          <p>
            Your browser could not play it. You can open it in a new tab, but time watched there is
            not counted.
          </p>
          <p>If this keeps happening, tell the person who runs your courses.</p>
        </Lines>
        <NewTabLink href={url} target="_blank" rel="noopener noreferrer">
          Open the video in a new tab
        </NewTabLink>
      </Panel>
    </Focused>
  );
}

function TryAgain({ onReload }: { onReload: () => void }): JSX.Element {
  return (
    <Button variant="secondary" size="lg" onClick={onReload}>
      Try again
    </Button>
  );
}

/** An uploaded video loads from this site only, so there is no other tab to send the learner to. */
export function CannotPlayUpload({ onReload }: { onReload: () => void }): JSX.Element {
  return (
    <Panel>
      <PanelTitle>This video did not play</PanelTitle>
      <Lines>
        <p>
          It may be away for a moment, or your browser may not play this kind of video. Try again,
          or open the course in another browser. Your progress is kept.
        </p>
        <p>If this keeps happening, tell the person who runs your courses.</p>
      </Lines>
      <TryAgain onReload={onReload} />
    </Panel>
  );
}

function StillLoading({ url, onReload }: Pick<NotesProps, 'url' | 'onReload'>): JSX.Element {
  if (url === null) {
    return (
      <Notice tone="neutral" action={<TryAgain onReload={onReload} />}>
        Still loading. Your connection may be slow.
      </Notice>
    );
  }
  return (
    <Notice tone="neutral">
      Still loading. If it does not start, open it in a new tab. {NOT_COUNTED}{' '}
      <NewTabLink href={url} target="_blank" rel="noopener noreferrer">
        Open the video in a new tab
      </NewTabLink>
    </Notice>
  );
}

interface NotesProps {
  flags: SessionFlags;
  /** The author's address for the video; null for an uploaded one. */
  url: string | null;
  /** The course is already completed, so an ended video needs no explaining. */
  done: boolean;
  onReload: () => void;
}

function Interrupted({ onReload }: { onReload: () => void }): JSX.Element {
  return (
    <Notice tone="warning" action={<TryAgain onReload={onReload} />}>
      The video stopped loading.
    </Notice>
  );
}

/** What the learner should know about the video right now; nothing while all is well. */
export function Notes({ flags, url, done, onReload }: NotesProps): JSX.Element {
  const say = useWords();
  return (
    <>
      {flags.broken === 'interrupted' ? <Interrupted onReload={onReload} /> : null}
      {flags.slow ? <StillLoading url={url} onReload={onReload} /> : null}
      {flags.ended && !done ? <Notice tone="info">{say(ENDED_TOO_SOON)}</Notice> : null}
      {flags.fast ? <Quiet>{say(FASTER)}</Quiet> : null}
    </>
  );
}
