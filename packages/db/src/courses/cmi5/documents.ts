import { and, asc, count, eq, gt, isNull, ne, sql } from 'drizzle-orm';
import { type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';

const { users, xapiDocuments } = schema;

/** Whose documents: a registration's (State API), or with null the person's (Agent Profile). */
export interface XapiDocumentOwner {
  userId: string;
  registrationId: string | null;
}

export interface NewXapiDocument {
  content: Uint8Array;
  contentType: string;
  etag: string;
}

export interface XapiDocument extends NewXapiDocument {
  updatedAt: Date;
}

/** Content that keeps more documents than this about one owner is refused. */
export const MAX_XAPI_DOCUMENTS = 200;

const ownedBy = ({ userId, registrationId }: XapiDocumentOwner) =>
  and(
    eq(xapiDocuments.userId, userId),
    registrationId === null
      ? isNull(xapiDocuments.registrationId)
      : eq(xapiDocuments.registrationId, registrationId),
  );

const named = (owner: XapiDocumentOwner, documentId: string) =>
  and(ownedBy(owner), eq(xapiDocuments.documentId, documentId));

export async function findXapiDocument(
  db: Database,
  owner: XapiDocumentOwner,
  documentId: string,
): Promise<XapiDocument | undefined> {
  const { content, contentType, etag, updatedAt } = xapiDocuments;
  const [found] = await db
    .select({ content, contentType, etag, updatedAt })
    .from(xapiDocuments)
    .where(named(owner, documentId));
  return found;
}

/** The names of an owner's documents, or of those changed after `since`. */
export async function listXapiDocumentIds(
  db: Database,
  owner: XapiDocumentOwner,
  since?: Date,
): Promise<string[]> {
  const rows = await db
    .select({ id: xapiDocuments.documentId })
    .from(xapiDocuments)
    .where(and(ownedBy(owner), since && gt(xapiDocuments.updatedAt, since)))
    .orderBy(asc(xapiDocuments.documentId));
  return rows.map((row) => row.id);
}

/**
 * Holds a person's profile documents until the transaction ends: two courses open at once share
 * them, and each holds only its own attempt.
 */
export async function holdXapiProfile(tx: Transaction, userId: string): Promise<void> {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('no key update');
}

async function hasRoom(
  tx: Transaction,
  owner: XapiDocumentOwner,
  documentId: string,
  bytes: number,
): Promise<boolean> {
  const [others] = await tx
    .select({
      number: count(),
      bytes: sql<number>`coalesce(sum(octet_length(${xapiDocuments.content})), 0)::float8`,
    })
    .from(xapiDocuments)
    .where(and(ownedBy(owner), ne(xapiDocuments.documentId, documentId)));
  return others.number < MAX_XAPI_DOCUMENTS && others.bytes <= bytes;
}

/**
 * Writes a document over the one with its name. `full` when the owner would then have too many, or
 * more than `maxBytes` in all.
 */
export async function saveXapiDocument(
  tx: Transaction,
  owner: XapiDocumentOwner,
  documentId: string,
  document: NewXapiDocument,
  maxBytes = Infinity,
): Promise<'saved' | 'full'> {
  if (!(await hasRoom(tx, owner, documentId, maxBytes - document.content.byteLength))) {
    return 'full';
  }
  const { content, contentType, etag } = document;
  const values = { content, contentType, etag, updatedAt: sql`now()` };
  const updated = await tx
    .update(xapiDocuments)
    .set(values)
    .where(named(owner, documentId))
    .returning({ id: xapiDocuments.id });
  if (updated.length > 0) {
    return 'saved';
  }
  const { userId, registrationId } = owner;
  await tx.insert(xapiDocuments).values({ userId, registrationId, documentId, ...values });
  return 'saved';
}

export async function deleteXapiDocument(
  tx: Transaction,
  owner: XapiDocumentOwner,
  documentId: string,
): Promise<void> {
  await tx.delete(xapiDocuments).where(named(owner, documentId));
}
