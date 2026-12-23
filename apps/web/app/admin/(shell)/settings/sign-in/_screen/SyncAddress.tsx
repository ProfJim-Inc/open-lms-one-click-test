'use client';

import { Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ADDRESS } from '../_copy/sync';
import { Copyable } from './Copyable';

/** The address a directory sends its changes to, to copy; or how to find it when it is not known. */
export function SyncAddress({ address }: { address: string | null }): JSX.Element {
  if (address === null) {
    return <Notice tone="neutral">{ADDRESS.unknown}</Notice>;
  }
  return <Copyable label={ADDRESS.label} value={address} copy={ADDRESS.copy} />;
}
