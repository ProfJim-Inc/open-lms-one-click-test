import { schema } from '@open-lms/db';
import {
  openTestDb,
  seedJobRole,
  seedOrganisation,
  seedPerson,
  seedSkill,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getLearnerProfile } from '../profile.service.js';
import { addLevel, addTarget, seedAccountExecutive, type SeededLearner } from './seed-learner.js';

let t: OpenTestDb;
let orgA: string;
let orgB: string;
let ae: SeededLearner;

beforeAll(async () => {
  t = await openTestDb();
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
  ae = await seedAccountExecutive(t.db, orgA);
});

afterAll(async () => {
  await t.close();
});

describe('getLearnerProfile: an Account Executive', () => {
  it('builds the whole profile', async () => {
    const profile = await getLearnerProfile(t.db, orgA, ae.userId);
    expect(profile).toEqual({
      userId: ae.userId,
      jobRole: ae.jobRole,
      teams: ae.teams,
      skills: [
        { skillId: ae.skills.discovery, name: 'Discovery', level: 4, target: 3, gap: -1 },
        { skillId: ae.skills.forecasting, name: 'Forecasting', level: 3 },
        { skillId: ae.skills.negotiation, name: 'Negotiation', level: 2, target: 4, gap: 2 },
        { skillId: ae.skills.objections, name: 'Objection handling', target: 3 },
      ],
      weaknesses: [ae.skills.negotiation],
      updatedAt: expect.any(String),
    });
  });

  it('lists only units of kind team as teams', async () => {
    const profile = await getLearnerProfile(t.db, orgA, ae.userId);
    expect(profile?.teams.map((team) => team.id)).not.toContain(ae.divisionId);
  });

  it('ignores the targets of other job roles', async () => {
    const otherRole = await seedJobRole(t.db, orgA, 'Sales Engineer');
    await addTarget(t.db, orgA, otherRole, ae.skills.forecasting, 5);
    const profile = await getLearnerProfile(t.db, orgA, ae.userId);
    const forecasting = profile?.skills.find((s) => s.skillId === ae.skills.forecasting);
    expect(forecasting).toEqual({ skillId: ae.skills.forecasting, name: 'Forecasting', level: 3 });
  });
});

describe('getLearnerProfile: a learner with no profile row', () => {
  it('shows levels, with no job role and no targets', async () => {
    const userId = await seedPerson(t.db, orgA);
    await addLevel(t.db, {
      organisationId: orgA,
      userId,
      skillId: ae.skills.negotiation,
      level: 1,
    });
    const profile = await getLearnerProfile(t.db, orgA, userId);
    expect(profile).toEqual({
      userId,
      teams: [],
      skills: [{ skillId: ae.skills.negotiation, name: 'Negotiation', level: 1 }],
      weaknesses: [],
      updatedAt: expect.any(String),
    });
    expect(profile).not.toHaveProperty('jobRole');
  });

  it('is empty when nothing is known yet', async () => {
    const userId = await seedPerson(t.db, orgA);
    const profile = await getLearnerProfile(t.db, orgA, userId);
    expect(profile).toMatchObject({ userId, teams: [], skills: [], weaknesses: [] });
  });
});

describe('getLearnerProfile: a profile with a job role but no levels', () => {
  it('shows every target as unassessed', async () => {
    const userId = await seedPerson(t.db, orgA);
    await t.db
      .insert(schema.learnerProfiles)
      .values({ userId, organisationId: orgA, jobRoleId: ae.jobRole.id });
    const profile = await getLearnerProfile(t.db, orgA, userId);
    expect(profile?.skills.every((s) => s.level === undefined && s.gap === undefined)).toBe(true);
    expect(profile?.skills.map((s) => s.name)).toEqual([
      'Discovery',
      'Negotiation',
      'Objection handling',
    ]);
    expect(profile?.weaknesses).toEqual([]);
  });
});

describe('getLearnerProfile: updatedAt', () => {
  it('dates the profile by its latest change', async () => {
    const later = new Date('2030-01-02T03:04:05.000Z');
    const userId = await seedPerson(t.db, orgA);
    const skillId = await seedSkill(t.db, orgA, 'Pipeline hygiene');
    await addLevel(t.db, { organisationId: orgA, userId, skillId, level: 3, updatedAt: later });
    const profile = await getLearnerProfile(t.db, orgA, userId);
    expect(profile?.updatedAt).toBe(later.toISOString());
  });
});

describe('getLearnerProfile: who can be found', () => {
  it('is undefined for a learner of another organisation', async () => {
    expect(await getLearnerProfile(t.db, orgB, ae.userId)).toBeUndefined();
  });

  it('is undefined for an unknown user', async () => {
    expect(
      await getLearnerProfile(t.db, orgA, '00000000-0000-4000-8000-000000000000'),
    ).toBeUndefined();
  });

  it('is undefined for a deactivated user', async () => {
    const userId = await seedPerson(t.db, orgA, {
      status: 'deactivated',
      deactivatedAt: new Date(),
    });
    expect(await getLearnerProfile(t.db, orgA, userId)).toBeUndefined();
  });

  it('finds an invited user who has not signed in yet', async () => {
    const userId = await seedPerson(t.db, orgA, { status: 'invited' });
    expect(await getLearnerProfile(t.db, orgA, userId)).toMatchObject({ userId });
  });
});
