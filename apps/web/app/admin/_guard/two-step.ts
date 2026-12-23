import type { Me, MeResult } from '../../_api/me';
import { hasAdminAccess } from '../_menu/access';
import { ADMIN_MENU, type AdminMenuGroup } from '../_menu/menu';

/**
 * Where sign-in comes back to after the admin area sent a person for their one-time code. It
 * sits outside the shell and never sends anyone on, so a sign-in that asks for no code ends there.
 */
export const TWO_STEP_RETURN_PATH = '/admin/two-step';

export type TwoStepStep = 'none' | 'sign_in_again' | 'notice';

/** What to do when the API holds a person's admin role back until they enter a one-time code. */
export function decideTwoStep(
  result: MeResult,
  menu: readonly AdminMenuGroup[] = ADMIN_MENU,
): TwoStepStep {
  const heldBack = result.kind === 'ok' ? result.me.adminNeedsCode : undefined;
  if (result.kind !== 'ok' || heldBack === undefined) {
    return 'none';
  }
  if (hasAdminAccess(result.me, menu)) {
    return 'notice';
  }
  // A school account's code is checked by a person first (docs/sign-in-saml.md), so it is not sent.
  return heldBack === 'local' ? 'sign_in_again' : 'none';
}

/**
 * Whether to offer a way into the admin area. A person whose admin role is held back gets one too:
 * the admin area is where they are asked for the code, or told who can help.
 */
export const offersAdminArea = (me: Me): boolean =>
  hasAdminAccess(me) || me.adminNeedsCode !== undefined;

/** The address of that one try at sign-in. */
export const twoStepSignInPath = (signInPath: string): string =>
  `${signInPath}?returnTo=${encodeURIComponent(TWO_STEP_RETURN_PATH)}`;
