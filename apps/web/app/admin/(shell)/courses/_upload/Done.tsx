'use client';

import { ArrowRightIcon } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX } from 'react';
import type { Course } from '../../../../_api/course-shape';
import { ActionLink } from '../../../_ui/parts';
import { readableTime } from '../_course/facts';
import { coursePath } from '../_course/model';
import { readableSize } from './amounts';
import * as S from './styles';
import { UPLOAD_COPY as C } from './upload-copy';

function aboutFile({ content }: Course): string {
  if (content?.kind !== 'video' || content.file === null) {
    return '';
  }
  const { fileName, byteSize, durationSeconds } = content.file;
  return `${fileName}, ${readableTime(durationSeconds)}, ${readableSize(byteSize)}`;
}

/** The upload is over: what the course has now, and the way there. */
export function Done({ course }: { course: Course }): JSX.Element {
  const title = useRef<HTMLHeadingElement>(null);
  // The buttons that had focus are gone.
  useEffect(() => title.current?.focus(), []);
  return (
    <S.Body>
      <S.Title ref={title} tabIndex={-1}>
        {C.doneTitle}
      </S.Title>
      <S.FileName>{aboutFile(course)}</S.FileName>
      <div>
        <ActionLink href={coursePath(course.id)}>
          {C.toCourse}
          <ArrowRightIcon />
        </ActionLink>
      </div>
    </S.Body>
  );
}
