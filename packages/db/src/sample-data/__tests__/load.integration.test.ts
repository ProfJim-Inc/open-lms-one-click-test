import { createHash, randomUUID } from 'node:crypto';
import { eq, getTableName, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  sqlStateOf,
  SQLSTATE,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { LINK_CONTENT, seedEnrolment } from '../../__tests__/course-seeds.js';
import { launchCmi5, seedCmi5Package } from '../../__tests__/cmi5-seeds.js';
import { LINK_ITEM, seedItem, seedModule } from '../../__tests__/module-seeds.js';
import { seedEveryLtiTable } from '../../__tests__/lti-seeds.js';
import { launchScorm, seedScormPackage } from '../../__tests__/scorm-seeds.js';
import { seedFileEnrolment } from '../../__tests__/video-seeds.js';
import { recordAudit } from '../../audit.js';
import { recordConsent } from '../../consents.js';
import { deactivatePerson, type PeoplePolicy } from '../../people/index.js';
import * as schema from '../../schema.js';
import { createScimToken } from '../../scim-tokens.js';
import { SAMPLE_ORGANISATION_ID, sampleId } from '../ids.js';
import { loadSampleData } from '../load.js';
import { removeSampleData } from '../remove.js';
import { SECTIONS } from '../sections.js';

// The people functions take their rules from the API; any rule will do to make one change.
const anyone: PeoplePolicy = {
  mayAct: () => true,
  mayManage: () => true,
  mayAssign: () => true,
  canManageRoles: () => true,
  protectedRole: 'it_admin',
};
// Worked out here: a stored token is only ever the digest of a secret nobody keeps.
const tokenFor = (label: string) => ({
  id: randomUUID(),
  tokenHash: createHash('sha256').update(label).digest('hex'),
  label,
});

const TODAY = new Date('2026-12-21T00:00:00Z');
const FIFTY = { people: 50, today: TODAY };

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

beforeEach(async () => {
  await removeSampleData(t.db, { force: true });
});

// Every table that belongs to an organisation, asked of the database itself, so a table added
// later is checked without anyone remembering to list it here.
async function organisationTables(): Promise<string[]> {
  const found = await t.db.execute<{ table_name: string }>(sql`
    select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'organisation_id'
    order by table_name`);
  return found.rows.map((row) => row.table_name);
}

async function rowsOfSample(table: string): Promise<number> {
  const found = await t.db.execute<{ n: number }>(sql`
    select count(*)::int as n from ${sql.identifier(table)}
    where organisation_id = ${SAMPLE_ORGANISATION_ID}`);
  return found.rows[0].n;
}

// The whole database as text: one line for every row of every table, in a fixed order.
async function snapshot(): Promise<string> {
  const tables = await t.db.execute<{ table_name: string }>(sql`
    select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`);
  const lines: string[] = [];
  for (const { table_name: table } of tables.rows) {
    const rows = await t.db.execute(
      sql`select row_to_json(x)::text as row from ${sql.identifier(table)} x order by 1`,
    );
    lines.push(...rows.rows.map((row) => `${table} ${row.row as string}`));
  }
  return lines.join('\n');
}

// Someone watching an uploaded file: a course that plays it, and an address it loads from.
async function someoneWatching(org: string): Promise<void> {
  const { id: enrolmentId, videoId } = await seedFileEnrolment(t.db, org);
  const [attempt] = await t.db
    .insert(schema.attempts)
    .values({ organisationId: org, enrolmentId })
    .returning();
  await t.db.insert(schema.videoPlaybackGrants).values({
    organisationId: org,
    attemptId: attempt.id,
    videoId,
    tokenHash: tokenFor(`playing ${org}`).tokenHash,
    expiresAt: new Date(Date.now() + 60_000),
  });
}

async function anotherOrganisation(): Promise<string> {
  const org = await seedOrganisation(t.db);
  await t.db.insert(schema.organisationSetups).values({ organisationId: org });
  const lead = await seedPerson(t.db, org, { externalId: `real-${org}`, status: 'active' });
  const unit = await seedUnit(t.db, org);
  await t.db
    .insert(schema.orgUnitMembers)
    .values({ orgUnitId: unit, userId: lead, organisationId: org });
  await t.db
    .insert(schema.roleAssignments)
    .values({ organisationId: org, userId: lead, role: 'admin' });
  const [course] = await t.db
    .insert(schema.courses)
    .values({ organisationId: org, title: 'Real course', published: true, ...LINK_CONTENT })
    .returning();
  const [enrolment] = await t.db
    .insert(schema.enrolments)
    .values({ organisationId: org, userId: lead, courseId: course.id })
    .returning();
  await t.db.insert(schema.attempts).values({ organisationId: org, enrolmentId: enrolment.id });
  await someoneWatching(org);
  const played = await seedEnrolment(t.db, org);
  await seedScormPackage(t.db, org, played.courseId);
  await launchScorm(t.db, played);
  const told = await seedEnrolment(t.db, org);
  await seedCmi5Package(t.db, org, told.courseId);
  await launchCmi5(t.db, told);
  const [divided] = await t.db
    .insert(schema.courses)
    .values({ organisationId: org, title: 'Real course of modules' })
    .returning();
  await seedItem(t.db, await seedModule(t.db, { organisationId: org, courseId: divided.id }));
  await t.db.insert(schema.libraryItems).values({ ...LINK_ITEM, organisationId: org });
  await t.db.insert(schema.learnerActivity).values({
    organisationId: org,
    userId: lead,
    lastActiveAt: new Date(),
  });
  await t.db
    .insert(schema.enrolmentRules)
    .values({ organisationId: org, courseId: course.id, kind: 'organisation' });
  const [path] = await t.db
    .insert(schema.learningPaths)
    .values({ organisationId: org, title: 'Real path' })
    .returning();
  await t.db
    .insert(schema.learningPathCourses)
    .values({ organisationId: org, pathId: path.id, courseId: course.id, position: 0 });
  await t.db
    .insert(schema.learningPathAssignments)
    .values({ organisationId: org, pathId: path.id, kind: 'person', userId: lead });
  const [skill] = await t.db
    .insert(schema.skills)
    .values({ organisationId: org, name: 'Real skill' })
    .returning();
  const [job] = await t.db
    .insert(schema.jobRoles)
    .values({ organisationId: org, name: 'Real job' })
    .returning();
  await t.db
    .insert(schema.roleSkillTargets)
    .values({ organisationId: org, jobRoleId: job.id, skillId: skill.id, targetLevel: 3 });
  await t.db.insert(schema.learnerProfiles).values({ organisationId: org, userId: lead });
  await t.db
    .insert(schema.learnerSkillLevels)
    .values({ organisationId: org, userId: lead, skillId: skill.id, level: 3, source: 'manual' });
  await recordConsent(t.db, {
    organisationId: org,
    userId: lead,
    source: 'hr',
    granted: true,
    noticeVersion: 'v1',
  });
  await t.db.insert(schema.aiProviderKeys).values({
    organisationId: org,
    provider: 'openai',
    model: 'm1',
    sealedKey: 'sealed',
    sealedWith: 'k1',
    lastFour: '0001',
    inUse: true,
  });
  const [connection] = await t.db
    .insert(schema.connectorConnections)
    .values({ organisationId: org, provider: 'hubspot', sealedKey: 'sealed', sealedWith: 'k1' })
    .returning();
  const sealed = { provider: 'google_drive', sealedKey: 'sealed', sealedWith: 'k1' };
  await t.db
    .insert(schema.connectorApps)
    .values({ organisationId: org, clientId: 'client', ...sealed });
  await t.db.insert(schema.connectorSignIns).values({
    organisationId: org,
    userId: lead,
    stateHash: 'a'.repeat(64),
    expiresAt: new Date(),
    ...sealed,
  });
  await t.db.insert(schema.connectorRecords).values({
    connectionId: connection.id,
    organisationId: org,
    kind: 'deal',
    externalId: '1',
    title: 'A deal',
    allowedPrincipals: ['email:someone@example.test'],
  });
  await t.db
    .insert(schema.contextPolicies)
    .values({ organisationId: org, itemId: course.id, allowedFields: ['role', 'team'] });
  const [group] = await t.db
    .insert(schema.groups)
    .values({ organisationId: org, name: 'Real group' })
    .returning();
  await t.db
    .insert(schema.groupMembers)
    .values({ organisationId: org, groupId: group.id, userId: lead });
  await t.db
    .insert(schema.groupRoleMappings)
    .values({ organisationId: org, groupPath: '/Real', role: 'author' });
  await t.db
    .insert(schema.mcpSettings)
    .values({ organisationId: org, enabled: true, chatgpt: false, claude: true, version: 1 });
  const picture = {
    organisationId: org,
    contentType: 'image/png',
    bytes: Buffer.from('x'),
  } as const;
  await t.db.insert(schema.learnerBackgrounds).values(picture);
  await t.db.insert(schema.brandLogos).values(picture);
  await t.db.insert(schema.aiCoaches).values({ organisationId: org, name: 'Ada' });
  await t.db
    .insert(schema.brandLooks)
    .values({ organisationId: org, mainColor: '#7A1F2B', accentColor: '#C2410C' });
  await t.db.insert(schema.personInvites).values({
    organisationId: org,
    userId: lead,
    tokenHash: createHash('sha256').update(org).digest('hex'),
    expiresAt: TODAY,
  });
  await t.db.transaction((tx) =>
    recordAudit(
      tx,
      { id: lead, organisationId: org, requestId: 'req-real' },
      { action: 'person.created', targetId: lead, details: {} },
    ),
  );
  await createScimToken(
    t.db,
    { id: lead, organisationId: org, requestId: 'req-real' },
    anyone,
    tokenFor('Real directory'),
  );
  await seedEveryLtiTable(t.db, org);
  return org;
}

describe('loading', () => {
  it('writes the organisation under its fixed id, dated before everything in it', async () => {
    await loadSampleData(t.db, FIFTY);

    const [org] = await t.db
      .select()
      .from(schema.organisations)
      .where(eq(schema.organisations.id, SAMPLE_ORGANISATION_ID));
    expect(org.name).toBe('Sample organisation');
    expect(org.createdAt).toEqual(new Date('2026-05-25T09:00:00Z'));
    expect(await t.db.select().from(schema.organisationSetups)).toEqual([
      {
        organisationId: SAMPLE_ORGANISATION_ID,
        completedAt: new Date('2026-05-26T09:00:00Z'),
        version: 1,
        signIn: null,
        people: null,
        content: null,
      },
    ]);
  });

  it('writes exactly these rows for 50 people, which every constraint accepts', async () => {
    const result = await loadSampleData(t.db, FIFTY);

    expect(result).toEqual({
      loaded: true,
      counts: {
        people: 50,
        units: 13,
        'unit members': 48,
        roles: 20,
        groups: 6,
        'group members': 39,
        courses: 8,
        'courses of modules': 1,
        'course modules': 3,
        'course items': 6,
        enrolments: 147,
        skills: 9,
        'job roles': 7,
        'skill targets': 17,
        'learner profiles': 42,
        'skill levels': 120,
        'consent answers': 73,
        consents: 58,
        'completed setup': 1,
      },
    });
  });

  it('says what it wrote, and the database agrees table by table', async () => {
    const result = await loadSampleData(t.db, FIFTY);
    const counts = result.loaded ? result.counts : {};
    const stored: Record<string, number> = {};
    for (const table of await organisationTables()) {
      stored[table] = await rowsOfSample(table);
    }

    expect(stored).toEqual({
      // None: nobody has opened a course through the API.
      attempts: 0,
      // None: no course of the sample plays an uploaded file.
      videos: 0,
      video_playback_grants: 0,
      // None: a load is not something someone did.
      audit_events: 0,
      // None: a token is the digest of a secret, and an invented one would be a credential.
      scim_tokens: 0,
      // None: a connection needs a company's own key.
      connector_connections: 0,
      connector_records: 0,
      connector_apps: 0,
      connector_sign_ins: 0,
      // None: a key belongs to one company.
      ai_provider_keys: 0,
      // None: a package is files in the store, and the sample writes only to the database.
      scorm_packages: 0,
      scorm_attempts: 0,
      cmi5_packages: 0,
      cmi5_registrations: 0,
      xapi_statements: 0,
      consent_events: counts['consent answers'],
      // None: an invented mapping would hand out roles at sign-in.
      group_role_mappings: 0,
      groups: counts.groups,
      group_members: counts['group members'],
      consents: counts.consents,
      // Nothing yet: the items a policy is for get their table later.
      context_policies: 0,
      courses: counts.courses + counts['courses of modules'],
      course_modules: counts['course modules'],
      course_items: counts['course items'],
      // None yet: an author adds what the organisation has.
      library_items: 0,
      enrolments: counts.enrolments,
      enrolment_rules: 0,
      // A view: who the rules cover.
      enrolment_rule_matches: 0,
      // Kept by triggers: one row for an organisation whose people or groups ever changed.
      enrolment_rule_versions: 1,
      job_roles: counts['job roles'],
      // None, as for attempts: it notes when someone last learned.
      learner_activity: 0,
      // None: without a row the organisation has the theme's own look.
      learner_backgrounds: 0,
      brand_logos: 0,
      ai_coaches: 0,
      brand_looks: 0,
      learning_paths: 0,
      learning_path_courses: 0,
      learning_path_assignments: 0,
      learning_path_coverage: 0,
      learning_path_learners: 0,
      // A view: who the assignments cover.
      learning_path_assignment_matches: 0,
      learner_profiles: counts['learner profiles'],
      learner_skill_levels: counts['skill levels'],
      // None: a tool is an outside service, and an invented one would open nothing.
      lti_tools: 0,
      lti_launches: 0,
      lti_line_items: 0,
      lti_results: 0,
      lti_access_tokens: 0,
      lti_subjects: 0,
      // None: an organisation without a row has the defaults.
      mcp_settings: 0,
      // Kept by triggers: a row for each unit and each unit above it, itself included.
      org_unit_ancestors: 26,
      org_unit_tree_versions: 1,
      org_unit_members: counts['unit members'],
      org_units: counts.units,
      organisation_setups: counts['completed setup'],
      // None: an invite ends in a link someone could open.
      person_invites: 0,
      role_assignments: counts.roles,
      role_skill_targets: counts['skill targets'],
      skills: counts.skills,
      users: counts.people,
    });
  });

  it('stores the dates it was given, not the time it ran', async () => {
    await loadSampleData(t.db, FIFTY);

    const people = await t.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.organisationId, SAMPLE_ORGANISATION_ID));
    const latest = Math.max(
      ...people.flatMap((p) => [p.createdAt.getTime(), p.updatedAt.getTime()]),
    );
    expect(latest).toBeLessThan(TODAY.getTime());
  });

  it('gives the same database every time', async () => {
    await loadSampleData(t.db, FIFTY);
    const first = await snapshot();
    await removeSampleData(t.db);

    await loadSampleData(t.db, FIFTY);

    expect(await snapshot()).toBe(first);
  });

  it.each([49, 0, -1, 50.5, Number.NaN, 1_000_001])(
    'refuses %d people before it touches the database',
    async (people) => {
      // Not the real one: with the limit gone it would be written to for hours.
      const untouched = { transaction: () => Promise.reject(new Error('reached the database')) };

      await expect(loadSampleData(untouched as never, { people, today: TODAY })).rejects.toThrow(
        'people must be a whole number from 50 to 1000000',
      );
    },
  );

  it('refuses a today that is not a date', async () => {
    await expect(loadSampleData(t.db, { people: 50, today: new Date('nonsense') })).rejects.toThrow(
      'today is not a date',
    );
  });
});

