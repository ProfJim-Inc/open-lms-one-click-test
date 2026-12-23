import type { FieldErrors, FormCheck } from '../_form/course-form';

/** The errors on screen that the same check still finds in what is typed now. */
export function stillWrong(shown: FieldErrors, check: FormCheck): FieldErrors {
  if (check.ok) {
    return {};
  }
  const wrong = check.errors;
  return Object.fromEntries(Object.entries(shown).filter(([field]) => field in wrong));
}
