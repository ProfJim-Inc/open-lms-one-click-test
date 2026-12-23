'use server';

import { CompleteSetup, type Setup } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import type { ApiFailure } from '../../_api/admin-call';
import { loadMe } from '../../_api/me';
import { putSetup } from '../../_api/setup';
import { ADMIN_HOME } from '../_menu/menu';

export type SaveResult =
  { kind: 'saved'; setup: Setup } | { kind: 'name' | 'conflict' | 'refused' | 'failed' };

function problemOf(failure: ApiFailure): SaveResult {
  switch (failure.kind) {
    case 'conflict':
      return { kind: 'conflict' };
    case 'invalid':
      return { kind: failure.paths.includes('body.name') ? 'name' : 'failed' };
    case 'account':
    case 'signed_out':
    case 'forbidden':
      return { kind: 'refused' };
    default:
      return { kind: 'failed' };
  }
}

/** The signed-in organisation may have changed in another tab since the draft was opened. */
export async function saveSetup(organisationId: string, input: unknown): Promise<SaveResult> {
  const parsed = CompleteSetup.safeParse(input);
  if (!parsed.success) {
    const name = parsed.error.issues.some(({ path }) => path[0] === 'name');
    return { kind: name ? 'name' : 'failed' };
  }
  const user = await loadMe();
  if (
    user.kind !== 'ok' ||
    user.me.organisationId !== organisationId ||
    !user.me.permissions.includes('platform.manage')
  ) {
    return { kind: 'refused' };
  }
  const result = await putSetup(parsed.data);
  if (!result.ok) {
    return problemOf(result);
  }
  if (!result.data.completedAt || !result.data.choices) {
    return { kind: 'failed' };
  }
  revalidatePath('/admin/setup');
  revalidatePath(ADMIN_HOME);
  return { kind: 'saved', setup: result.data };
}
