import { sql, type SQL } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listAuditEvents, type AuditFilter } from '../audit-log/index.js';
import { pageStatement } from '../audit-log/query.js';
import { type Database } from '../sign-in.js';

export const BUSY_ACTOR = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
export const RARE_ACTOR = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a02';
export const SUBJECT = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a03';

// A third of the rows by one actor, a third `person.removed`, never both: two big filters that
// share nothing. One row in a thousand from a sync token; a few rows of two rare actions.
async function load(db: Database, org: string, rows: number): Promise<void> {
  await db.execute(sql`
    insert into audit_events
      (organisation_id, actor_type, actor_id, action, target_type, target_id, created_at)
    select ${org}::uuid,
      case when g % 1000 = 0 then 'scim_token' else 'person' end,
      case when g % 3 = 0 then ${BUSY_ACTOR}::uuid
        when g % 50000 = 1 then ${RARE_ACTOR}::uuid
        else ('00000000-0000-4000-8000-' || lpad((g % 997)::text, 12, '0'))::uuid end,
      case when g % 20000 = 2 then 'role.given' when g % 25000 = 5 then 'group.deleted'
        when g % 3 = 1 then 'person.removed' else 'person.updated' end,
      'person',
      case when g % 10000 = 7 then ${SUBJECT}::uuid else md5(g::text)::uuid end,
      timestamptz '2026-01-01T00:00:00Z' + g * interval '1 second'
    from generate_series(1, ${rows}) g`);
}

/** Loads the rows with the indexes dropped, then builds them again, as a restore does. */
export async function loadAuditLog(db: Database, orgs: [string, string], rows: number) {
  const found = await db.execute(
    sql`select indexdef from pg_indexes where tablename = 'audit_events' and indexname <> 'audit_events_pkey'`,
  );
  const definitions = (found as unknown as { rows: { indexdef: string }[] }).rows;
  for (const { indexdef } of definitions) {
    await db.execute(sql.raw(`drop index ${/INDEX (\S+) ON/.exec(indexdef)?.[1]}`));
  }
  await load(db, orgs[0], rows);
  await load(db, orgs[1], Math.ceil(rows / 10));
  for (const { indexdef } of definitions) {
    await db.execute(sql.raw(indexdef));
  }
  await db.execute(sql`analyze audit_events`);
  return definitions.length;
}

interface PlanNode {
  'Node Type': string;
  'Index Name'?: string;
  'Index Cond'?: string;
  'Actual Rows'?: number;
  'Actual Loops'?: number;
  'Rows Removed by Filter'?: number;
  Plans?: PlanNode[];
}

const nodesOf = (node: PlanNode): PlanNode[] => [node, ...(node.Plans ?? []).flatMap(nodesOf)];

async function planOf(db: Database, statement: SQL, analyze: boolean): Promise<PlanNode[]> {
  const options = analyze ? sql`(analyze, format json)` : sql`(format json)`;
  const result = await db.execute(sql`explain ${options} ${statement}`);
  const [row] = (result as unknown as { rows: Record<string, unknown>[] }).rows;
  const value = Object.values(row)[0];
  const [{ Plan }] = (typeof value === 'string' ? JSON.parse(value) : value) as {
    Plan: PlanNode;
  }[];
  return nodesOf(Plan);
}

const scans = (nodes: PlanNode[]) => nodes.filter((node) => node['Node Type'].includes('Scan'));
const indexesUsed = (nodes: PlanNode[]) => scans(nodes).map((node) => node['Index Name']);

// Index entries a scan looked at: those it returned and those its filter threw away.
const rowsRead = (nodes: PlanNode[]) =>
  scans(nodes).reduce(
    (sum, node) =>
      sum +
      ((node['Actual Rows'] ?? 0) + (node['Rows Removed by Filter'] ?? 0)) *
        (node['Actual Loops'] ?? 1),
    0,
  );

const PAGE = 50;

/** The same checks wherever they run: each filter reads from an index, in order, and stops. */
export function auditPlanSuite(
  label: string,
  rows: number,
  open: () => Promise<Database>,
  close: () => Promise<void>,
) {
  describe(
    `the audit log with ${rows} rows in one organisation (${label})`,
    { timeout: 600_000 },
    () => {
      let db: Database;
      let org: string;

      beforeAll(async () => {
        db = await open();
        const made = await db.execute(
          sql`insert into organisations (name) values ('big'), ('other') returning id`,
        );
        const [mine, other] = (made as unknown as { rows: { id: string }[] }).rows.map(
          (row) => row.id,
        );
        org = mine;
        expect(await loadAuditLog(db, [mine, other], rows)).toBe(5);
      }, 600_000);
      afterAll(close);

      const filter = (given: Partial<AuditFilter>): AuditFilter => ({ limit: PAGE, ...given });
      const plan = (given: Partial<AuditFilter>) =>
        planOf(db, pageStatement(org, filter(given)), true);

      it.each([
        ['no filter', {}, 'audit_events_org_newest'],
        [
          'a time range',
          { from: '2026-01-01T05:00:00Z', to: '2026-01-01T06:00:00Z' },
          'audit_events_org_newest',
        ],
        ['a rare actor', { actorId: RARE_ACTOR }, 'audit_events_org_actor'],
        [
          'a rare kind of actor',
          { actorType: 'scim_token' as const },
          'audit_events_org_actor_type',
        ],
        ['a subject', { subject: { type: 'person', id: SUBJECT } }, 'audit_events_org_target'],
        ['a rare action', { actions: ['role.given'] }, 'audit_events_org_action'],
      ])('reads %s from its index in order, and stops at the page', async (_what, given, index) => {
        const nodes = await plan(given);
        expect(indexesUsed(nodes)).toEqual([index]);
        expect(nodes.map((node) => node['Node Type'])).not.toContain('Sort');
        expect(rowsRead(nodes)).toBeLessThanOrEqual(PAGE + 1);
      });

      it('reads several rare actions from the action index, a page of each at most', async () => {
        const actions = ['role.given', 'group.deleted', 'person.restored'];
        const nodes = await plan({ actions });
        expect(
          new Set(indexesUsed(nodes.filter((node) => node['Node Type'] !== 'Values Scan'))),
        ).toEqual(new Set(['audit_events_org_action']));
        expect(rowsRead(nodes)).toBeLessThanOrEqual(actions.length * (PAGE + 1) + actions.length);
      });

      it('reads a later page from its position in the index', async () => {
        const nodes = await plan({ after: { at: '2026-01-01T03:00:00.000000Z', id: BUSY_ACTOR } });
        const [scan] = scans(nodes);
        expect(scan['Index Name']).toBe('audit_events_org_newest');
        expect(scan['Index Cond']).toMatch(/ROW\(created_at, id\) < ROW/);
        expect(rowsRead(nodes)).toBeLessThanOrEqual(PAGE + 1);
      });

      it('reads no filter combination by a sequential scan of the table', async () => {
        for (const given of [
          { actorId: BUSY_ACTOR, actions: ['person.removed'] },
          { actorId: BUSY_ACTOR, actions: ['person.removed', 'role.given'] },
          { actorType: 'person' as const, subject: { type: 'person', id: SUBJECT } },
        ]) {
          const nodes = await planOf(db, pageStatement(org, filter(given)), false);
          expect(nodes.map((node) => node['Node Type'])).not.toContain('Seq Scan');
        }
      });

      it('answers a page through the reader, as the route calls it', async () => {
        const outcome = await listAuditEvents(db, org, filter({ actorId: RARE_ACTOR }));
        expect('page' in outcome && outcome.page.events.length).toBeGreaterThan(0);
      });
    },
  );
}
