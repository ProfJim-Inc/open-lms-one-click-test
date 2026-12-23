import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { recordAudit, type AuditActor } from './audit.js';
import { brandLogos, brandLooks, learnerBackgrounds } from './schema.js';
import { type Database } from './sign-in.js';

/** The organisation's pictures: its logo, and what is behind the learner screens. */
const PICTURES = {
  logo: { table: brandLogos, changed: 'brand.logo_changed', removed: 'brand.logo_removed' },
  background: {
    table: learnerBackgrounds,
    changed: 'brand.background_changed',
    removed: 'brand.background_removed',
  },
} as const;
export type BrandPictureKind = keyof typeof PICTURES;

export type BrandPictureRow = Pick<
  typeof brandLogos.$inferSelect,
  'version' | 'contentType' | 'bytes'
>;
export type NewBrandPicture = Pick<BrandPictureRow, 'contentType' | 'bytes'>;
export type BrandLookRow = Pick<typeof brandLooks.$inferSelect, 'mainColor' | 'accentColor'>;

export interface BrandRow {
  look: BrandLookRow | null;
  logo: { version: string } | null;
  background: { version: string } | null;
}

/** How the organisation looks, without the bytes of its pictures. */
export async function findBrand(db: Database, organisationId: string): Promise<BrandRow> {
  const versionOf = (table: typeof brandLogos | typeof learnerBackgrounds) =>
    db
      .select({ version: table.version })
      .from(table)
      .where(eq(table.organisationId, organisationId));
  const [[look], [logo], [background]] = await Promise.all([
    db
      .select({
        mainColor: brandLooks.mainColor,
        accentColor: brandLooks.accentColor,
      })
      .from(brandLooks)
      .where(eq(brandLooks.organisationId, organisationId)),
    versionOf(brandLogos),
    versionOf(learnerBackgrounds),
  ]);
  return { look: look ?? null, logo: logo ?? null, background: background ?? null };
}

export async function findBrandPicture(
  db: Database,
  organisationId: string,
  kind: BrandPictureKind,
): Promise<BrandPictureRow | undefined> {
  const { table } = PICTURES[kind];
  const [row] = await db
    .select({ version: table.version, contentType: table.contentType, bytes: table.bytes })
    .from(table)
    .where(eq(table.organisationId, organisationId));
  return row;
}

/** Sets or replaces a picture, under a new version so no browser keeps showing the old one. */
export async function saveBrandPicture(
  db: Database,
  actor: AuditActor,
  kind: BrandPictureKind,
  picture: NewBrandPicture,
): Promise<void> {
  const { organisationId } = actor;
  const { table, changed } = PICTURES[kind];
  const row = { ...picture, version: randomUUID() };
  await db.transaction(async (tx) => {
    await tx
      .insert(table)
      .values({ organisationId, ...row })
      .onConflictDoUpdate({
        target: table.organisationId,
        set: { ...row, updatedAt: sql`now()` },
      });
    await recordAudit(tx, actor, { action: changed, targetId: organisationId, details: {} });
  });
}

/** Goes back to having none. Nothing is recorded when there was none to remove. */
export async function removeBrandPicture(
  db: Database,
  actor: AuditActor,
  kind: BrandPictureKind,
): Promise<void> {
  const { organisationId } = actor;
  const { table, removed } = PICTURES[kind];
  await db.transaction(async (tx) => {
    const gone = await tx
      .delete(table)
      .where(eq(table.organisationId, organisationId))
      .returning({ version: table.version });
    if (gone.length > 0) {
      await recordAudit(tx, actor, { action: removed, targetId: organisationId, details: {} });
    }
  });
}

export async function saveBrandLook(
  db: Database,
  actor: AuditActor,
  look: BrandLookRow,
): Promise<void> {
  const { organisationId } = actor;
  await db.transaction(async (tx) => {
    await tx
      .insert(brandLooks)
      .values({ organisationId, ...look })
      .onConflictDoUpdate({
        target: brandLooks.organisationId,
        set: { ...look, updatedAt: sql`now()` },
      });
    await recordAudit(tx, actor, {
      action: 'brand.look_changed',
      targetId: organisationId,
      details: {},
    });
  });
}
