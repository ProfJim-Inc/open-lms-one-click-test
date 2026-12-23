import { and, eq } from 'drizzle-orm';
import { recordAudit } from './audit.js';
import { openScene } from './people/change.js';
import type { PeopleActor, PeoplePolicy } from './people/types.js';
import { MCP_FIELDS, mcpSettings } from './schema.js';
import type { Database } from './sign-in.js';

type Settings = Omit<typeof mcpSettings.$inferSelect, 'organisationId'>;
const columns = {
  enabled: mcpSettings.enabled,
  chatgpt: mcpSettings.chatgpt,
  claude: mcpSettings.claude,
  version: mcpSettings.version,
};

// Version zero represents installations with no organisation override. The server gate is separate.
export async function getMcpSettings(db: Database, organisationId: string): Promise<Settings> {
  const [row] = await db
    .select(columns)
    .from(mcpSettings)
    .where(eq(mcpSettings.organisationId, organisationId));
  return row ?? { enabled: true, chatgpt: true, claude: true, version: 0 };
}

type Change = { status: 'updated'; settings: Settings } | { status: 'conflict' | 'not_allowed' };

/** Claim the expected version, including concurrent first writes when there is no row to lock. */
async function saveVersion(tx: Database, organisationId: string, input: Settings) {
  const { enabled, chatgpt, claude, version } = input;
  const next = { enabled, chatgpt, claude, version: version + 1 };
  const sameVersion = and(
    eq(mcpSettings.organisationId, organisationId),
    eq(mcpSettings.version, version),
  );
  const [settings] =
    version === 0
      ? await tx
          .insert(mcpSettings)
          .values({ ...next, organisationId })
          .onConflictDoNothing()
          .returning(columns)
      : await tx.update(mcpSettings).set(next).where(sameVersion).returning(columns);
  return settings;
}

export function updateMcpSettings(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  input: Settings,
): Promise<Change> {
  return db.transaction(async (tx): Promise<Change> => {
    if (!(await openScene(tx, actor, policy))) {
      return { status: 'not_allowed' };
    }
    const { organisationId } = actor;
    const before = await getMcpSettings(tx, organisationId);
    if (before.version !== input.version) {
      return { status: 'conflict' };
    }
    const changed = MCP_FIELDS.filter((field) => before[field] !== input[field]);
    if (changed.length === 0) {
      return { status: 'updated', settings: before };
    }
    const settings = await saveVersion(tx, organisationId, input);
    if (!settings) {
      return { status: 'conflict' };
    }
    await recordAudit(tx, actor, {
      action: 'mcp.settings_updated',
      targetId: organisationId,
      details: { changed },
    });
    return { status: 'updated', settings };
  });
}
