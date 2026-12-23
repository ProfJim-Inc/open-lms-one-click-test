import type { Theme } from '@mui/material/styles';

/** A computer, or a tablet on its side: room for two columns, and too low for a long page. */
export const desk = (theme: Theme): string =>
  `${theme.breakpoints.up('md')} and (min-height: 500px) and (orientation: landscape)`;

const STEPS = 44;
const BUTTONS = 74;
/** "Curriculum" with the gap under it, which the details card starts below. */
const CURRICULUM_HEAD = 62;
/** The card under its picture: a name, a line about it, a category, four facts and "Edit details". */
const UNDER_PICTURE = 372;
const LEAST_PICTURE = 120;

/**
 * How tall a course's picture is on a desk: what the rest of the last step leaves of the window, so
 * a short course is seen whole. On the course's own page the same brings "Assigned to" into view.
 */
export const pictureHeight = (theme: Theme): string => {
  const { sm, xl } = theme.maker.space;
  const { top } = theme.maker.additive.shell.page;
  const taken = top + STEPS + xl + CURRICULUM_HEAD + UNDER_PICTURE + xl + BUTTONS + sm;
  return `max(${LEAST_PICTURE}px, calc(100dvh - ${taken}px))`;
};
