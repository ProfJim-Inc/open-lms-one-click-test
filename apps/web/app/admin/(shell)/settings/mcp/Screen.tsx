'use client';
import type { McpSettings } from '@open-lms/contracts';
import { PageHeader } from '@open-lms/maker-ui';
import { ProblemCard } from '../../../_list/ProblemCard';
import type { ListProblem } from '../../../_list/problem';
import { SettingsTabs } from '../../../_ui/settings';
import { PageStack } from '../../../_ui/parts';
import type { ShellEntry } from '../../../_ui/shell-model';
import { Controls } from './Controls';
import { Guide } from './Guide';

type View = { settings: McpSettings } | { problem: ListProblem };
export function Screen({ entry, view }: { entry: ShellEntry; view: View }) {
  return (
    <PageStack>
      <PageHeader
        title={entry.label}
        description={entry.summary}
        breadcrumbs={<SettingsTabs current={entry.key} />}
        actions={<Guide />}
      />
      {'settings' in view ? (
        <Controls key={JSON.stringify(view.settings)} settings={view.settings} />
      ) : (
        <ProblemCard rows="MCP settings" clearHref={entry.path} problem={view.problem} />
      )}
    </PageStack>
  );
}
