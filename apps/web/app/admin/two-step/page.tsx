import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { loadMe } from '../../_api/me';
import { stateScreen } from '../_entry/state-screen';
import { adminTitle } from '../_guard/admin-page';
import { decideShell } from '../_guard/decide';
import { ADMIN_HOME } from '../_menu/menu';

export const generateMetadata = adminTitle(null);

/**
 * Where sign-in comes back to after the shell sent a person for their one-time code. With admin
 * access they go on to the admin home. Without it they read why, and are never sent to sign-in
 * from here: that is what keeps a sign-in server that asks for no code from looping.
 */
export default async function TwoStepReturnPage(): Promise<ReactNode> {
  const decision = decideShell(await loadMe());
  if (decision.kind === 'shell') {
    redirect(ADMIN_HOME);
  }
  return stateScreen(decision.state);
}
