import { hiddenText, learnersText } from '../(shell)/courses/_copy/hidden';
import type { CourseLine } from '../(shell)/courses/_list/CourseGrid';
import type { HomeCourse } from '../(shell)/courses/_list/load';

/** Kept on one line, so a narrow card breaks between the two figures and not inside one. */
const together = (words: string): string => words.replaceAll(' ', '\u00a0');

/** Rounded down, so it says 100% only when everyone is done, and 0% only when nobody is. */
function percentDone(completed: number, learners: number): number {
  const percent = Math.floor((completed / learners) * 100);
  return completed > 0 ? Math.max(1, percent) : percent;
}

/**
 * What Home says under a course's type and state: how many learn it and how far they are, when
 * that is known. The bar shows once someone is done; until then its room stays empty.
 */
export function courseLine(course: HomeCourse): CourseLine {
  const { counts } = course;
  if (counts === null) {
    return {};
  }
  const hidden = hiddenText(course);
  if (hidden !== null) {
    // How far people are says nothing while they cannot see it.
    return { note: hidden, progress: null };
  }
  const { learners, completed } = counts;
  if (learners === 0) {
    return { note: together('No learners yet'), progress: null };
  }
  const share = `${percentDone(completed, learners)}% done`;
  return {
    note: `${learnersText(learners)} • ${together(share)}`,
    progress: completed > 0 ? completed / learners : null,
  };
}
