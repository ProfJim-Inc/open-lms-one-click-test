import { findPersonForSignIn, schema } from '@open-lms/db';
import { seedPerson, type TestDb } from '@open-lms/db/testing';

export interface MappedPerson {
  userId: string;
  subject: string;
  groupPath: string;
}

/** A signed-in person whose web sign-in gave them this role through a sign-in group mapping. */
export async function seedMappedRole(
  db: TestDb,
  organisationId: string,
  role = 'author',
): Promise<MappedPerson> {
  const subject = crypto.randomUUID();
  const groupPath = `/Learning/${subject}`;
  const userId = await seedPerson(db, organisationId, { externalId: subject, status: 'active' });
  await db.insert(schema.groupRoleMappings).values({ organisationId, groupPath, role });
  await findPersonForSignIn(db, subject, [groupPath]);
  return { userId, subject, groupPath };
}

/** The person's role rows, oldest first, to compare before and after a request. */
export const roleRowsOf = (db: TestDb, userId: string) =>
  db.query.roleAssignments.findMany({
    where: (row, { eq }) => eq(row.userId, userId),
    orderBy: (row, { asc }) => asc(row.id),
  });

/** The audit records about the person, to compare before and after a request. */
export const auditAbout = (db: TestDb, userId: string) =>
  db.query.auditEvents.findMany({
    where: (event, { eq }) => eq(event.targetId, userId),
    orderBy: (event, { asc }) => asc(event.id),
  });
