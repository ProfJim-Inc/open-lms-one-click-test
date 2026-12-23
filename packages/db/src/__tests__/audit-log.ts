import { sql } from 'drizzle-orm';
import { listAuditEvents, type AuditFilter } from '../audit-log/index.js';
import * as schema from '../schema.js';
import { type TestDb } from './test-db.js';

export interface SeededEvent {
  at?: string;
  action?: string;
  actorType?: 'person' | 'scim_token';
  actorId?: string | null;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  requestId?: string | null;
}

/** A row written straight to the table, at the time given, so tests decide the order. */
export async function seedEvent(db: TestDb, org: string, event: SeededEvent = {}): Promise<string> {
  const [row] = await db
    .insert(schema.auditEvents)
    .values({
      organisationId: org,
      actorType: event.actorType ?? 'person',
      actorId: event.actorId === undefined ? crypto.randomUUID() : event.actorId,
      action: event.action ?? 'person.created',
      targetType: event.targetType ?? 'person',
      targetId: event.targetId ?? crypto.randomUUID(),
      details: event.details ?? {},
      requestId: event.requestId ?? null,
      ...(event.at && { createdAt: sql`${event.at}::timestamptz` }),
    })
    .returning({ id: schema.auditEvents.id });
  return row.id;
}

export async function seedToken(
  db: TestDb,
  org: string,
  overrides: { label?: string | null; revoked?: boolean } = {},
): Promise<string> {
  const [token] = await db
    .insert(schema.scimTokens)
    .values({
      organisationId: org,
      label: overrides.label === undefined ? 'Directory sync' : overrides.label,
      tokenHash: 'a'.repeat(64),
      ...(overrides.revoked && { revokedAt: sql`now()` }),
    })
    .returning({ id: schema.scimTokens.id });
  return token.id;
}

const PAGE = 50;

/** A page, failing the test when the search was refused. */
export async function pageOf(db: TestDb, org: string, filter: Partial<AuditFilter> = {}) {
  const outcome = await listAuditEvents(db, org, { limit: PAGE, ...filter });
  if (!('page' in outcome)) {
    throw new Error(`refused: ${outcome.refused}`);
  }
  return outcome.page;
}

/** Every row a filter finds, read a page at a time, as a client would. */
export async function walk(db: TestDb, org: string, filter: Partial<AuditFilter>, limit: number) {
  const ids: string[] = [];
  let after: AuditFilter['after'];
  for (let pages = 0; pages < 1000; pages++) {
    const page = await pageOf(db, org, { ...filter, limit, after });
    ids.push(...page.events.map((event) => event.id));
    if (!page.next) {
      return ids;
    }
    after = page.next;
  }
  throw new Error('walk: more than 1000 pages');
}