describe('loading twice', () => {
  it('changes nothing the second time and says how many people are there', async () => {
    await loadSampleData(t.db, FIFTY);
    const before = await snapshot();

    const again = await loadSampleData(t.db, FIFTY);

    expect(again).toEqual({ loaded: false, people: 50 });
    expect(await snapshot()).toBe(before);
  });

  it('changes nothing when asked for a different number or day', async () => {
    await loadSampleData(t.db, FIFTY);
    const before = await snapshot();

    const again = await loadSampleData(t.db, {
      people: 80,
      today: new Date('2027-01-01T00:00:00Z'),
    });

    expect(again).toEqual({ loaded: false, people: 50 });
    expect(await snapshot()).toBe(before);
  });

  it('keeps what happened since, such as a first sign-in', async () => {
    await loadSampleData(t.db, FIFTY);
    await t.db
      .update(schema.users)
      .set({ externalId: 'real-subject', status: 'active' })
      .where(eq(schema.users.id, sampleId('person', 0)));

    await loadSampleData(t.db, FIFTY);

    const [admin] = await t.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, sampleId('person', 0)));
    expect([admin.externalId, admin.status]).toEqual(['real-subject', 'active']);
  });
});

describe('a load that fails part way', () => {
  it('leaves nothing behind when the very first people cannot be written', async () => {
    // A stranger already holds the sign-in id the sample would give its seventh person.
    const org = await seedOrganisation(t.db);
    await seedPerson(t.db, org, { externalId: 'sample-subject-7' });

    expect(await sqlStateOf(loadSampleData(t.db, FIFTY))).toBe(SQLSTATE.unique);

    expect(await rowsOfSample('users')).toBe(0);
    await t.db.delete(schema.organisations).where(eq(schema.organisations.id, org));
  });

  it('leaves nothing behind when the last table of all cannot be written', async () => {
    const own = await openTestDb();
    const last = getTableName(SECTIONS[SECTIONS.length - 1].table);
    await own.db.execute(sql`
      create function refuse() returns trigger language plpgsql as
      $$ begin raise exception 'refused' using errcode = 'P0001'; end $$`);
    await own.db.execute(
      sql`create trigger refuse before insert on ${sql.identifier(last)} execute function refuse()`,
    );

    expect(await sqlStateOf(loadSampleData(own.db, FIFTY))).toBe('P0001');

    const tables = await own.db.execute<{ table_name: string }>(sql`
      select table_name from information_schema.tables
      where table_schema = 'public' and table_type = 'BASE TABLE'`);
    for (const { table_name: table } of tables.rows) {
      const found = await own.db.execute(sql`select 1 from ${sql.identifier(table)} limit 1`);
      expect([table, found.rows.length]).toEqual([table, 0]);
    }
    await own.close();
  });
});

