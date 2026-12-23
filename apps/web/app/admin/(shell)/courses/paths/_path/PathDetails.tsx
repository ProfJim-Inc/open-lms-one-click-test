'use client';

import type { LearningPath, PathReport } from '@open-lms/contracts';
import { Lozenge } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { useCoursePicture } from '../../_cover/useCoursePicture';
import * as O from '../../_outline/outline-styles';
import { PATHS_COPY } from '../_copy/paths';
import { PATH_COPY as C } from './path-copy';
import * as S from './styles';

export interface PathDetailsProps {
  path: LearningPath;
  /** Null for someone who may not read progress, or while it could not be read. */
  report: PathReport | null;
  /** Whether anybody has the path. Null for someone who may not see that. */
  isGiven: boolean | null;
}

/** Only what there is: no count of courses before there are any, nor of people before anyone has it. */
export function rowsOf({ path, report }: PathDetailsProps): (readonly [string, number])[] {
  const { courses } = path;
  const drafts = courses.filter(({ published }) => !published).length;
  return [
    ...(courses.length === 0 ? [] : [['Courses', courses.length] as const]),
    ...(drafts === 0 ? [] : [['Drafts', drafts] as const]),
    ...(report === null || report.learners === 0
      ? []
      : ([
          ['Learners', report.learners],
          ['Completed', report.completed],
          ['Overdue', report.overdue],
        ] as const)),
  ];
}

const Standing = ({ isGiven }: { isGiven: boolean }): JSX.Element => (
  <Lozenge tone={isGiven ? 'success' : 'neutral'}>{isGiven ? C.assigned : C.notAssigned}</Lozenge>
);

/** The path's name, what a path is, and how it is going, as a course's details card. */
export function PathDetails(props: PathDetailsProps): JSX.Element {
  const { path, isGiven } = props;
  const picture = useCoursePicture({ title: path.title, thumbnailUrl: null });
  const rows = rowsOf(props);
  return (
    <O.Details role="group" aria-label={C.details}>
      <S.Cover src={picture} alt="" />
      <O.About>
        <S.Head>
          <S.Thumb src={picture} alt="" />
          <S.Named>
            <O.Name as="h1">{path.title}</O.Name>
            {isGiven === null ? null : <Standing isGiven={isGiven} />}
          </S.Named>
        </S.Head>
        <S.What>{PATHS_COPY.what}</S.What>
        <O.Text>{path.description?.trim() || C.noDescription}</O.Text>
        {rows.length === 0 ? null : (
          <O.Rows>
            {rows.map(([term, value]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </O.Rows>
        )}
      </O.About>
    </O.Details>
  );
}
