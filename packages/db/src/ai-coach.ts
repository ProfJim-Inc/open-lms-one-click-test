import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { type AiCoachField } from './audit-ai-coach.js';
import { recordAudit, type AuditActor, type Transaction } from './audit.js';
import { type BrandPictureRow, type NewBrandPicture } from './brand.js';
import { aiCoaches } from './schema.js';
import { type Database } from './sign-in.js';

export type AiCoachValues = Pick<typeof aiCoaches.$inferSelect, 'isOn' | 'name' | 'url'>;
export interface AiCoachRow extends AiCoachValues {
  picture: { version: string } | null;
}

/** One that nobody changed yet. */
const UNCHANGED: AiCoachRow = { isOn: true, name: null, url: null, picture: null };

/** The organisation's coach, without the bytes of its picture. */
export async function findAiCoach(db: Database, organisationId: string): Promise<AiCoachRow> {
  const [row] = await db
    .select({
      isOn: aiCoaches.isOn,
      name: aiCoaches.name,
      url: aiCoaches.url,
      version: aiCoaches.pictureVersion,
    })
    .from(aiCoaches)
    .where(eq(aiCoaches.organisationId, organisationId));
  if (!row) {
    return UNCHANGED;
  }
  const { version, ...values } = row;
  return { ...values, picture: version === null ? null : { version } };
}

export async function findAiCoachPicture(
  db: Database,
  organisationId: string,
): Promise<BrandPictureRow | undefined> {
  const [row] = await db
    .select({
      version: aiCoaches.pictureVersion,
      contentType: aiCoaches.pictureType,
      bytes: aiCoaches.pictureBytes,
    })
    .from(aiCoaches)
    .where(eq(aiCoaches.organisationId, organisationId));
  const { version = null, contentType = null, bytes = null } = row ?? {};
  return version === null || contentType === null || bytes === null
    ? undefined
    : { version, contentType, bytes };
}

/** The row, made or held, so two admins who save at once follow one another. */
async function holdCoach(tx: Transaction, organisationId: string) {
  const [row] = await tx
    .insert(aiCoaches)
    .values({ organisationId })
    .onConflictDoUpdate({
      target: aiCoaches.organisationId,
      set: { organisationId: sql`excluded.organisation_id` },
    })
    .returning({
      isOn: aiCoaches.isOn,
      name: aiCoaches.name,
      url: aiCoaches.url,
      pictureVersion: aiCoaches.pictureVersion,
    });
  if (!row) {
    throw new Error('the coach of the organisation was neither made nor found');
  }
  return row;
}

type Change = Partial<typeof aiCoaches.$inferInsert>;

async function write(
  tx: Transaction,
  actor: AuditActor,
  change: Change,
  changed: AiCoachField[],
): Promise<void> {
  const { organisationId } = actor;
  await tx
    .update(aiCoaches)
    .set({ ...change, updatedAt: sql`now()` })
    .where(eq(aiCoaches.organisationId, organisationId));
  await recordAudit(tx, actor, {
    action: 'ai_coach.changed',
    targetId: organisationId,
    details: { changed },
  });
}

/** What the audit log calls each of them. */
const FIELDS = [
  ['isOn', 'coachOn'],
  ['name', 'coachName'],
  ['url', 'coachLink'],
] as const;

/** Sets everything but the picture. Saving what is there already changes and records nothing. */
export async function saveAiCoach(
  db: Database,
  actor: AuditActor,
  values: AiCoachValues,
): Promise<void> {
  await db.transaction(async (tx) => {
    const now = await holdCoach(tx, actor.organisationId);
    const changed = FIELDS.filter(([field]) => now[field] !== values[field]).map(
      ([, said]) => said,
    );
    if (changed.length > 0) {
      await write(tx, actor, values, changed);
    }
  });
}

/** Sets or replaces the picture, under a new version; null goes back to the install's. */
export async function saveAiCoachPicture(
  db: Database,
  actor: AuditActor,
  picture: NewBrandPicture | null,
): Promise<void> {
  await db.transaction(async (tx) => {
    const now = await holdCoach(tx, actor.organisationId);
    if (picture === null && now.pictureVersion === null) {
      return;
    }
    const change: Change = {
      pictureVersion: picture && randomUUID(),
      pictureType: picture && picture.contentType,
      pictureBytes: picture && picture.bytes,
    };
    await write(tx, actor, change, ['coachPicture']);
  });
}
