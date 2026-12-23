'use client';

import type { LaunchResponse } from '@open-lms/contracts';
import { Button, Notice, PlayIcon } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState, type JSX } from 'react';
import { isTransient, type ClientResult } from '../_client/learner-api';
import { launchAlone } from '../_player/launch-alone';
import type { Stopped } from '../_player/reporter';
import { Lines, Panel } from './CourseView.styles';
import type { PlayerProps } from './players';
import { ProgressBar } from './ProgressBar';
import { shareOf, type LivePlayable, type Playable } from './use-course';
import { Focused } from './Focused';
import { CoverBox } from './Video.styles';
import { VideoStage, type VideoLaunch } from './VideoStage';
import { useWords } from './words';

type CoverNote = 'taken_over' | 'elsewhere';

const START_LABEL: Readonly<Record<Playable['state'], string>> = {
  not_started: 'Start the video',
  in_progress: 'Continue the video',
  completed: 'Watch again',
};

interface StartState {
  /** The launch being played; null while the cover shows. */
  launch: VideoLaunch | null;
  /** Counts launches, so each one gets a player of its own. */
  run: number;
  status: 'idle' | 'starting' | 'failed';
  /** Why the player went back to its cover. */
  note: CoverNote | null;
}

const COVER: StartState = { launch: null, run: 0, status: 'idle', note: null };

const isVideo = (launched: LaunchResponse): launched is VideoLaunch =>
  launched.content.kind === 'video';

function afterLaunch(now: StartState, result: ClientResult<LaunchResponse>): StartState {
  if (!result.ok) {
    return { ...now, status: isTransient(result.failure) ? 'failed' : 'idle' };
  }
  return {
    ...now,
    status: 'idle',
    launch: isVideo(result.data) ? result.data : null,
    run: now.run + 1,
  };
}

/** The launch happens on the learner's press, never while the page is drawn. */
function useVideoStart(live: LivePlayable) {
  const router = useRouter();
  const [state, setState] = useState(COVER);
  const busy = useRef(false);
  const conflicts = useRef(0);
  const { at, launch, took, fail, refresh } = live;
  const begin = useCallback(async () => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    setState((now) => ({ ...now, launch: null, status: 'starting', note: null }));
    // A launch makes the server count from a new player, so a tab still playing saves first.
    const result = await launchAlone(at, launch);
    busy.current = false;
    setState((now) => afterLaunch(now, result));
    if (!result.ok) {
      return isTransient(result.failure) ? undefined : fail(result.failure);
    }
    return isVideo(result.data) ? took(result.data.attempt) : router.refresh();
  }, [at, launch, fail, took, router]);
  const takenOver = useCallback(() => setState({ ...COVER, note: 'taken_over' }), []);
  const superseded = useCallback(() => {
    setState({ ...COVER, note: 'elsewhere' });
    void refresh();
  }, [refresh]);
  const changed = useCallback(
    (stopped: Stopped) => {
      conflicts.current += 1;
      // The course changed under the player: one fresh launch settles it, a second is a fault.
      return conflicts.current > 1 ? fail(stopped) : void begin();
    },
    [begin, fail],
  );
  return { state, begin, takenOver, superseded, changed };
}

type Start = ReturnType<typeof useVideoStart>;

function Cover({ course, start }: { course: Playable; start: Start }): JSX.Element {
  const { completion } = course.course;
  const toWatch = completion?.rule === 'watched_share' && course.state !== 'completed';
  const percent = toWatch ? completion.percent : null;
  const { status, note } = start.state;
  return (
    <Panel>
      <CoverBox>
        <Button
          size="lg"
          startIcon={<PlayIcon />}
          loading={status === 'starting'}
          onClick={() => void start.begin()}
        >
          {note === 'elsewhere' ? 'Continue here' : START_LABEL[course.state]}
        </Button>
      </CoverBox>
      <Lines>
        {percent === null ? null : <p>It is completed once you have watched {percent}% of it.</p>}
        <p>Only time the video really plays counts. Skipping ahead or playing faster adds none.</p>
      </Lines>
      {course.attempt === null ? null : <ProgressBar value={shareOf(course)} target={percent} />}
      <CoverNoteText note={note} />
      {status === 'failed' ? (
        <Notice tone="warning">The video could not start. Try again.</Notice>
      ) : null}
    </Panel>
  );
}

function CoverNoteText({ note }: { note: CoverNote | null }): JSX.Element | null {
  const say = useWords();
  if (note === 'taken_over') {
    return <Notice tone="info">{say('This course carried on in another tab.')}</Notice>;
  }
  // The video the learner was watching has gone: the note takes its place and its focus.
  return note === 'elsewhere' ? (
    <Focused>
      <Notice tone="info">
        {say('This course was opened again somewhere else, so time here is no longer counted.')}
      </Notice>
    </Focused>
  ) : null;
}

/** A video course: a cover until the learner starts it, then the browser's own player. */
export function VideoPlayer({ live, paths }: PlayerProps): JSX.Element {
  const start = useVideoStart(live);
  const { launch: launched, run } = start.state;
  if (launched === null) {
    return <Cover course={live.course} start={start} />;
  }
  return (
    <VideoStage
      key={run}
      launch={launched}
      live={live}
      paths={paths}
      onTakenOver={start.takenOver}
      onConflict={start.changed}
      onSuperseded={start.superseded}
    />
  );
}
