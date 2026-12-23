import { and, eq, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { recordAudit, type AuditActor, type Transaction, type UnitField } from './audit.js';
import { changeTree, type UnitRefusal } from './org-tree-change.js';
import { findUnit, type UnitRow } from './org-units-read.js';
import { orgUnits } from './schema.js';
import { type Database } from './sign-in.js';
import { wholeOrganisation } from './unit-scope.js';

type Kind = UnitRow['kind'];

export interface NewUnit {
  name: string;
  kind: Kind;
  parentId: string | null;
}

export interface UnitPatch {
  name?: string;
  kind?: Kind;
  /** `null` moves the unit to the top. */
  parentId?: string | null;
}

export interface UnitSaved {
  unit: UnitRow;
}

interface Placement extends NewUnit {
  organisationId: string;
  /** The unit being changed; left out when it is new. */
  id?: string;
}

// By hand, a division does not sit under a team. A sync may shape its tree as the source has it.
async function parentRefusal(tx: Transaction, unit: Placement): Promise<UnitRefusal | undefined> {
  if (unit.parentId === null) {
    return undefined;
  }
  const [parent] = await tx
    .select({ kind: orgUnits.kind })
    .from(orgUnits)
    .where(and(eq(orgUnits.id, unit.parentId), eq(orgUnits.organisationId, unit.organisationId)));
  if (!parent) {
    return { refused: 'parent_not_found' };
  }
  return unit.kind === 'division' && parent.kind === 'team'
    ? { refused: 'division_under_team' }
    : undefined;
}

// Checked against every unit under the parent, whoever made it; Postgres compares the case.
async function nameRefusal(tx: Transaction, unit: Placement): Promise<UnitRefusal | undefined> {
  const sameParent: SQL =
    unit.parentId === null ? isNull(orgUnits.parentId) : eq(orgUnits.parentId, unit.parentId);
  const [taken] = await tx
    .select({ id: orgUnits.id })
    .from(orgUnits)
    .where(
      and(
        eq(orgUnits.organisationId, unit.organisationId),
        sameParent,
        sql`lower(${orgUnits.name}) = lower(${unit.name})`,
        unit.id === undefined ? undefined : ne(orgUnits.id, unit.id),
      ),
    )
    .limit(1);
  return taken ? { refused: 'name_taken' } : undefined;
}

async function saved(tx: Transaction, organisationId: string, id: string): Promise<UnitSaved> {
  const unit = await findUnit(tx, wholeOrganisation(organisationId), id);
  if (!unit) {
    throw new Error('the unit just written cannot be read back');
  }
  return { unit };
}

export function createUnit(
  db: Database,
  actor: AuditActor,
  input: NewUnit,
): Promise<UnitSaved | UnitRefusal> {
  const { organisationId } = actor;
  return changeTree(db, async (tx) => {
    const unit = { organisationId, ...input };
    const refusal = (await parentRefusal(tx, unit)) ?? (await nameRefusal(tx, unit));
    if (refusal) {
      return refusal;
    }
    const [row] = await tx.insert(orgUnits).values(unit).returning({ id: orgUnits.id });
    await recordAudit(tx, actor, { action: 'unit.created', targetId: row.id, details: {} });
    return saved(tx, organisationId, row.id);
  });
}

interface Stored extends NewUnit {
  source: string;
}

async function holdsDivision(tx: Transaction, id: string): Promise<boolean> {
  const [division] = await tx
    .select({ id: orgUnits.id })
    .from(orgUnits)
    .where(and(eq(orgUnits.parentId, id), eq(orgUnits.kind, 'division')))
    .limit(1);
  return division !== undefined;
}

// Only what the change touches is checked, so a unit a sync left in an odd place can still be renamed.
async function patchRefusal(
  tx: Transaction,
  current: Stored,
  target: Placement & { id: string },
): Promise<UnitRefusal | undefined> {
  if (target.parentId === target.id) {
    return { refused: 'inside_itself' };
  }
  const moved = target.parentId !== current.parentId;
  const kindChanged = target.kind !== current.kind;
  if (moved || kindChanged) {
    const refusal = await parentRefusal(tx, target);
    if (refusal) {
      return refusal;
    }
  }
  if (kindChanged && target.kind === 'team' && (await holdsDivision(tx, target.id))) {
    return { refused: 'holds_division' };
  }
  return moved || target.name !== current.name ? nameRefusal(tx, target) : undefined;
}

const FIELDS: readonly UnitField[] = ['name', 'kind', 'parentId'];
const changedIn = (current: Stored, target: NewUnit): UnitField[] =>
  FIELDS.filter((field) => target[field] !== current[field]);

/** Renames a unit, changes its kind, moves it, or any of these at once. Only units made by hand. */
export function updateUnit(
  db: Database,
  actor: AuditActor,
  id: string,
  patch: UnitPatch,
): Promise<UnitSaved | UnitRefusal> {
  const { organisationId } = actor;
  return changeTree(db, async (tx) => {
    const [current] = await tx
      .select({
        name: orgUnits.name,
        kind: orgUnits.kind,
        parentId: orgUnits.parentId,
        source: orgUnits.source,
      })
      .from(orgUnits)
      .where(and(eq(orgUnits.id, id), eq(orgUnits.organisationId, organisationId)));
    if (!current) {
      return { refused: 'not_found' };
    }
    if (current.source !== 'manual') {
      return { refused: 'synced', source: current.source };
    }
    const target = {
      name: patch.name ?? current.name,
      kind: patch.kind ?? current.kind,
      parentId: patch.parentId === undefined ? current.parentId : patch.parentId,
    };
    const refusal = await patchRefusal(tx, current, { organisationId, id, ...target });
    if (refusal) {
      return refusal;
    }
    const changed = changedIn(current, target);
    if (changed.length > 0) {
      await tx.update(orgUnits).set(target).where(eq(orgUnits.id, id));
      await recordAudit(tx, actor, { action: 'unit.updated', targetId: id, details: { changed } });
    }
    return saved(tx, organisationId, id);
  });
}
