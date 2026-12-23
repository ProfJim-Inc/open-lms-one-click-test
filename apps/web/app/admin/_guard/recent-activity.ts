import 'server-only';
import { fetchRecentEvents } from '../../_api/audit-events';
import type { Me } from '../../_api/me';
import { toActivity, type ActivityResult } from '../_ui/activity';

const ROWS = 5;

async function load(): Promise<ActivityResult> {
  const result = await fetchRecentEvents(ROWS);
  return result.ok ? { kind: 'ok', rows: result.data.items.map(toActivity) } : { kind: 'failed' };
}

/**
 * The newest changes for Home, or null for a person who may not read the audit log: the API is
 * not asked. Not awaited by the page, so a slow log never holds Home back.
 */
export const recentActivityFor = (me: Me): Promise<ActivityResult> | null =>
  me.permissions.includes('audit.read') ? load() : null;
