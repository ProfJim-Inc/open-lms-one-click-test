'use client';

import { Breadcrumbs, PageHeader, type BreadcrumbItem } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ProblemCard } from '../../../../_list/ProblemCard';
import { PageStack, ShellLink } from '../../../../_ui/parts';
import { Wrap } from '../../_course/styles';
import { PATHS_COPY as C, standingText } from '../_copy/paths';
import type { PathLearnersView } from '../_learners/load';
import { PathLearners } from '../_learners/PathLearners';
import { PATH_REPORTS_PATH, pathReportHref } from '../_list/list-state';
import { MissingPath } from '../_path/MissingPath';

/** How everyone on one path is doing, for someone who does not manage courses. */
export function PathReport({ view }: { view: PathLearnersView }): JSX.Element {
  if (view.kind === 'missing') {
    return <MissingPath back={PATH_REPORTS_PATH} />;
  }
  const title = view.kind === 'learners' ? view.report.title : C.one;
  const trail: BreadcrumbItem[] = [{ label: C.title, href: PATH_REPORTS_PATH }, { label: title }];
  return (
    <PageStack>
      <PageHeader
        title={<Wrap>{title}</Wrap>}
        description={view.kind === 'learners' ? standingText(view.report) : undefined}
        breadcrumbs={<Breadcrumbs items={trail} linkComponent={ShellLink} />}
      />
      {view.kind === 'problem' ? (
        <ProblemCard problem={view.problem} rows={C.rows} clearHref={PATH_REPORTS_PATH} />
      ) : (
        <PathLearners view={view} base={pathReportHref(view.report.id)} />
      )}
    </PageStack>
  );
}
