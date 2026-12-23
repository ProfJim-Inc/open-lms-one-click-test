'use client';

import { ArrowRightIcon, CheckCircleIcon, Notice, PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { MyCourse } from '../../_api/my-course';
import { ActionLink, PageStack } from '../../admin/_ui/parts';
import type { AuthPaths } from '../../admin/_ui/StateActions';
import { durationText, KIND_LABEL } from '../_courses/course-row';
import { LocalDate } from '../_courses/LocalDate';
import { MY_COURSES_PATH, MY_COURSES_TITLE } from '../_ui/routes';
import { BackLink, MidwayMessage, OpenFailed } from './CourseParts';
import { Description, DoneBanner } from './CourseView.styles';
import { PLAYERS } from './players';
import { useCourse, type Playable } from './use-course';

export interface CourseViewProps {
  course: MyCourse;
  paths: AuthPaths;
  /** The new tab of "Open the page" was sent back here: the page did not open. */
  openFailed?: boolean;
}

const facts = ({ course }: Playable): string =>
  [course.kind === null ? null : KIND_LABEL[course.kind], durationText(course.durationSeconds)]
    .filter(Boolean)
    .join(' · ');

/** Announced when it appears, without moving focus: the learner may still be watching. */
function Completed({ course }: { course: Playable }): JSX.Element {
  const done = course.state === 'completed';
  return (
    <>
      <div role="status">
        {done ? (
          <DoneBanner>
            <CheckCircleIcon size={20} />
            <b>Course completed</b>
            {course.completedAt === null ? null : (
              <span>
                on <LocalDate iso={course.completedAt} />
              </span>
            )}
          </DoneBanner>
        ) : null}
      </div>
      {done ? (
        <ActionLink href={MY_COURSES_PATH}>
          Back to {MY_COURSES_TITLE}
          <ArrowRightIcon />
        </ActionLink>
      ) : null}
    </>
  );
}

/** One course: what it is, how far the learner is, and the player for its kind. */
export function CourseView({ course: source, paths, openFailed = false }: CourseViewProps) {
  const live = useCourse(source);
  if (live.midway !== null) {
    return <MidwayMessage midway={live.midway} paths={paths} />;
  }
  const { course } = live;
  // Only a course with content can be launched; one completed before it had any is shown as done.
  const { kind } = course.course;
  const Player = course.available && kind !== null ? PLAYERS[kind] : null;
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={<BackLink />}
        title={course.course.title}
        description={facts(course)}
      />
      {course.course.description ? <Description>{course.course.description}</Description> : null}
      <Completed course={course} />
      {openFailed && course === source ? <OpenFailed /> : null}
      {Player ? (
        <Player live={live} paths={paths} />
      ) : (
        <Notice tone="neutral">This course is no longer available.</Notice>
      )}
    </PageStack>
  );
}
