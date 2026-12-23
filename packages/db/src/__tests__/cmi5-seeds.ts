import { randomUUID } from 'node:crypto';
import {
  addCmi5Package,
  type Cmi5Opening,
  type Cmi5PackageRow,
  type NewCmi5Package,
  type NewXapiDocument,
  openCmi5Launch,
} from '../courses/cmi5/index.js';
import { type Database } from '../sign-in.js';
import { type SeededEnrolment } from './course-seeds.js';
import { hashOf, launchAt } from './scorm-seeds.js';

export const textDocument = (text: string): NewXapiDocument => ({
  content: new TextEncoder().encode(text),
  contentType: 'text/plain',
  etag: hashOf(text),
});

export async function seedCmi5Package(
  db: Database,
  organisationId: string,
  courseId: string,
  changes: Partial<NewCmi5Package> = {},
): Promise<Cmi5PackageRow> {
  const actor = { organisationId, id: null, requestId: null };
  const result = await addCmi5Package(db, actor, {
    id: randomUUID(),
    courseId,
    title: 'Fire safety',
    structure: { id: 'https://example.test/course' },
    warnings: [],
    totalBytes: 10,
    storagePrefix: `cmi5/${courseId}/`,
    files: [{ path: 'Index.html', pathKey: 'index.html', size: 10, contentType: 'text/html' }],
    ...changes,
  });
  if (result.status !== 'added') {
    throw new Error(`the package was refused: ${result.status}`);
  }
  return result.package;
}

/** Launches a cmi5 course or item; the record counts its launches, standing in for the library's. */
export async function launchCmi5(
  db: Database,
  { organisationId, userId, courseId }: SeededEnrolment,
  { validForSeconds = 60 as number, fail = false, itemId = null as string | null } = {},
) {
  const tokenHash = hashOf(randomUUID());
  const grantId = randomUUID();
  let opened = { packageId: '', registrationId: '' };
  const open = async (chosen: Cmi5PackageRow, record: unknown): Promise<Cmi5Opening> => {
    const before = record as { registrationId: string; launches: number } | undefined;
    const registrationId = before?.registrationId ?? randomUUID();
    opened = { packageId: chosen.id, registrationId };
    return {
      registrationId,
      record: { registrationId, launches: (before?.launches ?? 0) + 1 },
      tokenHash,
      grantId,
      grant: { used: false },
      statements: [{ id: randomUUID(), statement: { verb: 'launched' }, storedAt: new Date() }],
      launchData: { stateId: 'LMS.LaunchData', document: textDocument(grantId) },
    };
  };
  const result = await launchAt(
    db,
    { organisationId, userId, courseId, itemId },
    async (tx, { attempt, launchId }) => {
      const launch = { organisationId, userId, courseId, itemId, attemptId: attempt.id, launchId };
      await openCmi5Launch(tx, { ...launch, validForSeconds }, open);
      if (fail) {
        throw new Error('a later step failed');
      }
    },
  );
  if (result.status !== 'launched') {
    throw new Error(`the launch was refused: ${result.status}`);
  }
  return {
    ...opened,
    tokenHash,
    grantId,
    launchId: result.launchId,
    attemptId: result.attempt.id,
  };
}
