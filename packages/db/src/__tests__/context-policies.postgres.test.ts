import { expect, it } from 'vitest';
import { type ContextFieldName, type ContextPolicyChange } from '../audit-context.js';
import { saveContextPolicy } from '../context-policies.js';
import { auditEvents, contextPolicies, organisations } from '../schema.js';
import { openRealPostgres } from './real-postgres.js';

// The in-process database has one connection, so two saves at once need a real Postgres.
const url = process.env.TEST_POSTGRES_URL;
const ROUNDS = 20;

const PAIRS: [ContextFieldName, ContextFieldName][] = [
  ['role', 'team'],
  ['deals', 'docs'],
];

it.skipIf(!url)(
  'when two admins save at once, each record starts from what the earlier one left',
  async () => {
    const { db, close } = await openRealPostgres(url ?? '', 'context_policies');
    try {
      const [{ id: organisationId }] = await db
        .insert(organisations)
        .values({ name: 'Training' })
        .returning();
      const itemId = crypto.randomUUID();
      const save = (allowedFields: ContextFieldName[]) =>
        saveContextPolicy(
          db,
          { id: crypto.randomUUID(), organisationId, requestId: null },
          { itemId, allowedFields },
        );
      const seen = new Set<string>();
      let before: ContextFieldName[] = [];
      // The first round makes the row; the later ones change it.
      for (let round = 0; round < ROUNDS; round += 1) {
        const [one, two] = PAIRS[round % PAIRS.length];
        await Promise.all([save([one]), save([two])]);

        const fresh = (await db.select().from(auditEvents)).filter(({ id }) => !seen.has(id));
        fresh.forEach(({ id }) => seen.add(id));
        const records = fresh.map((event) => event.details as ContextPolicyChange);
        const [policy] = await db.select().from(contextPolicies);
        const [last] = policy.allowedFields;
        const first = last === one ? two : one;
        expect(records).toHaveLength(2);
        expect(records).toContainEqual({ allowedFields: [first], previousAllowedFields: before });
        expect(records).toContainEqual({ allowedFields: [last], previousAllowedFields: [first] });
        before = policy.allowedFields;
      }
    } finally {
      await close();
    }
  },
  60_000,
);
