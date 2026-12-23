import { type ContextField } from '@open-lms/contracts';
import { schema, type Database } from '@open-lms/db';
import { and, eq } from 'drizzle-orm';

const { contextPolicies } = schema;

export interface PolicyKey {
  organisationId: string;
  itemId: string;
}

export interface PolicyRow {
  allowedFields: ContextField[];
  updatedAt: Date;
}

const COLUMNS = {
  allowedFields: contextPolicies.allowedFields,
  updatedAt: contextPolicies.updatedAt,
};

/** The item's stored policy in that organisation, if any. */
export async function findPolicy(db: Database, key: PolicyKey): Promise<PolicyRow | undefined> {
  const [row] = await db
    .select(COLUMNS)
    .from(contextPolicies)
    .where(
      and(
        eq(contextPolicies.organisationId, key.organisationId),
        eq(contextPolicies.itemId, key.itemId),
      ),
    );
  return row;
}
