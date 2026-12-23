import { sql } from 'drizzle-orm';
import { type Transaction } from './audit.js';
import { changeByHand, isBusy } from './change-by-hand.js';
import { faultOf } from './db-fault.js';
import { type Database } from './sign-in.js';

export type UnitRefusalReason =
  | 'not_found'
  | 'parent_not_found'
  | 'synced'
  | 'name_taken'
  | 'division_under_team'
  | 'holds_division'
  | 'inside_itself'
  | 'too_deep'
  | 'in_use'
  | 'busy';

export interface UnitInUse {
  children: number;
  members: number;
  roles: number;
  mappings: number;
  rules: number;
  paths: number;
}

export interface UnitRefusal {
  refused: UnitRefusalReason;
  /** With `synced`: what keeps the unit. */
  source?: string;
  /** With `in_use`: what still hangs on the unit. */
  inUse?: UnitInUse;
}

const BY_CONSTRAINT = new Map<string, UnitRefusalReason>([
  ['org_units_no_loop', 'inside_itself'],
  ['org_units_not_own_parent', 'inside_itself'],
  ['org_unit_ancestors_max_depth', 'too_deep'],
  ['org_units_manual_top_name', 'name_taken'],
  ['org_units_manual_sibling_name', 'name_taken'],
  ['org_units_parent_organisation_fk', 'parent_not_found'],
]);

function refusalOf(err: unknown): UnitRefusalReason | undefined {
  if (isBusy(err)) {
    return 'busy';
  }
  const { constraint } = faultOf(err);
  return constraint === undefined ? undefined : BY_CONSTRAINT.get(constraint);
}

/**
 * Runs one change to the tree made by hand. It takes the tree lock before anything else, as the
 * triggers do for every other writer, so what it checks still holds when it writes. What the
 * database refuses (a loop, too deep, a name taken at the same moment) comes back as a refusal.
 */
export async function changeTree<T>(
  db: Database,
  change: (tx: Transaction) => Promise<T | UnitRefusal>,
): Promise<T | UnitRefusal> {
  try {
    return await changeByHand(db, async (tx) => {
      await tx.execute(sql`select org_unit_tree_lock()`);
      return change(tx);
    });
  } catch (err) {
    const refused = refusalOf(err);
    if (refused === undefined) {
      throw err;
    }
    return { refused };
  }
}