describe('another organisation', () => {
  // Every row the sample writes carries the sample organisation's id, which starts with this.
  const withoutSample = (whole: string): string =>
    whole
      .split('\n')
      .filter((line) => !line.includes('5eed5eed-'))
      .join('\n');

  it('is byte for byte the same while the sample is there and after it is removed', async () => {
    const other = await anotherOrganisation();
    const before = await snapshot();

    await loadSampleData(t.db, FIFTY);
    const during = await snapshot();
    await removeSampleData(t.db);

    expect(during).not.toBe(before);
    expect(withoutSample(during)).toBe(before);
    expect(await snapshot()).toBe(before);
    expect(before).toContain(other);
    await t.db.delete(schema.organisations).where(eq(schema.organisations.id, other));
  });

  it('has a row in every table that belongs to an organisation, so each one is checked', async () => {
    const other = await anotherOrganisation();

    for (const table of await organisationTables()) {
      const found = await t.db.execute<{ n: number }>(
        sql`select count(*)::int as n from ${sql.identifier(table)} where organisation_id = ${other}`,
      );
      expect([table, found.rows[0].n > 0]).toEqual([table, true]);
    }
    await t.db.delete(schema.organisations).where(eq(schema.organisations.id, other));
  });
});

describe('removing', () => {
  it('deletes the organisation and says how many people went', async () => {
    await loadSampleData(t.db, FIFTY);

    expect(await removeSampleData(t.db)).toEqual({ removed: true, people: 50 });
  });

  it('leaves no row of the sample organisation in any table', async () => {
    await loadSampleData(t.db, FIFTY);

    await removeSampleData(t.db);

    const tables = await organisationTables();
    expect(tables.length).toBeGreaterThanOrEqual(14);
    for (const table of tables) {
      expect([table, await rowsOfSample(table)]).toEqual([table, 0]);
    }
  });

  it('does nothing when there is no sample organisation', async () => {
    const before = await snapshot();

    expect(await removeSampleData(t.db)).toEqual({ removed: false, reason: 'not-loaded' });
    expect(await snapshot()).toBe(before);
  });

  it('removes people who have signed in since and what they did', async () => {
    await loadSampleData(t.db, FIFTY);
    await t.db
      .update(schema.users)
      .set({ externalId: 'real-subject', status: 'active' })
      .where(eq(schema.users.id, sampleId('person', 5)));

    expect(await removeSampleData(t.db)).toEqual({ removed: true, people: 50 });
  });
});

