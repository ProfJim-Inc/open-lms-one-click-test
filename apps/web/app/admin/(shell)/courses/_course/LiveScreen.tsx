'use client';

import { Button, CheckIcon, CopyButton } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useSyncExternalStore, type JSX } from 'react';
import type { Course } from '../../../../_api/course-shape';
import { ActionLink } from '../../../_ui/parts';
import { holdsText, LIVE_COPY as C, metaText } from '../_copy/courses';
import { CoursePicture } from '../_cover/CoursePicture';
import { COURSES_PATH } from '../_list/list-state';
import * as S from './live-styles';
import { coursePath, learnerPath, type CourseCard } from './model';

/** Opens the course page with the enrol dialog already open. */
export const enrolPath = (id: string): string => `${coursePath(id)}?enrol=1`;

export interface LiveScreenProps {
  course: CourseCard;
  canEnrol: boolean;
  /** What is in it. Left out for a course that is one part. */
  counts?: Course['moduleCounts'];
}

const never = () => () => undefined;

/** The address learners open, with a button that copies it. Whole once the browser says where it is. */
function LearnerLink({ id }: { id: string }): JSX.Element {
  const origin = useSyncExternalStore(
    never,
    () => window.location.origin,
    () => '',
  );
  const link = `${origin}${learnerPath(id)}`;
  return (
    <S.LinkRow role="group" aria-label={C.link}>
      <S.LinkText>{link.replace(/^https?:\/\//, '')}</S.LinkText>
      <CopyButton size="sm" text={link} label={C.copyLink} copiedLabel={C.copied} />
    </S.LinkRow>
  );
}

/** What publishing leads to: the course is live, and the next step is people. */
export function LiveScreen({ course, canEnrol, counts }: LiveScreenProps): JSX.Element {
  const router = useRouter();
  const next = canEnrol ? enrolPath(course.id) : coursePath(course.id);
  return (
    <S.Page>
      <S.Said>
        <S.Tick aria-hidden="true">
          <CheckIcon size={34} />
        </S.Tick>
        <S.Eyebrow>{C.eyebrow}</S.Eyebrow>
        <S.Title>{C.title}</S.Title>
        <S.Lead>{canEnrol ? C.canEnrol : C.readOnly}</S.Lead>
      </S.Said>
      <S.CourseCard>
        <CoursePicture course={course} />
        <div>
          <S.Name>{course.title}</S.Name>
          <S.Meta>{counts ? holdsText(counts) : metaText(course)}</S.Meta>
          <LearnerLink id={course.id} />
        </div>
      </S.CourseCard>
      <S.Next>
        <Button size="lg" onClick={() => router.push(next)}>
          {canEnrol ? C.enrol : C.open}
        </Button>
        <ActionLink href={COURSES_PATH}>{C.back}</ActionLink>
      </S.Next>
    </S.Page>
  );
}
