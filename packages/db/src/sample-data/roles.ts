import { type roleAssignments } from '../schema.js';
import { daysBefore, type SampleOptions } from './context.js';
import { SAMPLE_ORGANISATION_ID, sampleId } from './ids.js';
import { hasLeft, inFirstDays } from './people.js';
import { unitId } from './units.js';

type NewRole = typeof roleAssignments.$inferInsert;

interface Held {
  person: number;
  role: string;
  /** Over this one unit; over the whole organisation when missing. */
  unit?: string;
  /** Who gave the role, when it was not given by hand. */
  source?: string;
}

/**
 * Roles are held only among the first 50, whatever the number of people. The one IT admin is
 * person 0, who has never signed in: see `DOORS` in people.ts.
 */
export const HELD: readonly Held[] = [
  { person: 0, role: 'it_admin' },
  { person: 1, role: 'admin' },
  { person: 2, role: 'author' },
  { person: 3, role: 'manager' },
  { person: 4, role: 'manager', unit: 'care' },
  { person: 7, role: 'admin' },
  { person: 7, role: 'author' },
  { person: 8, role: 'author' },
  { person: 9, role: 'author' },
  // Still on record for someone who has left.
  { person: 11, role: 'manager' },
  { person: 12, role: 'manager' },
  // The same role from a second source: each source takes away only its own.
  { person: 12, role: 'manager', source: 'sign-in-group' },
  { person: 14, role: 'manager' },
  { person: 15, role: 'manager', unit: 'field' },
  { person: 16, role: 'manager', unit: 'north' },
  { person: 28, role: 'manager', unit: 'south' },
  { person: 32, role: 'manager', unit: 'design' },
  { person: 36, role: 'manager', unit: 'engineering' },
  { person: 36, role: 'manager', unit: 'platform' },
  { person: 17, role: 'auditor' },
];

export function* roles({ today }: SampleOptions): Generator<NewRole> {
  for (const [index, held] of HELD.entries()) {
    yield {
      id: sampleId('role', index),
      organisationId: SAMPLE_ORGANISATION_ID,
      userId: sampleId('person', held.person),
      role: held.role,
      orgUnitId: held.unit ? unitId(held.unit) : null,
      source: held.source ?? 'manual',
      // Given in the last weeks, or in their first days to someone who has since left.
      createdAt: daysBefore(
        today,
        hasLeft(held.person) ? inFirstDays(held.person, index, 61) : 20 - index,
        18 * 60,
      ),
    };
  }
}
