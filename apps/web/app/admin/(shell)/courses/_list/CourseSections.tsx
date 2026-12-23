'use client';

import { ArrowRightIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { SectionHead, SectionTitle, SeeAll } from '../../../_ui/home-styles';
import type { CourseCard } from '../_course/model';
import { LIST_COPY as C, sectionCount } from '../_copy/courses';
import { CourseGrid } from './CourseGrid';
import { listHref, withFilters, type ListState } from './list-state';
import type { CourseSection } from './load';
import * as S from './styles';

export interface CourseSectionsProps {
  sections: readonly CourseSection[];
  state: ListState;
  base: string;
  busy: boolean;
  hrefOf: (course: CourseCard) => string;
}

/** The first courses of each category under its name, with the way to the rest. */
export function CourseSections(props: CourseSectionsProps): JSX.Element {
  const { sections, state, base, busy, hrefOf } = props;
  return (
    <S.Sections>
      {sections.map(({ category, count, courses }) => {
        const name = category ?? C.noCategory;
        return (
          <S.Section key={category ?? ''} aria-label={name}>
            <SectionHead>
              <S.SectionName>
                <SectionTitle>{name}</SectionTitle>
                <S.Count>{sectionCount(count)}</S.Count>
              </S.SectionName>
              {count > courses.length || count > S.WIDE_COLUMNS ? (
                <SeeAll
                  href={listHref(withFilters(state, { category: category ?? '' }), base)}
                  aria-label={`${C.seeAll}: ${name}`}
                >
                  {C.seeAll}
                  <ArrowRightIcon size={16} />
                </SeeAll>
              ) : null}
            </SectionHead>
            <CourseGrid oneRow label={name} courses={courses} busy={busy} hrefOf={hrefOf} />
          </S.Section>
        );
      })}
    </S.Sections>
  );
}
