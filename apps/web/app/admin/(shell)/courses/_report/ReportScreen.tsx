'use client';

import { Breadcrumbs, PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { PageStack, ShellLink } from '../../../_ui/parts';
import { PROGRESS_INTRO_ONE, REPORT_TITLE, THIS_COURSE } from '../_copy/courses';
import type { Abilities } from '../_course/abilities';
import { MissingCourse } from '../_course/CourseScreen';
import { Wrap } from '../_course/styles';
import { LearnersSection } from '../_learners/LearnersSection';
import type { LearnersView } from '../_learners/load';
import { reportPath } from '../_list/areas';
import { PROGRESS_PATH } from '../_list/list-state';

export interface ReportScreenProps {
  /** Null for an address that is not a course's. */
  report: { id: string; title: string | null; view: LearnersView } | null;
  abilities: Abilities;
}

/** One course's progress report: everyone in it, removed people included. */
export function ReportScreen({ report, abilities }: ReportScreenProps): JSX.Element {
  if (report === null || report.view.kind === 'missing') {
    return <MissingCourse back={PROGRESS_PATH} />;
  }
  const { id, view } = report;
  const title = report.title ?? REPORT_TITLE;
  const trail = [{ label: 'Analytics', href: PROGRESS_PATH }, { label: title }];
  const base =
    report.title === null ? `${PROGRESS_PATH}/${id}` : reportPath({ id, title: report.title });
  return (
    <PageStack>
      <PageHeader
        title={<Wrap>{title}</Wrap>}
        description={PROGRESS_INTRO_ONE}
        breadcrumbs={<Breadcrumbs items={trail} linkComponent={ShellLink} />}
      />
      <LearnersSection
        course={{ id, title: report.title ?? THIS_COURSE }}
        view={view}
        base={base}
        abilities={abilities}
      />
    </PageStack>
  );
}
