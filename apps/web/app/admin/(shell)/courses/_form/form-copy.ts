/** The fields of the course form, in the order they are shown. */
export const FIELDS = ['title', 'description', 'category', 'url', 'length', 'percent'] as const;
export type Field = (typeof FIELDS)[number];

export const FIELD_ERRORS = {
  title: 'Give the course a name of up to 200 characters, on one line.',
  titleNeeded: 'Give the course a name.',
  description: 'Keep the description to 5,000 characters or fewer.',
  category: 'Keep the category to 60 characters or fewer, on one line.',
  url: 'Give a full address that starts with https:// or http://, without a name or password.',
  length: 'Give the length in whole minutes and seconds, up to 24 hours.',
  lengthNeeded: 'A published video needs its length. Give it in minutes and seconds.',
  percent: 'Give a whole number from 1 to 100.',
} as const;

export const FORM_COPY = {
  title: 'Course name',
  description: 'Description',
  descriptionHint: 'Optional. Learners see it before they open the course.',
  category: 'Category',
  categoryHint: 'Optional. A subject or a department, such as Sales.',
  newCategory: '+ New category',
  newCategoryName: 'New category',
  addCategory: 'Add',
  url: 'Address',
  linkHint: 'The page or PDF people open. It opens in a new tab.',
  videoHint: 'The video file people watch in the LMS.',
  fileHint:
    'This course plays an uploaded file. Leave this empty to keep it. An address given here replaces the file.',
  kind: 'What is it?',
  link: 'A page or PDF',
  video: 'A video',
  rule: 'When is it done?',
  onConfirm: 'When the learner says they have finished',
  onOpen: 'As soon as the learner opens it',
  length: 'Length',
  lengthHint: 'Needed before you publish. Watch time is measured against it.',
  minutes: 'Minutes',
  seconds: 'Seconds',
  percent: 'Done when they have watched (%)',
  percentHint: 'Of the length. 90 leaves room for the closing credits.',
  mixed:
    'This address starts with http://, so a browser may refuse to play it here. Use https:// if you can.',
} as const;
