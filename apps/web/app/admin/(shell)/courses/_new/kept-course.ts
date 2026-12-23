import { LinkCompletionRule } from '@open-lms/contracts';
import { z } from 'zod';
import { FORM_KINDS, type FormValues } from '../_form/course-form';
import type { Edit } from '../_modules/edit';
import { forgetKept, keep, readKept } from '../_modules/kept';
import { KeptEdit } from '../_modules/kept-edit';
import { STEPS, type Step } from './steps';

/** Where this tab keeps a new course until it is saved. The number changes with the shape. */
export const KEPT_COURSE_KEY = 'open-lms.new-course.v3';

/** The name a course was first sent under, and when, by this computer's clock. */
export interface SentCourse {
  title: string;
  at: number;
}

/** A new course as far as it was typed, and the step it was left on. */
export interface KeptCourse {
  step: Step;
  values: FormValues;
  edit: Edit;
  /** Set when no answer came: a course of that name may be there. */
  sent?: SentCourse;
  /** Set once it is there. Saving again changes that course and makes no second one. */
  courseId?: string;
}

interface Person {
  id: string;
  organisationId: string;
}

/** Whose course it is: one person in one organisation. */
export const ownerOf = ({ id, organisationId }: Person): string => `${organisationId}:${id}`;

const Typed = z.string();

const Shape = z.object({
  owner: Typed,
  sent: z.object({ title: Typed, at: z.number() }).optional(),
  courseId: Typed.optional(),
  step: z.enum(STEPS),
  edit: KeptEdit,
  values: z.object({
    title: Typed,
    description: Typed,
    category: Typed,
    url: Typed,
    kind: z.enum(FORM_KINDS),
    completionRule: LinkCompletionRule,
    minutes: Typed,
    seconds: Typed,
    percent: Typed,
  }),
}) satisfies z.ZodType<KeptCourse>;

export const forgetKeptCourse = (): void => forgetKept(KEPT_COURSE_KEY);

export function keepCourse(owner: string, course: KeptCourse): void {
  const { step, values, edit, sent, courseId } = course;
  const kept: KeptCourse & { owner: string } = { owner, step, values, edit, sent, courseId };
  keep(KEPT_COURSE_KEY, kept);
}

/** What this person kept, or null. */
export function readKeptCourse(owner: string): KeptCourse | null {
  const kept = readKept(KEPT_COURSE_KEY, Shape, owner);
  if (!kept) {
    return null;
  }
  const { owner: _, ...course } = kept;
  return course;
}
