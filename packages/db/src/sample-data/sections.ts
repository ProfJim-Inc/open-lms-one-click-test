import { type PgTable } from 'drizzle-orm/pg-core';
import * as schema from '../schema.js';
import { consentAnswers, currentConsents } from './consents.js';
import { daysBefore, ORGANISATION_MADE_DAYS_AGO, type SampleOptions } from './context.js';
import { courseItems, courseModules, modularCourse } from './course-modules.js';
import { courses, enrolments } from './courses.js';
import { groupMembers, groups } from './groups.js';
import { SAMPLE_ORGANISATION_ID } from './ids.js';
import { people } from './people.js';
import { roles } from './roles.js';
import { jobRoles, levels, profiles, skills, targets } from './skills.js';
import { members, units } from './units.js';

/** One table's worth of sample rows. Rows are made as they are read, so any number fits in memory. */
export interface Section {
  name: string;
  table: PgTable;
  rows: (options: SampleOptions) => Iterable<object>;
}

function section<T extends PgTable>(
  name: string,
  table: T,
  rows: (options: SampleOptions) => Iterable<T['$inferInsert']>,
): Section {
  return { name, table, rows };
}

/**
 * Written in this order, each after the tables it points at. A new table gets sample data by
 * adding one section here; removing needs nothing, as long as the table goes with its organisation.
 */
export const SECTIONS: readonly Section[] = [
  section('people', schema.users, people),
  section('units', schema.orgUnits, units),
  section('unit members', schema.orgUnitMembers, members),
  section('roles', schema.roleAssignments, roles),
  section('groups', schema.groups, groups),
  section('group members', schema.groupMembers, groupMembers),
  section('courses', schema.courses, courses),
  section('courses of modules', schema.courses, modularCourse),
  section('course modules', schema.courseModules, courseModules),
  section('course items', schema.courseItems, courseItems),
  section('enrolments', schema.enrolments, enrolments),
  section('skills', schema.skills, skills),
  section('job roles', schema.jobRoles, jobRoles),
  section('skill targets', schema.roleSkillTargets, targets),
  section('learner profiles', schema.learnerProfiles, profiles),
  section('skill levels', schema.learnerSkillLevels, levels),
  section('consent answers', schema.consentEvents, consentAnswers),
  section('consents', schema.consents, currentConsents),
  section('completed setup', schema.organisationSetups, ({ today }) => [
    {
      organisationId: SAMPLE_ORGANISATION_ID,
      completedAt: daysBefore(today, ORGANISATION_MADE_DAYS_AGO - 1),
    },
  ]),
];
