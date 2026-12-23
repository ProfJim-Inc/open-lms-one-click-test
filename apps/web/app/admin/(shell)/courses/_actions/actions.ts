'use server';

import {
  assignCourse,
  countAssignment,
  findAudiences,
  unassignCourse,
  type AssignResult,
  type AudiencesFound,
  type CountResult,
  type UnassignResult,
} from './assign';
import {
  addCourse,
  addToolCourse,
  changeCourse,
  publishCourse,
  type PublishResult,
  type SaveResult,
} from './change';
import {
  enrolRound,
  removeLearner,
  searchPeople,
  type RemoveResult,
  type SearchResult,
} from './enrol';
import {
  findUnanswered,
  readCourseModules,
  saveCourseModules,
  type FoundResult,
  type ModulesAnswer,
} from './modules';
import type { Enrolled } from '../_enrol/rounds';

// Server actions, so Next.js checks that a call comes from this site before it runs. The
// arguments are typed for the screens only: each is read again as untrusted input.
export async function addCourseAction(values: unknown): Promise<SaveResult> {
  return addCourse(values);
}

export async function addToolCourseAction(values: unknown, toolId: unknown): Promise<SaveResult> {
  return addToolCourse(values, toolId);
}

export async function changeCourseAction(id: string, input: unknown): Promise<SaveResult> {
  return changeCourse(id, input);
}

export async function publishCourseAction(id: string, published: boolean): Promise<PublishResult> {
  return publishCourse(id, published);
}

export async function readModulesAction(id: string): Promise<ModulesAnswer> {
  return readCourseModules(id);
}

export async function saveModulesAction(id: string, body: unknown): Promise<ModulesAnswer> {
  return saveCourseModules(id, body);
}

export async function findUnansweredAction(title: string, age: number): Promise<FoundResult> {
  return findUnanswered(title, age);
}

export async function searchPeopleAction(input: {
  q?: string;
  after?: string;
}): Promise<SearchResult> {
  return searchPeople(input);
}

export async function enrolRoundAction(courseId: string, userIds: string[]): Promise<Enrolled[]> {
  return enrolRound(courseId, userIds);
}

export async function removeLearnerAction(courseId: string, userId: string): Promise<RemoveResult> {
  return removeLearner(courseId, userId);
}

export async function findAudiencesAction(text: unknown, from: unknown): Promise<AudiencesFound> {
  return findAudiences(text, from);
}

export async function countAssignmentAction(
  courseId: unknown,
  target: unknown,
): Promise<CountResult> {
  return countAssignment(courseId, target);
}

export async function assignCourseAction(
  courseId: unknown,
  target: unknown,
): Promise<AssignResult> {
  return assignCourse(courseId, target);
}

export async function unassignCourseAction(
  courseId: unknown,
  ruleId: unknown,
): Promise<UnassignResult> {
  return unassignCourse(courseId, ruleId);
}
