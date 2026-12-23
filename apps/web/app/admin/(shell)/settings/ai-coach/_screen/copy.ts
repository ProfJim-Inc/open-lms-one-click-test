import type { ChangeFailure } from '../../../brand/_screen/change';

export const COPY = {
  save: 'Save',
  saving: 'Saving…',
  saved: 'Saved. Learners see it from the next page they open.',
  card: 'Your coach',
  show: 'Show the coach to learners',
  name: 'Name',
  link: 'Link',
  linkHint: 'Where your coach opens. It starts with https://',
  linkFromInstall: 'Empty uses the link this LMS was set up with.',
  badLink: 'Give a full address that starts with https://, with no name or password in it.',
  tryIt: 'Try it',
  picture: 'Picture',
  pictureHint: 'SVG, PNG, JPG or WebP. A portrait with a clear background looks best.',
  choosePicture: 'Choose a picture',
  removePicture: 'Remove',
  unreadable: 'This file could not be read as a picture. Choose an SVG, PNG, JPG or WebP file.',
} as const;

const FAILURES: Readonly<Record<ChangeFailure, string>> = {
  invalid: 'Something here could not be saved. Check the name, the link and the picture.',
  refused: 'Your account may not change this. Ask an administrator.',
  signed_out: 'You are signed out. Sign in again, then try once more.',
  failed: 'It could not be saved. Try again in a moment.',
  unreachable: 'No answer came back, so it may not be saved. Reload the page to check.',
};

export const failureOf = (kind: ChangeFailure): string => FAILURES[kind];
