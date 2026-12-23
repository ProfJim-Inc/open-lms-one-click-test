'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  checkForm,
  EMPTY_FORM,
  type FieldErrors,
  type FormCheck,
  type FormValues,
} from '../_form/course-form';
import { focusFirst } from '../_form/useCourseForm';
import type { Change } from '../_modules/changes';
import { NEW_EDIT, withChange, type Edit } from '../_modules/edit';
import { stepOf, stepPath, type Step } from './steps';
import { stillWrong } from './still-wrong';
import { useKeptCourse, type KeptCourseState } from './useKeptCourse';

const checkDetails = (values: FormValues): FormCheck =>
  checkForm({ ...values, url: '' }, { contentOptional: true });

/** Asks before a reload or a closed tab loses what was typed. Nothing is saved before the end. */
function useLeaveWarning(active: boolean): void {
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [active]);
}

/** The step in the address. After a reload it may name a later one while nothing is typed any more. */
function useStep(isNamed: boolean): Step {
  const asked = stepOf(useSearchParams().get('step'));
  const step = isNamed ? asked : 'details';
  useEffect(() => {
    if (step !== asked) {
      window.history.replaceState(null, '', stepPath(step));
    }
  }, [step, asked]);
  return step;
}

export interface NewCourseState extends KeptCourseState {
  step: Step;
  values: FormValues;
  errors: FieldErrors;
  /** Its modules, as they are here and as they were last saved. */
  edit: Edit;
  /** How often something was typed or changed. */
  changes: number;
  /** Something was typed that leaving would lose. */
  touched: boolean;
  set: (change: Partial<FormValues>) => void;
  apply: (change: Change) => void;
  go: (step: Step) => void;
  /** The server refused the name or the description: back to where they are typed. */
  refuseDetails: (errors: FieldErrors) => void;
}

/** What is typed for a new course, and which of its three steps is shown. */
export function useNewCourse(owner: string): NewCourseState {
  const [values, setValues] = useState(EMPTY_FORM);
  const [edit, setEdit] = useState(NEW_EDIT);
  const [changes, setChanges] = useState(0);
  const [errors, setErrors] = useState<FieldErrors>({});
  const step = useStep(checkDetails(values).ok);
  const touched = values !== EMPTY_FORM || edit !== NEW_EDIT;
  useLeaveWarning(touched);
  const kept = useKeptCourse(
    { owner, step, values, edit, touched },
    { setValues, setEdit, setErrors },
  );

  const show = (next: Step) =>
    next === step ? undefined : window.history.pushState(null, '', stepPath(next));
  const refuseDetails = (refused: FieldErrors) => {
    setErrors(refused);
    show('details');
    focusFirst(refused);
  };
  const go = (next: Step) => {
    const checked = checkDetails(values);
    if (!checked.ok) {
      refuseDetails(checked.errors);
      return;
    }
    setErrors({});
    show(next);
  };
  const set = (change: Partial<FormValues>) => {
    setValues((now) => ({ ...now, ...change }));
    setErrors((shown) => stillWrong(shown, checkDetails({ ...values, ...change })));
    setChanges((count) => count + 1);
  };
  const apply = (change: Change) => {
    setEdit((now) => withChange(now, change));
    setChanges((count) => count + 1);
  };
  const typed = { step, values, errors, edit, changes, touched };
  return { ...typed, set, apply, go, refuseDetails, ...kept };
}
