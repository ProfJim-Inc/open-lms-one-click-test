'use client';

import { EmptyState, ExpandIcon, PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ProblemCard } from '../../../../_list/ProblemCard';
import { Card, PageStack } from '../../../../_ui/parts';
import { SettingsTabs } from '../../../../_ui/settings';
import type { ShellEntry } from '../../../../_ui/shell-model';
import { OFF, ROWS } from '../_copy/screen';
import type { ToolsView } from '../_state/load';
import { ToolsCard } from './ToolsCard';

export interface ToolsScreenProps {
  entry: ShellEntry;
  view: ToolsView;
  canMakeCourse: boolean;
}

function Body({ entry, view, canMakeCourse }: ToolsScreenProps): JSX.Element {
  if (view.kind === 'list') {
    return <ToolsCard {...view} canMakeCourse={canMakeCourse} />;
  }
  if (view.kind === 'problem') {
    return <ProblemCard rows={ROWS} clearHref={entry.path} problem={view.problem} />;
  }
  return (
    <Card>
      <EmptyState icon={<ExpandIcon />} {...OFF} />
    </Card>
  );
}

/** Settings > Outside tools: the learning tools outside this LMS that a course can open. */
export function ToolsScreen(props: ToolsScreenProps): JSX.Element {
  const { entry } = props;
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={<SettingsTabs current={entry.key} />}
        title={entry.label}
        description={entry.summary}
      />
      <Body {...props} />
    </PageStack>
  );
}
