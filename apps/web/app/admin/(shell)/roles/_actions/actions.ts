'use server';

import type { Found } from '../../people/_pick/find';
import { findUnits, type UnitPick } from './find-units';
import { changeUnitRole, type UnitRoleResult } from './unit-role';

// Server actions, so Next.js checks that a call comes from this site before it runs. Each
// argument is read again as untrusted input by the function it is handed to.
export async function findUnitsAction(text: unknown, after: unknown): Promise<Found<UnitPick>> {
  return findUnits(text, after);
}

export async function changeUnitRoleAction(
  unitId: unknown,
  userId: unknown,
  change: unknown,
): Promise<UnitRoleResult> {
  return changeUnitRole(unitId, userId, change);
}
