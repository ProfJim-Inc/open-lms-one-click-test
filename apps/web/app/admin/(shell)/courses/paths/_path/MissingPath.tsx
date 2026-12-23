'use client';

import { AlertIcon, EmptyState, PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ActionLink, Card, PageStack } from '../../../../_ui/parts';
import { PATHS_COPY as C } from '../_copy/paths';
import { PATHS_PATH } from '../_list/list-state';

/** Said by the page for a path that is not there, whoever asks. */
export function MissingPath({ back = PATHS_PATH }: { back?: string }): JSX.Element {
  return (
    <PageStack>
      <PageHeader title={C.missingTitle} />
      <Card>
        <EmptyState
          icon={<AlertIcon />}
          title={C.missingBody}
          action={<ActionLink href={back}>{C.back}</ActionLink>}
        />
      </Card>
    </PageStack>
  );
}
