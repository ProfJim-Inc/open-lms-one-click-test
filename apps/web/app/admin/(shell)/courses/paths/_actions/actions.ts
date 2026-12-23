'use server';

import {
  assignPath,
  changeDueDate,
  changeOrder,
  findCourses,
  removePath,
  savePath,
  unassignPath,
  type AssignPathResult,
  type ChangeDueResult,
  type DeletePathResult,
  type FindCoursesResult,
  type OrderResult,
  type SavePathResult,
} from './paths';

// Server actions, so Next.js checks that a call comes from this site before it runs. Every
// argument is read again as untrusted input by the function it is handed to.
export async function savePathAction(id: string | null, values: unknown): Promise<SavePathResult> {
  return savePath(id, values);
}

export async function deletePathAction(id: string): Promise<DeletePathResult> {
  return removePath(id);
}

export async function changeOrderAction(id: string, change: unknown): Promise<OrderResult> {
  return changeOrder(id, change);
}

export async function findCoursesAction(
  q: string,
  after: string | null,
): Promise<FindCoursesResult> {
  return findCourses(q, after);
}

export async function assignPathAction(id: string, body: unknown): Promise<AssignPathResult> {
  return assignPath(id, body);
}

export async function changeDueAction(
  pathId: string,
  assignmentId: string,
  due: unknown,
): Promise<ChangeDueResult> {
  return changeDueDate(pathId, assignmentId, due);
}

export async function unassignPathAction(
  pathId: string,
  assignmentId: string,
): Promise<DeletePathResult> {
  return unassignPath(pathId, assignmentId);
}
