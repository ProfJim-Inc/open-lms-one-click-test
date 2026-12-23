import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { rowsOf, timeText } from './raw.js';

const { courses, enrolments, users } = schema;

export type EnrolmentRow = typeof enrolments.$inferSelect;

export interface EnrolmentTarget {
  organisationId: string;
  courseId: string;
  userId: string;
}

/** `changed` is false when it already was as asked, so nothing happened that needs a record. */
export type EnrolResult =
  | { status: 'enrolled'; enrolment: EnrolmentRow; changed: boolean }
  | { status: 'course_not_found' | 'person_not_found' | 'person_deactivated' };

async function whyNotEnrolled(db: Database, target: EnrolmentTarget): Promise<EnrolResult> {
  const [course] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, target.courseId), eq(courses.organisationId, target.organisationId)));
  if (!course) {
    return { status: 'course_not_found' };
  }
  const [person] = await db
    .select({ status: users.status })
    .from(users)
    .where(and(eq(users.id, target.userId), eq(users.organisationId, target.organisationId)));
  return { status: person ? 'person_deactivated' : 'person_not_found' };
}

const isEnrolment = ({ organisationId, courseId, userId }: EnrolmentTarget) =>
  and(
    eq(enrolments.userId, userId),
    eq(enrolments.courseId, courseId),
    eq(enrolments.organisationId, organisationId),
  );

/** The enrolment nothing had to be written for: it stands already, and by hand. */
async function enrolledBefore(
  db: Database,
  target: EnrolmentTarget,
): Promise<EnrolmentRow | undefined> {
  const [row] = await db
    .select({ enrolment: enrolments })
    .from(enrolments)
    .innerJoin(users, eq(users.id, enrolments.userId))
    .where(
      and(
        isEnrolment(target),
        eq(enrolments.byHand, true),
        isNull(enrolments.removedAt),
        ne(users.status, 'deactivated'),
      ),
    );
  return row?.enrolment;
}

interface WrittenEnrolment {
  id: string;
  userId: string;
  courseId: string;
  organisationId: string;
  byHand: boolean;
  completedAt: string | null;
  removedAt: string | null;
  createdAt: string;
}

const at = (time: string | null): Date | null => (time === null ? null : new Date(time));

/** One person into one course, by hand. Again changes nothing; a removed row comes back. */
export async function enrol(db: Database, target: EnrolmentTarget): Promise<EnrolResult> {
  const written = await rowsOf<WrittenEnrolment>(
    db,
    sql`insert into enrolments (organisation_id, user_id, course_id)
        select u.organisation_id, u.id, c.id
        from users u, courses c
        where u.id = ${target.userId} and u.organisation_id = ${target.organisationId}
          and u.status <> 'deactivated'
          and c.id = ${target.courseId} and c.organisation_id = ${target.organisationId}
        for key share of u, c -- a delete of either waits, instead of failing this on the key
        on conflict (user_id, course_id) do update set removed_at = null, by_hand = true
          where enrolments.removed_at is not null or not enrolments.by_hand
        returning id::text as "id", user_id::text as "userId", course_id::text as "courseId",
          organisation_id::text as "organisationId", by_hand as "byHand",
          ${timeText(sql`enrolments.completed_at`)} as "completedAt",
          ${timeText(sql`enrolments.removed_at`)} as "removedAt",
          ${timeText(sql`enrolments.created_at`)} as "createdAt"`,
  );
  if (written.length === 0) {
    const enrolment = await enrolledBefore(db, target);
    return enrolment
      ? { status: 'enrolled', enrolment, changed: false }
      : whyNotEnrolled(db, target);
  }
  const [row] = written;
  const enrolment: EnrolmentRow = {
    ...row,
    completedAt: at(row.completedAt),
    removedAt: at(row.removedAt),
    createdAt: new Date(row.createdAt),
  };
  return { status: 'enrolled', enrolment, changed: true };
}

/** What still covers a person whose enrolment by hand is taken back. */
export type KeptBy = 'rule' | 'path';

/** `kept_by_rule`: the hand part is gone, a rule or a learning path still covers the person. */
export type RemovalResult =
  | { status: 'removed'; enrolment: EnrolmentRow; changed: boolean }
  | { status: 'kept_by_rule'; enrolment: EnrolmentRow; changed: true; keptBy: KeptBy }
  | { status: 'not_enrolled' | 'held_by_rule' | 'held_by_path' };

/** Takes away what was given by hand. The row, its attempts and its completion stay. */
export function removeEnrolment(db: Database, target: EnrolmentTarget): Promise<RemovalResult> {
  return db.transaction(async (tx) => {
    // Whether a rule covers the person must not change between the look and the write.
    await tx.execute(sql`select enrolment_rules_lock(${target.organisationId})`);
    const [current] = await tx.select().from(enrolments).where(isEnrolment(target)).for('update');
    if (!current) {
      return { status: 'not_enrolled' };
    }
    if (current.removedAt !== null) {
      return { status: 'removed', enrolment: current, changed: false };
    }
    const [{ byRule, byPath }] = await rowsOf<{ byRule: boolean; byPath: boolean }>(
      tx,
      sql`select coalesce(bool_or(m.source = 'rule'), false) as "byRule",
                 coalesce(bool_or(m.source = 'path'), false) as "byPath"
          from enrolment_rule_matches m
          where m.course_id = ${current.courseId} and m.user_id = ${current.userId}`,
    );
    const covered = byRule || byPath;
    if (covered && !current.byHand) {
      return { status: byRule ? 'held_by_rule' : 'held_by_path' };
    }
    const [enrolment] = await tx
      .update(enrolments)
      .set({ byHand: !covered, removedAt: covered ? null : sql`now()` })
      .where(eq(enrolments.id, current.id))
      .returning();
    return covered
      ? { status: 'kept_by_rule', enrolment, changed: true, keptBy: byRule ? 'rule' : 'path' }
      : { status: 'removed', enrolment, changed: true };
  });
}
