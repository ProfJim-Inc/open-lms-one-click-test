'use client';

import { useId, type JSX, type ReactNode } from 'react';
import { Curriculum, type CurriculumProps } from './Curriculum';
import { DetailsCard, type DetailsCardProps } from './DetailsCard';
import { TitleRow } from './module-styles';
import * as S from './outline-styles';

export interface CourseOutlineProps extends DetailsCardProps, Pick<CurriculumProps, 'problem'> {
  /** The way to change what it is made of, for someone who can. */
  editContent?: ReactNode;
}

/**
 * A course at a glance: its curriculum, and its details beside it. The course's page and the last
 * step of a new course are both this, so what is previewed is what is there afterwards.
 */
export function CourseOutline(props: CourseOutlineProps): JSX.Element {
  const id = useId();
  return (
    <S.Outline>
      <DetailsCard {...props} />
      <TitleRow>
        <S.Title id={id}>Curriculum</S.Title>
        {props.editContent}
      </TitleRow>
      <Curriculum modules={props.modules} labelledBy={id} problem={props.problem} />
    </S.Outline>
  );
}