describe('removing when someone has added rows of their own to the sample organisation', () => {
  const addStranger = () =>
    seedPerson(t.db, SAMPLE_ORGANISATION_ID, { email: 'owner@example.test' });

  it('stops and says which tables hold them', async () => {
    await loadSampleData(t.db, FIFTY);
    const stranger = await addStranger();
    await t.db
      .insert(schema.courses)
      .values({ organisationId: SAMPLE_ORGANISATION_ID, title: 'Made by the owner' });
    await t.db.insert(schema.orgUnitMembers).values({
      organisationId: SAMPLE_ORGANISATION_ID,
      orgUnitId: sampleId('unit', 0),
      userId: stranger,
    });
    const before = await snapshot();

    const result = await removeSampleData(t.db);

    expect(result).toEqual({
      removed: false,
      reason: 'has-other-rows',
      added: { users: 1, courses: 1, org_unit_members: 1 },
    });
    expect(await snapshot()).toBe(before);
  });

  it('counts what a sample person did when the row has an id of its own', async () => {
    await loadSampleData(t.db, FIFTY);
    await t.db.insert(schema.enrolments).values({
      organisationId: SAMPLE_ORGANISATION_ID,
      userId: sampleId('person', 9),
      courseId: sampleId('course', 0),
    });

    expect(await removeSampleData(t.db)).toMatchObject({ added: { enrolments: 1 } });
    await removeSampleData(t.db, { force: true });
  });

  it('does not count a link the owner made between two sample rows', async () => {
    await loadSampleData(t.db, FIFTY);
    await t.db.insert(schema.orgUnitMembers).values({
      organisationId: SAMPLE_ORGANISATION_ID,
      orgUnitId: sampleId('unit', 5),
      userId: sampleId('person', 0),
    });

    expect(await removeSampleData(t.db)).toEqual({ removed: true, people: 50 });
  });

  it('removes them too when forced', async () => {
    await loadSampleData(t.db, FIFTY);
    await addStranger();

    expect(await removeSampleData(t.db, { force: true })).toEqual({ removed: true, people: 51 });
    expect(await rowsOfSample('users')).toBe(0);
  });
});

