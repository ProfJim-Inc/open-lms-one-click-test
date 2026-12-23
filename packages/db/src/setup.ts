import { eq } from 'drizzle-orm';
import { recordAudit, SETUP_FIELDS } from './audit.js';
import { openScene, roleNames } from './people/change.js';
import { readRolesAlone } from './people/holders.js';
import { type PeopleActor, type PeoplePolicy } from './people/types.js';
import { organisations, organisationSetups as setups } from './schema.js';
import { type Database } from './sign-in.js';

type Row = typeof setups.$inferSelect;
type Choices = { [K in 'signIn' | 'people' | 'content']: NonNullable<Row[K]> };

interface Answers {
  name: string;
  choices: Choices;
  version: number;
}

export interface SetupRecord {
  name: string;
  choices: Choices | null;
  completedAt: Date | null;
  version: number;
}

export async function getSetup(db: Database, organisationId: string): Promise<SetupRecord> {
  const [row] = await db
    .select({ name: organisations.name, setup: setups })
    .from(organisations)
    .leftJoin(setups, eq(setups.organisationId, organisations.id))
    .where(eq(organisations.id, organisationId));
  const { name, setup } = row;
  const { signIn, people, content } = setup ?? {};
  return {
    name,
    choices: signIn && people && content ? { signIn, people, content } : null,
    completedAt: setup?.completedAt ?? null,
    version: setup?.version ?? 0,
  };
}

export function completeSetup(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  { name, choices, version }: Answers,
): Promise<SetupRecord | 'not_allowed' | 'conflict'> {
  return db.transaction(async (tx) => {
    const scene = await openScene(tx, actor, policy);
    // This locks the organisation even on the first save, and catches withdrawn group grants.
    if (!scene || !policy.mayAct(roleNames(await readRolesAlone(tx, scene.me)))) {
      return 'not_allowed';
    }
    const organisationId = actor.organisationId;
    const current = await getSetup(tx, organisationId);
    if (version !== current.version) {
      return 'conflict';
    }
    const changed = SETUP_FIELDS.filter((field) =>
      field === 'name' ? name !== current.name : choices[field] !== current.choices?.[field],
    );
    if (changed.length === 0) {
      return current;
    }
    if (name !== current.name) {
      await tx.update(organisations).set({ name }).where(eq(organisations.id, organisationId));
    }
    const next = { ...choices, version: current.version + 1 };
    const [saved] = await tx
      .insert(setups)
      .values({ organisationId, ...next })
      .onConflictDoUpdate({ target: setups.organisationId, set: next })
      .returning();
    await recordAudit(tx, actor, {
      action: 'organisation.setup_completed',
      targetId: organisationId,
      details: { changed },
    });
    return { name, choices, completedAt: saved.completedAt, version: saved.version };
  });
}
