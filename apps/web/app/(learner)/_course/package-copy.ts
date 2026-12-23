import type { Playable } from './use-course';

/** Why the content went away and the page is back at its start button. */
export type CoverNote = 'closed' | 'taken_over' | 'elsewhere' | 'expired' | 'ended' | 'refused';

/** Why a launch did not work, when pressing again may help or somebody else has to. */
export type LaunchProblem = 'offline' | 'busy' | 'not_set_up';

export const START_LABEL: Readonly<Record<Playable['state'], string>> = {
  not_started: 'Start the course',
  in_progress: 'Continue the course',
  completed: 'Open the course again',
};

export const CONTINUE_HERE = 'Continue here';

export const HOW_IT_COUNTS =
  'The course keeps track of how far you are, and says when you have completed it.';

interface Note {
  tone: 'info' | 'warning';
  text: string;
}

export const COVER_NOTE: Readonly<Record<CoverNote, Note>> = {
  closed: {
    tone: 'info',
    text: 'The course is closed. The progress shown here is what has been saved.',
  },
  taken_over: { tone: 'info', text: 'This course carried on in another tab.' },
  elsewhere: {
    tone: 'info',
    text: 'This course was opened again somewhere else, so it stopped here.',
  },
  expired: {
    tone: 'info',
    text: 'The course was open for too long, so it was closed. What was saved is kept. Open it again to carry on.',
  },
  ended: {
    tone: 'info',
    text: 'That session of the course had already finished. Open the course again to carry on.',
  },
  refused: {
    tone: 'warning',
    text: 'The course was closed because its latest work could not be saved. What was saved before is kept. Open it again to carry on.',
  },
};

export const LAUNCH_PROBLEM: Readonly<Record<LaunchProblem, string>> = {
  offline:
    'The course could not start, because the server did not answer. Check your connection, then try again.',
  busy: 'The course could not start. Try again.',
  not_set_up:
    'This server cannot play this kind of course yet. Tell the person who runs your courses.',
};

export const LOADING = 'The course is loading.';

export const STAGE_NOTE = {
  offline:
    'The connection is not working, so nothing is being saved right now. Keep this page open: saving carries on by itself once it works again.',
  too_large:
    'The course holds more than can be saved, so your latest work in it is not saved. Tell the person who runs your courses.',
  slow: 'The course is taking longer than usual to load. If nothing appears, close the course and open it again.',
  finished: 'You have finished in the course, and your work is saved. You can close it now.',
} as const;
