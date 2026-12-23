import laptopThinking from './photos/laptop-thinking.webp';
import laptopWindow from './photos/laptop-window.webp';
import phoneNotes from './photos/phone-notes.webp';
import teamTable from './photos/team-table.webp';
import twoPeopleNotes from './photos/two-people-notes.webp';

/** What a course with no picture of its own is given one of. Which five they are is free to change. */
export const DEFAULT_PICTURES: readonly string[] = [
  twoPeopleNotes,
  laptopThinking,
  teamTable,
  phoneNotes,
  laptopWindow,
].map((picture) => picture.src);
