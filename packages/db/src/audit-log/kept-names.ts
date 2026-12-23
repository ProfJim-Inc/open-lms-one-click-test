import { sql } from 'drizzle-orm';
import { storedDetails, type Transaction } from '../audit.js';
import * as schema from '../schema.js';

const e = schema.auditEvents;

/** What keeps its name when it is deleted. The record of that is `<type>.deleted`. */
export const KEEPS_NAME: ReadonlySet<string> = new Set([
  'course',
  'learning_path',
  'unit',
  'group',
]);

interface Gone {
  type: string;
  id: string;
}

const listOf = (values: string[]) => sql`${`{${values.join(',')}}`}`;

/** The names of what is not `named` any more, by `type:id`, as its deletion kept them. */
export async function keptNames(
  tx: Transaction,
  organisationId: string,
  wanted: ReadonlyMap<string, ReadonlySet<string>>,
  named: ReadonlyMap<string, unknown>,
): Promise<Map<string, string>> {
  const asked = [...wanted]
    .filter(([type]) => KEEPS_NAME.has(type))
    .flatMap(([type, ids]) => [...ids].map((id): Gone => ({ type, id })))
    .filter(({ type, id }) => !named.has(`${type}:${id}`));
  if (asked.length === 0) {
    return new Map();
  }
  // The deletion is the last thing that happened to it, so each lookup ends at its first rows.
  const { rows } = (await tx.execute(sql`
    select asked.type as "type", asked.id::text as "id", record.details as "details"
    from unnest(${listOf(asked.map(({ type }) => type))}::text[],
      ${listOf(asked.map(({ id }) => id))}::uuid[]) as asked (type, id)
    cross join lateral (
      select ${e.details} as details from ${e}
      where ${e.organisationId} = ${organisationId} and ${e.targetType} = asked.type
        and ${e.targetId} = asked.id and ${e.action} = asked.type || '.deleted'
      order by ${e.createdAt} desc, ${e.id} desc
      limit 1
    ) as record`)) as unknown as { rows: (Gone & { details: unknown })[] };
  return new Map(
    rows.flatMap(({ type, id, details }): [string, string][] => {
      const { name } = storedDetails(`${type}.deleted`, details);
      return typeof name === 'string' ? [[`${type}:${id}`, name]] : [];
    }),
  );
}