describe('audit records', () => {
  const admin = {
    id: sampleId('person', 0),
    organisationId: SAMPLE_ORGANISATION_ID,
    requestId: 'r1',
  };
  const deactivateNine = () => deactivatePerson(t.db, admin, anyone, sampleId('person', 9));

  it('are not written by a load: nobody did what the sample shows', async () => {
    await loadSampleData(t.db, FIFTY);

    expect(await rowsOfSample('audit_events')).toBe(0);
  });

  it('written by a change to a sample person, stop the removal and are listed', async () => {
    await loadSampleData(t.db, FIFTY);
    expect(await deactivateNine()).toMatchObject({ ok: true });
    const before = await snapshot();

    expect(await removeSampleData(t.db)).toEqual({
      removed: false,
      reason: 'has-other-rows',
      added: { audit_events: 1 },
    });
    expect(await snapshot()).toBe(before);
  });

  it('go with the organisation when forced, and those of another organisation stay', async () => {
    const other = await anotherOrganisation();
    await loadSampleData(t.db, FIFTY);
    await deactivateNine();
    const theirs = () =>
      t.db.select().from(schema.auditEvents).where(eq(schema.auditEvents.organisationId, other));
    const before = await theirs();

    expect(await removeSampleData(t.db, { force: true })).toEqual({ removed: true, people: 50 });
    expect(await rowsOfSample('audit_events')).toBe(0);
    expect(await theirs()).toEqual(before);
    // Its person was added, its SCORM and cmi5 packages uploaded, and its SCIM token made.
    expect(before).toHaveLength(4);
  });

  it('of a change the directory made, under a SCIM token, count the same', async () => {
    await loadSampleData(t.db, FIFTY);
    const token = { type: 'scim_token' as const, id: randomUUID() };
    await t.db.transaction((tx) =>
      recordAudit(
        tx,
        { ...token, organisationId: SAMPLE_ORGANISATION_ID, requestId: 'r2' },
        { action: 'person.deactivated', targetId: sampleId('person', 22), details: {} },
      ),
    );

    expect(await removeSampleData(t.db)).toMatchObject({ added: { audit_events: 1 } });
    expect(await removeSampleData(t.db, { force: true })).toMatchObject({ removed: true });
    expect(await rowsOfSample('audit_events')).toBe(0);
  });

  it('cannot be deleted one by one, so removing is the only way they go', async () => {
    await loadSampleData(t.db, FIFTY);
    await deactivateNine();

    const deleted = t.db
      .delete(schema.auditEvents)
      .where(eq(schema.auditEvents.organisationId, SAMPLE_ORGANISATION_ID));

    await expect(deleted).rejects.toThrow();
    expect(await rowsOfSample('audit_events')).toBe(1);
  });
});

