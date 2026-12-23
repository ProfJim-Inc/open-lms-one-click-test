import { and, asc, eq, ne } from 'drizzle-orm';
import { recordAudit, type AuditActor, type AuditDetails, type Transaction } from './audit.js';
import { type SealedKey } from './connectors/connections.js';
import { openScene } from './people/change.js';
import { type PeopleActor, type PeoplePolicy } from './people/types.js';
import { aiProviderKeys, organisations, users } from './schema.js';
import { type Database } from './sign-in.js';

type Row = typeof aiProviderKeys.$inferSelect;
export type AiKeyProvider = Row['provider'];

// The sealed key is left out on purpose: only a call to the provider reads it.
const { model, endpoint, lastFour, sealedWith, inUse, changedAt } = aiProviderKeys;
const summary = {
  provider: aiProviderKeys.provider,
  ...{ model, endpoint, lastFour, sealedWith, inUse, changedAt },
  changedByName: users.displayName,
  changedByEmail: users.email,
};

const ofOrganisation = (organisationId: string) =>
  eq(aiProviderKeys.organisationId, organisationId);
const keyOf = (organisationId: string, provider: AiKeyProvider) =>
  and(ofOrganisation(organisationId), eq(aiProviderKeys.provider, provider));

/** Every provider this organisation has a key for, and who last changed it. */
export function listAiProviders(db: Database, organisationId: string) {
  return db
    .select(summary)
    .from(aiProviderKeys)
    .leftJoin(users, eq(users.id, aiProviderKeys.changedBy))
    .where(ofOrganisation(organisationId))
    .orderBy(asc(aiProviderKeys.provider));
}
export type AiProviderSummary = Awaited<ReturnType<typeof listAiProviders>>[number];

/** The sealed key of one provider, or of the one in use. */
export async function findAiKey(
  db: Database,
  organisationId: string,
  provider?: AiKeyProvider,
): Promise<Row | undefined> {
  const wanted = provider
    ? keyOf(organisationId, provider)
    : and(ofOrganisation(organisationId), eq(aiProviderKeys.inUse, true));
  const [row] = await db.select().from(aiProviderKeys).where(wanted);
  return row;
}

/** Opens the change: undefined when the actor may not make it. One change at a time. */
async function begin(tx: Transaction, actor: PeopleActor, policy: PeoplePolicy) {
  const { organisationId } = actor;
  await tx
    .select({ id: organisations.id })
    .from(organisations)
    .where(eq(organisations.id, organisationId))
    .for('no key update');
  return openScene(tx, actor, policy);
}

export interface AiProviderInput {
  provider: AiKeyProvider;
  model: string;
  endpoint: string | null;
  /** Left out to keep the saved key. */
  key?: SealedKey & { lastFour: string };
}

type Changed = AuditDetails['ai_provider.saved']['changed'];

function changesIn(before: Row | undefined, input: AiProviderInput): Changed {
  const changed: Changed = input.key ? ['key'] : [];
  if (before?.model !== input.model) {
    changed.push('model');
  }
  if ((before?.endpoint ?? null) !== input.endpoint) {
    changed.push('endpoint');
  }
  return changed;
}

async function write(tx: Transaction, actor: PeopleActor, input: AiProviderInput, before?: Row) {
  const { organisationId } = actor;
  const { key, ...choice } = input;
  const values = { ...choice, ...key, changedAt: new Date(), changedBy: actor.id };
  if (before) {
    await tx.update(aiProviderKeys).set(values).where(eq(aiProviderKeys.id, before.id));
    return before.id;
  }
  const [{ id }] = await tx
    .insert(aiProviderKeys)
    .values({
      ...(values as typeof values & NonNullable<AiProviderInput['key']>),
      organisationId,
      inUse: false,
    })
    .returning({ id: aiProviderKeys.id });
  return id;
}

async function putInUse(tx: Transaction, actor: AuditActor, id: string, provider: AiKeyProvider) {
  await tx
    .update(aiProviderKeys)
    .set({ inUse: false })
    .where(and(ofOrganisation(actor.organisationId), ne(aiProviderKeys.id, id)));
  await tx.update(aiProviderKeys).set({ inUse: true }).where(eq(aiProviderKeys.id, id));
  await recordAudit(tx, actor, {
    action: 'ai_provider.chosen',
    targetId: id,
    details: { provider },
  });
}

/**
 * Saves the model and, when given, a new key. The first provider with a key is put in use. A
 * saved key is only ever sent to the address it was saved with, so a new address needs a key.
 */
export function saveAiProvider(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  input: AiProviderInput,
): Promise<'saved' | 'not_allowed' | 'key_needed'> {
  return db.transaction(async (tx) => {
    if (!(await begin(tx, actor, policy))) {
      return 'not_allowed';
    }
    const { organisationId } = actor;
    const { provider } = input;
    const before = await findAiKey(tx, organisationId, provider);
    const changed = changesIn(before, input);
    if (!input.key && (!before || changed.includes('endpoint'))) {
      return 'key_needed';
    }
    if (changed.length === 0) {
      return 'saved';
    }
    const id = await write(tx, actor, input, before);
    await recordAudit(tx, actor, {
      action: 'ai_provider.saved',
      targetId: id,
      details: { provider, changed },
    });
    if (!before && !(await findAiKey(tx, organisationId))) {
      await putInUse(tx, actor, id, provider);
    }
    return 'saved';
  });
}

type OnSaved = 'done' | 'not_allowed' | 'not_found';

/** Makes this the provider AI features call. */
export function chooseAiProvider(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  provider: AiKeyProvider,
): Promise<OnSaved> {
  return db.transaction(async (tx) => {
    if (!(await begin(tx, actor, policy))) {
      return 'not_allowed';
    }
    const row = await findAiKey(tx, actor.organisationId, provider);
    if (!row) {
      return 'not_found';
    }
    if (!row.inUse) {
      await putInUse(tx, actor, row.id, provider);
    }
    return 'done';
  });
}

/** Deletes the key. No other provider is put in its place: that is for an admin to choose. */
export function removeAiProvider(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  provider: AiKeyProvider,
): Promise<OnSaved> {
  return db.transaction(async (tx) => {
    if (!(await begin(tx, actor, policy))) {
      return 'not_allowed';
    }
    const [removed] = await tx
      .delete(aiProviderKeys)
      .where(keyOf(actor.organisationId, provider))
      .returning({ id: aiProviderKeys.id });
    if (!removed) {
      return 'not_found';
    }
    await recordAudit(tx, actor, {
      action: 'ai_provider.removed',
      targetId: removed.id,
      details: { provider },
    });
    return 'done';
  });
}

/** Every AI key on the install, for sealing again when the install key changes. */
export const allAiKeys = (db: Database): Promise<Row[]> => db.select().from(aiProviderKeys);

/** Stores the same key sealed again, unless it was replaced meanwhile. */
export async function resealAiKey(db: Database, before: Row, sealed: SealedKey): Promise<void> {
  const { sealedKey, sealedWith } = sealed;
  await db
    .update(aiProviderKeys)
    .set({ sealedKey, sealedWith })
    .where(and(eq(aiProviderKeys.id, before.id), eq(aiProviderKeys.sealedKey, before.sealedKey)));
}
