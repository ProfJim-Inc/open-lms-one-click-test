import { auditPlanSuite } from '../../__tests__/audit-plans.js';
import { openTestDb, type OpenTestDb } from '../../__tests__/test-db.js';

let t: OpenTestDb;

auditPlanSuite(
  'in-process Postgres',
  100_000,
  async () => {
    t = await openTestDb();
    return t.db;
  },
  () => t.close(),
);
