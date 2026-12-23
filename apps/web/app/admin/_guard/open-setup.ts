import 'server-only';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import type { Me } from '../../_api/me';
import { fetchSetup } from '../../_api/setup';
import { SETUP_PATH } from '../_entry/copy';
import { setupOpenedCookie } from '../setup/first-visit';
import { isAdminHome } from './admin-home-request';

const WAIT_MS = 1500;

/** Whether setup is unfinished. The layout and Home share one call. */
export const needsSetup = cache(async (): Promise<boolean> => {
  try {
    const answer = await fetchSetup();
    return answer.ok && answer.data.completedAt === null;
  } catch {
    return false;
  }
});

/** Setup is optional, so a slow answer must not hold up Home. */
async function needsSetupSoon(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), WAIT_MS);
  });
  try {
    return await Promise.race([needsSetup(), late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends someone who opens Home for the first time to unfinished setup. The layout calls this
 * before it draws anything, so Home does not show for a moment first. Home calls it as well, for
 * someone who comes from another admin page.
 */
export async function openSetupFirst(me: Me): Promise<void> {
  if (!me.permissions.includes('platform.manage') || !isAdminHome(await headers())) {
    return;
  }
  const opened = (await cookies()).get(setupOpenedCookie(me.organisationId)) !== undefined;
  if (!opened && (await needsSetupSoon())) {
    redirect(SETUP_PATH);
  }
}
