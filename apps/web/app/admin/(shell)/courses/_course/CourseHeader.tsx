'use client';

import { Breadcrumbs, CopyButton, Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { Course } from '../../../../_api/course-shape';
import { isPackageKind } from '../../../../_api/package-kind';
import { ActionLink, ShellLink } from '../../../_ui/parts';
import { LIVE_COPY, STATE_COPY } from '../_copy/courses';
import { HIDDEN_COPY, hiddenText } from '../_copy/hidden';
import { COURSES_PATH } from '../_list/list-state';
import { PACKAGE_COPY } from '../_package/package-copy';
import { packagePath } from '../_package/paths';
import { videoPath } from '../_upload/paths';
import { UPLOAD_COPY } from '../_upload/upload-copy';
import {
  canPublish,
  contentPath,
  editPath,
  publishPath,
  type CourseState,
  type LearnerCounts,
} from './model';
import { PublishControl, PublishMessage } from './PublishControl';
import * as S from './styles';
import { useCopyLink } from './useCopyLink';
import { usePublish } from './usePublish';

export const Trail = ({ current }: { current: string }): JSX.Element => (
  <Breadcrumbs
    items={[{ label: 'Courses', href: COURSES_PATH }, { label: current }]}
    linkComponent={ShellLink}
  />
);

/** What has to be added before the course can be published. Other changes start at its details. */
const EDIT_LABEL: Readonly<Partial<Record<CourseState, string>>> = {
  needs_length: 'Add the length',
  no_content: 'Add a link or video',
};
const ADD_CONTENT = 'Add content';

/** Who does not see the course, and what is in the way of publishing it. Usually nothing. */
function Standing({ course, state, counts }: CourseHeaderProps): JSX.Element | null {
  const hidden = hiddenText({ state, counts });
  const missing = state === 'needs_length' || state === 'no_content';
  if (hidden === null && !missing) {
    return null;
  }
  const publish = canPublish(state) ? (
    <ActionLink href={publishPath(course.id)}>{HIDDEN_COPY.publish}</ActionLink>
  ) : undefined;
  return (
    <Notice tone="info" action={publish}>
      {hidden === null ? null : <b>{hidden}. </b>}
      {missing ? STATE_COPY[state].meaning : HIDDEN_COPY.next}
    </Notice>
  );
}

interface Way {
  label: string;
  href: string;
}

/** The upload that fits: a package into an empty course, or a new one for the one it has. */
const uploadInto = ({ id, content }: Course): Way[] => {
  const href = packagePath(id);
  if (content === null) {
    return [{ label: PACKAGE_COPY.upload, href }];
  }
  return isPackageKind(content.kind) ? [{ label: PACKAGE_COPY.replace, href }] : [];
};

/** A video file goes into a course that is one part, or has nothing in it yet. */
const videoInto = ({ id, content, moduleCounts }: Course): Way[] => {
  const href = videoPath(id);
  if (content === null) {
    return moduleCounts ? [] : [{ label: UPLOAD_COPY.upload, href }];
  }
  return content.kind === 'video' ? [{ label: UPLOAD_COPY.replace, href }] : [];
};

export interface CourseHeaderProps {
  course: Course;
  state: CourseState;
  /** What it opens is changed on the page of its modules. Not so for a course that is one part. */
  hasModules: boolean;
  /** How many learners it has, for a draft. Null or left out when that is not known. */
  counts?: LearnerCounts | null;
}

/** What to do next with what the course opens, for as long as something is missing or to replace. */
function waysOf({ course, state, hasModules }: CourseHeaderProps): Way[] {
  const needed = EDIT_LABEL[state];
  if (hasModules) {
    const label = state === 'no_content' ? ADD_CONTENT : needed;
    const add = label ? [{ label, href: contentPath(course.id) }] : [];
    return [...add, ...videoInto(course)];
  }
  const edit = needed ? [{ label: needed, href: editPath(course.id) }] : [];
  return [...videoInto(course), ...uploadInto(course), ...edit];
}

/** The way back, and what can be done with the course. Its name is on its details card. */
export function CourseHeader(props: CourseHeaderProps): JSX.Element {
  const { course, state } = props;
  const publishing = usePublish(course.id);
  const { copying, refused } = useCopyLink(course.id);
  const live = state === 'published';
  return (
    <>
      <S.TopRow>
        <Trail current={course.title} />
        <S.HeaderActions>
          {waysOf(props).map(({ label, href }) => (
            <ActionLink key={href} href={href}>
              {label}
            </ActionLink>
          ))}
          {live ? (
            <CopyButton {...copying} label={LIVE_COPY.copyLink} copiedLabel={LIVE_COPY.copied} />
          ) : null}
          <PublishControl id={course.id} state={state} publishing={publishing} />
        </S.HeaderActions>
      </S.TopRow>
      <S.Messages>
        <Standing {...props} />
        <PublishMessage outcome={publishing.outcome} />
        {live && refused ? (
          <div role="alert">
            <Notice tone="warning">{refused}</Notice>
          </div>
        ) : null}
      </S.Messages>
    </>
  );
}
