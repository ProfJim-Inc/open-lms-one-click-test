'use client';

import { PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { ListProblem } from '../../../../_list/problem';
import { ProblemCard } from '../../../../_list/ProblemCard';
import { PageStack } from '../../../../_ui/parts';
import { SettingsTabs } from '../../../../_ui/settings';
import type { ShellEntry } from '../../../../_ui/shell-model';

/** The saved coach could not be read, so there is nothing safe to change. */
export function AiCoachProblem(props: { entry: ShellEntry; problem: ListProblem }): JSX.Element {
  const { entry, problem } = props;
  return (
    <PageStack>
      <PageHeader title={entry.label} breadcrumbs={<SettingsTabs current={entry.key} />} />
      <ProblemCard rows="AI coach settings" clearHref={entry.path} problem={problem} />
    </PageStack>
  );
}
