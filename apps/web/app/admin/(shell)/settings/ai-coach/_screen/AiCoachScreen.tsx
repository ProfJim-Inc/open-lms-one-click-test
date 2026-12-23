'use client';

import { Button, PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { AiCoachView } from '../../../../../_api/ai-coach';
import { PageStack } from '../../../../_ui/parts';
import { SettingsTabs } from '../../../../_ui/settings';
import type { ShellEntry } from '../../../../_ui/shell-model';
import { Outcome } from '../../../brand/_screen/Outcome';
import { AiCoachFields, type InstallCoach } from './AiCoachFields';
import { COPY } from './copy';
import { useAiCoach } from './use-ai-coach';

export interface AiCoachScreenProps {
  entry: ShellEntry;
  current: AiCoachView;
  install: InstallCoach;
}

/** The coach on every learner screen: whether it is there, its name, link and picture. */
export function AiCoachScreen({ entry, current, install }: AiCoachScreenProps): JSX.Element {
  const coach = useAiCoach(current);
  return (
    <PageStack>
      <PageHeader
        title={entry.label}
        description={entry.summary}
        breadcrumbs={<SettingsTabs current={entry.key} />}
        actions={
          <Button
            disabled={!coach.canSave}
            loading={coach.busy}
            busyLabel={COPY.saving}
            onClick={() => void coach.save()}
          >
            {COPY.save}
          </Button>
        }
      />
      <Outcome message={coach.message} />
      <AiCoachFields coach={coach} install={install} />
    </PageStack>
  );
}