describe('SCIM tokens', () => {
  it('made for the sample organisation stop the removal, with the record of making them', async () => {
    await loadSampleData(t.db, FIFTY);
    const admin = {
      id: sampleId('person', 0),
      organisationId: SAMPLE_ORGANISATION_ID,
      requestId: 'r3',
    };
    expect(await createScimToken(t.db, admin, anyone, tokenFor('Sample directory'))).toBeDefined();
    const before = await snapshot();

    expect(await removeSampleData(t.db)).toEqual({
      removed: false,
      reason: 'has-other-rows',
      added: { audit_events: 1, scim_tokens: 1 },
    });
    expect(await snapshot()).toBe(before);
  });

  it('go with the organisation when forced, and another organisation keeps its own', async () => {
    const other = await anotherOrganisation();
    await loadSampleData(t.db, FIFTY);
    const admin = {
      id: sampleId('person', 0),
      organisationId: SAMPLE_ORGANISATION_ID,
      requestId: 'r4',
    };
    await createScimToken(t.db, admin, anyone, tokenFor('Sample directory'));
    const theirs = () =>
      t.db.select().from(schema.scimTokens).where(eq(schema.scimTokens.organisationId, other));
    const before = await theirs();

    expect(await removeSampleData(t.db, { force: true })).toEqual({ removed: true, people: 50 });
    expect(await rowsOfSample('scim_tokens')).toBe(0);
    expect(await theirs()).toEqual(before);
    expect(before).toHaveLength(1);
  });
});

