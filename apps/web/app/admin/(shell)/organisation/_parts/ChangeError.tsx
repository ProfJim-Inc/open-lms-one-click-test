'use client';

import { AlertIcon, Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';

/** Why a change was not made, next to the button that asked for it. */
export function ChangeError({ error }: { error: string | null }): JSX.Element | null {
  return error === null ? null : (
    <Notice role="alert" tone="warning" icon={<AlertIcon />}>
      {error}
    </Notice>
  );
}
