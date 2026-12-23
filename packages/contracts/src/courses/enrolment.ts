import { z } from 'zod';

const Timestamp = z.iso.datetime();

export const EnrolmentParams = z.object({ courseId: z.guid(), userId: z.guid() });
export type EnrolmentParams = z.infer<typeof EnrolmentParams>;

/**
 * `removedAt` is set once the enrolment is taken away; what the person did stays recorded.
 * `byHand` is false when only enrolment rules keep it.
 */
export const Enrolment = z.object({
  id: z.guid(),
  courseId: z.guid(),
  userId: z.guid(),
  enrolledAt: Timestamp,
  completedAt: Timestamp.nullable(),
  removedAt: Timestamp.nullable(),
  byHand: z.boolean(),
});
export type Enrolment = z.infer<typeof Enrolment>;