describe('removing when a table would keep rows of the sample organisation', () => {
  // A table added one day without `on delete cascade` to its organisation, acted out here by
  // taking that rule off a table that has it.
  it('stops, says which table, and puts everything back', async () => {
    const own = await openTestDb();
    const constraints = await own.db.execute<{ conname: string }>(sql`
      select conname from pg_constraint
      where conrelid = 'consent_events'::regclass and contype = 'f'`);
    for (const { conname } of constraints.rows) {
      await own.db.execute(
        sql`alter table consent_events drop constraint ${sql.identifier(conname)}`,
      );
    }
    await loadSampleData(own.db, FIFTY);
    const people = () =>
      own.db
        .select()
        .from(schema.users)
        .where(eq(schema.users.organisationId, SAMPLE_ORGANISATION_ID));

    await expect(removeSampleData(own.db)).rejects.toThrow(
      'consent_events keeps rows when their organisation is deleted',
    );

    expect(constraints.rows).toHaveLength(1);
    expect(await people()).toHaveLength(50);
    await own.close();
  });
});

describe('many people', () => {
  it('loads and removes 5,000 in batches', async () => {
    const started = performance.now();
    const result = await loadSampleData(t.db, { people: 5000, today: TODAY });
    const loaded = performance.now();
    const removed = await removeSampleData(t.db);
    const finished = performance.now();

    expect(result.loaded && result.counts.people).toBe(5000);
    expect(removed).toEqual({ removed: true, people: 5000 });
    console.info(
      `5,000 people: ${JSON.stringify(result.loaded && result.counts)}; loaded in ${Math.round(loaded - started)} ms, removed in ${Math.round(finished - loaded)} ms`,
    );
  }, 120_000);
});
