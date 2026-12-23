'use client';

import { useEffect, useRef, useState } from 'react';
import { EMPTY_FORM, type FieldErrors, type FormValues } from '../_form/course-form';
import { NEW_EDIT, type Edit } from '../_modules/edit';
import {
  forgetKeptCourse,
  keepCourse,
  readKeptCourse,
  type KeptCourse,
  type SentCourse,
} from './kept-course';
import { stepPath, type Step } from './steps';

interface Typed {
  /** Whose course it is. Nobody else is shown it in the same tab. */
  owner: string;
  step: Step;
  values: FormValues;
  edit: Edit;
  /** Something was typed: before that there is nothing to keep. */
  touched: boolean;
}

/** How the form is filled, and how the errors shown on it are set. */
interface Form {
  setValues: (values: FormValues) => void;
  setEdit: (edit: Edit) => void;
  setErrors: (errors: FieldErrors) => void;
}

/** What a save tells the tab, at once: a reload can come before React runs another effect. */
export interface SaveMarks {
  /** The course is being made under this name, and no answer may ever come. */
  markSent: (title: string) => void;
  markRefused: () => void;
  /** The course is there. Null: it was, and someone deleted it. */
  markMade: (courseId: string | null) => void;
  /** Its modules are as here: about to be sent, or what came of that. */
  markEdit: (edit: Edit) => void;
}

export interface KeptCourseState extends SaveMarks {
  /** What this tab kept was put back, and this is the step it was left on. */
  restored: boolean;
  /** What it was sent as, while it is not known whether it was saved. */
  sent: SentCourse | null;
  /** The course that saving goes on with, once there is one. */
  courseId: string | null;
  /** Empties the form and clears what was kept. */
  startAgain: () => void;
  /** The course was saved or given up: nothing of it is kept from here on. */
  forget: () => void;
}

type Sending = Pick<KeptCourseState, 'sent' | 'courseId'>;
const NOTHING: Sending = { sent: null, courseId: null };

/** Where the saving of the course stands. Kept with the rest of it, by hand while it is running. */
function useSending(typed: Typed, setEdit: Form['setEdit'], over: { current: boolean }) {
  const { owner, step, values, edit, touched } = typed;
  const [{ sent, courseId }, setSending] = useState(NOTHING);
  const latest = useRef<KeptCourse>({ step, values, edit });
  useEffect(() => {
    const sending = { sent: sent ?? undefined, courseId: courseId ?? undefined };
    latest.current = { step, values, edit, ...sending };
    if (touched && !over.current) {
      keepCourse(owner, latest.current);
    }
  }, [owner, step, values, edit, touched, sent, courseId, over]);

  const keepNow = (change: Partial<KeptCourse>) => {
    latest.current = { ...latest.current, ...change };
    keepCourse(owner, latest.current);
  };
  const marks: SaveMarks = {
    markSent: (title) => {
      // An earlier try of the same course may be the one that arrives.
      const at = sent?.title === title ? sent.at : Date.now();
      keepNow({ sent: { title, at } });
      setSending({ sent: { title, at }, courseId: null });
    },
    // A refusal on retry cannot rule out an earlier, unanswered save.
    markRefused: () => {
      keepNow({ sent: sent ?? undefined });
      setSending({ sent, courseId });
    },
    markMade: (id) => {
      keepNow({ sent: undefined, courseId: id ?? undefined });
      setSending({ sent: null, courseId: id });
    },
    markEdit: (next) => {
      keepNow({ edit: next });
      setEdit(next);
    },
  };
  return { sent, courseId, setSending, ...marks };
}

/**
 * Keeps a new course in this tab while it is typed, and puts it back after a menu link, the
 * browser's Back or a reload took the page away.
 */
export function useKeptCourse(typed: Typed, form: Form): KeptCourseState {
  const { owner, step, touched } = typed;
  const [restoredAt, setRestoredAt] = useState<Step | null>(null);
  const over = useRef(false);
  const { setSending, ...sending } = useSending(typed, form.setEdit, over);

  // After the first draw, as the server cannot know what the tab kept.
  useEffect(() => {
    const kept = readKeptCourse(owner);
    if (kept) {
      setSending({ sent: kept.sent ?? null, courseId: kept.courseId ?? null });
      form.setValues(kept.values);
      form.setEdit(kept.edit);
      window.history.replaceState(null, '', stepPath(kept.step));
      setRestoredAt(kept.step);
    }
  }, []);

  const startAgain = () => {
    forgetKeptCourse();
    setSending(NOTHING);
    setRestoredAt(null);
    form.setValues(EMPTY_FORM);
    form.setEdit(NEW_EDIT);
    form.setErrors({});
  };
  const forget = () => {
    over.current = true;
    forgetKeptCourse();
  };
  // Restored fields can render on Details before Next applies the saved step.
  const restored = restoredAt === step || (restoredAt !== null && touched && step === 'details');
  return { restored, ...sending, startAgain, forget };
}
