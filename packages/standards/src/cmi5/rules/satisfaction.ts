import { type Cmi5Au, type Cmi5Block, type Cmi5Course } from '../course/types.js';
import { cmi5ActivityId } from '../launch/activity-ids.js';
import { type Cmi5AuRecord, type Cmi5LmsResult, type Cmi5Registration } from './types.js';
import { satisfiedStatement } from './lms-statements.js';

/** Whether the AU's moveOn criteria are met (13.1.4), a waived AU counting as met (9.3.9). */
export function cmi5AuSatisfied(record: Cmi5AuRecord): boolean {
  if (record.waived !== null) {
    return true;
  }
  const completed = record.completedAt !== null;
  const passed = record.passed !== null;
  switch (record.moveOn) {
    case 'NotApplicable':
      return true;
    case 'Completed':
      return completed;
    case 'Passed':
      return passed;
    case 'CompletedAndPassed':
      return completed && passed;
    case 'CompletedOrPassed':
      return completed || passed;
  }
}

export interface Cmi5Satisfaction {
  /** Publisher ids of the satisfied AUs and blocks, in document order. */
  aus: string[];
  blocks: string[];
  course: boolean;
}

function blockAus(block: Cmi5Block): Cmi5Au[] {
  return block.children.flatMap((child) => (child.kind === 'au' ? [child] : blockAus(child)));
}

/** Which AUs, blocks and whether the course have met their moveOn criteria (9.3.9). */
export function evaluateCmi5Satisfaction(
  course: Cmi5Course,
  registration: Cmi5Registration,
): Cmi5Satisfaction {
  const met = new Set(registration.aus.filter(cmi5AuSatisfied).map((record) => record.publisherId));
  const satisfied = new Set(course.aus.map((au) => au.id).filter((id) => met.has(id)));
  return {
    aus: [...satisfied],
    blocks: course.blocks
      .filter((block) => blockAus(block).every((au) => satisfied.has(au.id)))
      .map((block) => block.id),
    course: course.aus.every((au) => satisfied.has(au.id)),
  };
}

interface DueObject {
  objectId: string;
  publisherId: string;
  kind: 'block' | 'course';
}

function satisfiedObjects(course: Cmi5Course, registration: Cmi5Registration): DueObject[] {
  const state = evaluateCmi5Satisfaction(course, registration);
  const satisfiedBlocks = new Set(state.blocks);
  const base = registration.activityIdBase;
  const due: DueObject[] = course.blocks
    .filter((block) => satisfiedBlocks.has(block.id))
    .sort((a, b) => b.blockIds.length - a.blockIds.length)
    .map((block) => ({
      objectId: cmi5ActivityId({ base, publisherId: block.id, kind: 'block' }),
      publisherId: block.id,
      kind: 'block',
    }));
  if (state.course) {
    const objectId = cmi5ActivityId({ base, publisherId: course.id, kind: 'course' });
    due.push({ objectId, publisherId: course.id, kind: 'course' });
  }
  return due;
}

/**
 * The satisfied statements now due, innermost block first and the course last, each only once per
 * registration (9.3.9 SHOULD NOT issue more than one). `sessionId` is the launch session's when a
 * session caused them, otherwise a new one.
 */
export function dueSatisfiedStatements(
  course: Cmi5Course,
  registration: Cmi5Registration,
  frame: { sessionId: string; now: number; newId: () => string },
): Cmi5LmsResult {
  const known = new Set(registration.satisfied);
  const fresh = satisfiedObjects(course, registration).filter((item) => !known.has(item.objectId));
  const statements = fresh.map((item) =>
    satisfiedStatement(item.objectId, item.kind, {
      id: frame.newId(),
      actor: registration.actor,
      registration: registration.registration,
      sessionId: frame.sessionId,
      publisherId: item.publisherId,
      now: frame.now,
    }),
  );
  return {
    registration: {
      ...registration,
      satisfied: [...registration.satisfied, ...fresh.map((item) => item.objectId)],
    },
    statements,
  };
}
