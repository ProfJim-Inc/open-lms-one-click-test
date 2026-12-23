'use server';

import { changeUnit, type UnitChangeResult } from './change';
import { changeMember, type MemberResult } from './member';

// A server action, so Next.js checks that a call comes from this site before it runs. The
// argument is typed for the screens only: it is read again as untrusted input.
export async function changeUnitAction(action: unknown): Promise<UnitChangeResult> {
  return changeUnit(action);
}

export async function changeMemberAction(
  unitId: unknown,
  userId: unknown,
  change: unknown,
): Promise<MemberResult> {
  return changeMember(unitId, userId, change);
}
