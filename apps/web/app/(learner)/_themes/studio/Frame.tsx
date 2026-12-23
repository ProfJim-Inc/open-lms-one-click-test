'use client';

import type { JSX } from 'react';
import type { ShellProps } from '../types';
import { Account } from './account-context';
import { Shell } from './Shell';

/** The Studio frame, with the account in reach of its menu. */
export function Frame({ account = null, ...shell }: ShellProps): JSX.Element {
  return (
    <Account value={account}>
      <Shell {...shell} />
    </Account>
  );
}
