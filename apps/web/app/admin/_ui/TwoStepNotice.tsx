'use client';

import { styled } from '@mui/material/styles';
import type { AdminNeedsCode } from '@open-lms/contracts';
import { Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { AdminIcon } from './AdminIcon';
import { SignInForm } from './StateActions';

const NoticeRow = styled('div')(({ theme }) => ({
  marginBottom: `var(--maker-page-gap, ${theme.maker.space.lg}px)`,
}));

const WAITING = 'You have admin sections waiting.';
const LOCAL =
  'They open when you sign in with a one-time code. If you are not asked for one, ask whoever runs sign-in here.';
// A person checks a school account's device first (docs/deploy.md), so sign-in would ask for no code yet.
const SCHOOL =
  'You signed in through your school or company, so someone has to check your one-time code first. Ask whoever runs sign-in here. If they already have, sign out, then sign in again with a new code.';

export interface TwoStepNoticeProps {
  signInPath: string | null;
  /** How the person signed in. A school account gets no button. */
  account?: AdminNeedsCode;
}

/**
 * Shown above every page to a person who is in with their other roles while their admin role
 * waits for a one-time code. For a local account, sign-in asks for the code, when it is turned
 * on for them, and comes back to the page they are on.
 */
export function TwoStepNotice({
  signInPath,
  account = 'local',
}: TwoStepNoticeProps): JSX.Element | null {
  const school = account === 'school';
  if (signInPath === null && !school) {
    return null;
  }
  const enterCode =
    school || signInPath === null ? undefined : (
      <SignInForm
        path={signInPath}
        label="Enter code"
        button={{ size: 'sm', variant: 'secondary' }}
      />
    );
  return (
    <NoticeRow>
      <Notice icon={<AdminIcon name="shield" />} action={enterCode}>
        <b>{WAITING}</b> {school ? SCHOOL : LOCAL}
      </Notice>
    </NoticeRow>
  );
}
