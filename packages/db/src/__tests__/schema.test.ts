import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import {
  courses,
  enrolments,
  orgUnitMembers,
  orgUnits,
  roleAssignments,
  users,
} from '../schema.js';

function foreignKeyShapes(table: PgTable) {
  return getTableConfig(table).foreignKeys.map((fk) => {
    const ref = fk.reference();
    return {
      columns: ref.columns.map((c) => c.name),
      foreignTable: getTableConfig(ref.foreignTable).name,
      foreignColumns: ref.foreignColumns.map((c) => c.name),
      onDelete: fk.onDelete,
    };
  });
}

function uniqueColumnSets(table: PgTable) {
  return getTableConfig(table).uniqueConstraints.map((u) => u.columns.map((c) => c.name));
}

describe('schema', () => {
  it('keeps one enrolment per learner and course', () => {
    const idx = getTableConfig(enrolments).indexes.map((i) => i.config.name);
    expect(idx).toContain('enrolments_user_course');
  });
  it('gives a Keycloak subject to one person on the install', () => {
    const idx = getTableConfig(users).indexes.find((i) => i.config.name === 'users_external_id');
    expect(idx?.config.unique).toBe(true);
    expect(idx?.config.columns).toMatchObject([{ name: 'external_id' }]);
  });
});

describe('one organisation per enrolment', () => {
  it('stores a required organisation on each enrolment', () => {
    const column = getTableConfig(enrolments).columns.find((c) => c.name === 'organisation_id');
    expect(column?.notNull).toBe(true);
  });

  it.each([
    ['users', users],
    ['courses', courses],
    ['org_units', orgUnits],
  ])('makes (id, organisation_id) unique on %s so other tables can reference it', (_, table) => {
    expect(uniqueColumnSets(table)).toContainEqual(['id', 'organisation_id']);
  });

  // A person takes their enrolments with them; a course with enrolments cannot be deleted.
  it.each([
    { columns: ['user_id', 'organisation_id'], foreignTable: 'users', onDelete: 'cascade' },
    { columns: ['course_id', 'organisation_id'], foreignTable: 'courses', onDelete: 'no action' },
  ])(
    'ties each enrolment to $foreignTable in its own organisation',
    ({ columns, foreignTable, onDelete }) => {
      expect(foreignKeyShapes(enrolments)).toContainEqual({
        columns,
        foreignTable,
        foreignColumns: ['id', 'organisation_id'],
        onDelete,
      });
    },
  );
});

describe('one organisation per unit, member and role', () => {
  it.each([
    { name: 'org_units', table: orgUnits, columns: ['parent_id'], foreignTable: 'org_units' },
    {
      name: 'org_unit_members',
      table: orgUnitMembers,
      columns: ['org_unit_id'],
      foreignTable: 'org_units',
    },
    {
      name: 'org_unit_members',
      table: orgUnitMembers,
      columns: ['user_id'],
      foreignTable: 'users',
    },
    {
      name: 'role_assignments',
      table: roleAssignments,
      columns: ['user_id'],
      foreignTable: 'users',
    },
    {
      name: 'role_assignments',
      table: roleAssignments,
      columns: ['org_unit_id'],
      foreignTable: 'org_units',
    },
  ])('ties $name.$columns to $foreignTable in its own organisation', (c) => {
    expect(foreignKeyShapes(c.table)).toContainEqual(
      expect.objectContaining({
        columns: [...c.columns, 'organisation_id'],
        foreignTable: c.foreignTable,
        foreignColumns: ['id', 'organisation_id'],
      }),
    );
  });
});
