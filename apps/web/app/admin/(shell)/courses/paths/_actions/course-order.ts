import { MAX_PATH_COURSES, SetPathCoursesBody } from '@open-lms/contracts';
import { z } from 'zod';

const Id = z.guid();

/** One change of a path's courses. It names courses, not places, so it still fits a newer list. */
export const OrderChange = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('add'), courseIds: SetPathCoursesBody.shape.courseIds }),
  z.strictObject({ kind: z.literal('remove'), courseId: Id }),
  /** To the place in front of another course; null for the last place. */
  z.strictObject({ kind: z.literal('move'), courseId: Id, before: Id.nullable() }),
]);
export type OrderChange = z.infer<typeof OrderChange>;

function moved(ids: readonly string[], courseId: string, before: string | null): string[] {
  if (!ids.includes(courseId) || courseId === before) {
    return [...ids];
  }
  const others = ids.filter((id) => id !== courseId);
  const at = before === null ? -1 : others.indexOf(before);
  return others.toSpliced(at === -1 ? others.length : at, 0, courseId);
}

/** The courses after a change, or null when they would be more than a path can hold. */
export function changedOrder(ids: readonly string[], change: OrderChange): string[] | null {
  switch (change.kind) {
    case 'add': {
      const next = [...new Set([...ids, ...change.courseIds])];
      return next.length > MAX_PATH_COURSES ? null : next;
    }
    case 'remove':
      return ids.filter((id) => id !== change.courseId);
    default:
      return moved(ids, change.courseId, change.before);
  }
}
