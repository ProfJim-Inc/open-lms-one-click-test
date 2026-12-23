import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as db from '../index.js';
import { migrationsFolder } from '../index.js';

describe('migrationsFolder', () => {
  it('points at the generated migrations', () => {
    expect(existsSync(`${migrationsFolder}/meta/_journal.json`)).toBe(true);
    expect(readdirSync(migrationsFolder).some((f) => f.endsWith('.sql'))).toBe(true);
  });
});

describe('changing a role over a unit, from outside the package', () => {
  it('is offered in the form that first asks whether the actor may change the person', () => {
    expect(typeof db.giveUnitRoleAs).toBe('function');
    expect(typeof db.removeUnitRoleAs).toBe('function');
  });

  it('is not offered without that check', () => {
    expect(Object.keys(db)).not.toContain('giveUnitRole');
    expect(Object.keys(db)).not.toContain('removeUnitRole');
  });

  it('still offers placing a person in a unit, which has no such check to skip', () => {
    expect(typeof db.addUnitMember).toBe('function');
    expect(typeof db.removeUnitMember).toBe('function');
  });
});
