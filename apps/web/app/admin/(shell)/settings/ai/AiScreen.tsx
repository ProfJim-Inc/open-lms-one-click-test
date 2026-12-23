'use client';

import { PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { PageStack } from '../../../_ui/parts';
import { SettingsTabs } from '../../../_ui/settings';
import * as C from './_provider/copy';
import { ProviderSection, type AiProviderView } from './_provider/ProviderSection';

/** Whose AI the install uses. What a coach or roleplay may read is decided on its course's page. */
export function AiScreen({ provider }: { provider: AiProviderView }): JSX.Element {
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={<SettingsTabs current="ai" />}
        title={C.TITLE}
        description={C.DESCRIPTION}
      />
      <ProviderSection view={provider} />
    </PageStack>
  );
}
