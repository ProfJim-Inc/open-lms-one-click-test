'use client';

import { Button, Notice, PlayIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { Lines, Panel } from './CourseView.styles';
import { Focused } from './Focused';
import {
  CONTINUE_HERE,
  COVER_NOTE,
  HOW_IT_COUNTS,
  LAUNCH_PROBLEM,
  START_LABEL,
  type CoverNote,
} from './package-copy';
import { PackageStage } from './PackageStage';
import { PackageWindow } from './PackageWindow';
import type { PlayerProps } from './players';
import { ProgressBar } from './ProgressBar';
import { shareOf, type Playable } from './use-course';
import { usePackage, type PackageCourse } from './use-package';
import { CoverBox } from './Video.styles';
import { useWords } from './words';

/** The content the learner was in has gone: the note takes its place and its focus. */
function CoverNoteText({ note }: { note: CoverNote }): JSX.Element {
  const say = useWords();
  const { tone, text } = COVER_NOTE[note];
  return (
    <Focused>
      <Notice tone={tone}>{say(text)}</Notice>
    </Focused>
  );
}

function Cover({ course, play }: { course: Playable; play: PackageCourse }): JSX.Element {
  const say = useWords();
  const { note, problem, starting } = play.state;
  return (
    <Panel>
      {note === null ? null : <CoverNoteText note={note} />}
      <CoverBox>
        <Button size="lg" startIcon={<PlayIcon />} loading={starting} onClick={play.begin}>
          {note === 'elsewhere' ? CONTINUE_HERE : say(START_LABEL[course.state])}
        </Button>
      </CoverBox>
      <div role="status">
        {problem === null ? null : <Notice tone="warning">{say(LAUNCH_PROBLEM[problem])}</Notice>}
      </div>
      {course.state === 'completed' ? null : (
        <Lines>
          <p>{say(HOW_IT_COUNTS)}</p>
        </Lines>
      )}
      {course.attempt === null ? null : <ProgressBar value={shareOf(course)} target={null} />}
    </Panel>
  );
}

/** A SCORM, cmi5 or outside tool course: a cover until the learner starts it, then its content. */
export function PackagePlayer({ live }: PlayerProps): JSX.Element {
  const play = usePackage(live);
  const { opening, run } = play.state;
  if (opening === null) {
    return <Cover course={live.course} play={play} />;
  }
  const Open = opening.ownWindow ? PackageWindow : PackageStage;
  return <Open key={run} opening={opening} course={play} live={live} />;
}
