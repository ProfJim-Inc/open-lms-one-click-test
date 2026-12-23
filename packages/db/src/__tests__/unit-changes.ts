import { type AuditActor } from '../audit.js';
import * as held from '../org-unit-held.js';
import * as change from '../org-units-change.js';
import * as remove from '../org-units-delete.js';
import { type Database } from '../sign-in.js';

// The changes to units made by hand, for tests that do not ask who made them.
const nobody = (organisationId: string): AuditActor => ({
  organisationId,
  id: null,
  requestId: null,
});

interface InOrganisation {
  organisationId: string;
}

export const createUnit = (db: Database, organisationId: string, input: change.NewUnit) =>
  change.createUnit(db, nobody(organisationId), input);

export const updateUnit = (
  db: Database,
  organisationId: string,
  id: string,
  patch: change.UnitPatch,
) => change.updateUnit(db, nobody(organisationId), id, patch);

export const deleteUnit = (db: Database, organisationId: string, id: string) =>
  remove.deleteUnit(db, nobody(organisationId), id);

export const addUnitMember = (db: Database, target: held.HeldTarget & InOrganisation) =>
  held.addUnitMember(db, nobody(target.organisationId), target);

export const removeUnitMember = (db: Database, target: held.HeldTarget & InOrganisation) =>
  held.removeUnitMember(db, nobody(target.organisationId), target);

export const giveUnitRole = (db: Database, target: held.RoleTarget & InOrganisation) =>
  held.giveUnitRole(db, nobody(target.organisationId), target);

export const removeUnitRole = (db: Database, target: held.RoleTarget & InOrganisation) =>
  held.removeUnitRole(db, nobody(target.organisationId), target);
