'use client';

import { Notice } from '@open-lms/maker-ui';
import { use, type JSX } from 'react';
import { HOME_COPY } from './home-copy';
import { ActionLink } from './parts';

const SETUP_PATH = '/admin/setup';

export interface HomeSetup {
  needed: Promise<boolean>;
}

/** Offers unfinished setup. The first visit opens it by itself (see `_guard/open-setup.ts`). */
export function SetupNotice({ needed }: HomeSetup): JSX.Element | null {
  if (!use(needed)) {
    return null;
  }
  return (
    <Notice action={<ActionLink href={SETUP_PATH}>{HOME_COPY.openSetup}</ActionLink>}>
      {HOME_COPY.setup}
    </Notice>
  );
}
