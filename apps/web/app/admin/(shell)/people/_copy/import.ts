import {
  IMPORT_LIMITS,
  type ImportCheckResponse,
  type ImportFileProblem,
  type ImportReason,
  type ImportResponse,
} from '@open-lms/contracts';

export const IMPORT_CSV = 'Import CSV';
export const IMPORT_TITLE = 'Import people';
export const IMPORT_LEAD =
  'Add many people at once from a spreadsheet. You see what will happen before anyone is added.';

const number = (value: number): string => value.toLocaleString('en-US');
const people = (count: number): string => (count === 1 ? '1 person' : `${number(count)} people`);
const lines = (count: number): string => (count === 1 ? '1 line' : `${number(count)} lines`);

export const FILE_LABEL = 'CSV file';
export const FILE_HINT = `CSV, up to 5 MB and ${number(IMPORT_LIMITS.lines)} people.`;
export const DROP_HERE = 'Drag your file here';
export const CHOOSE_FILE = 'Choose a file';
export const NOT_CSV =
  'This is not a CSV file. In Excel or Google Sheets, save or download it as CSV, then choose that.';
export const TOO_BIG = 'This file is over 5 MB. Split it into smaller files.';

export const COLUMNS_TITLE = 'What the file needs';
export const COLUMNS_ABOUT =
  'The first line names the columns, in any order. Only email has to be there.';
export const COLUMNS: readonly { name: string; about: string }[] = [
  { name: 'email', about: 'One person on each line.' },
  { name: 'name', about: 'As it should show in the LMS.' },
  { name: 'team', about: 'The name of a team you have. Leave it empty for no team.' },
  { name: 'role', about: 'Learner, Manager, Creator, Auditor or Admin. Empty means learner.' },
];
export const GET_EXAMPLE = 'Download an example file';

export const checkingFile = (file: string): string => `Checking ${file}`;
export const CHECKING_ABOUT = 'Nobody is added yet.';

/** What an import does not do for the people it adds. */
const NEED_ACCOUNT =
  "a sign-in account, unless your organization's own sign-in already knows them.";
export const NO_EMAILS_SENT = `No emails are sent. New people also need ${NEED_ACCOUNT}`;
export const INVITE_NEXT = `No emails were sent. Invite them from People. They also need ${NEED_ACCOUNT}`;
export const GUESSED_LETTERS =
  'This file is not saved as UTF-8, so check that names with accents look right. If not, save it as CSV UTF-8 and choose it again.';
export const ignoredCopy = (columns: readonly string[]): string =>
  columns.length === 1
    ? `This column is not used: ${columns[0]}.`
    : `These columns are not used: ${columns.join(', ')}.`;

export const COUNTS_LABEL = 'What is in the file';
export const COUNT_COPY = {
  new: 'new',
  existing: 'already here',
  refused: "can't be used",
} as const satisfies Record<keyof ImportCheckResponse['counts'], string>;

export const REFUSED_TITLE = "Lines that can't be used";
export const REFUSED_ABOUT = 'These are left out. Fix them in your file and import it again later.';
/** Only a file with such a cell needs this said. */
export const MARKED =
  "In the download, a cell that starts with =, +, - or @ has a ' before it, so that a spreadsheet does not run it as a formula. Take the ' out before you import that line again.";
export const NEW_TITLE = 'People to add';
export const EXISTING_TITLE = 'Already here';
export const EXISTING_ABOUT = 'Nothing about them is changed.';
export const GET_REFUSED = 'Download these lines';
export const getLeftOut = (count: number): string =>
  count === 1 ? 'Download the line left out' : `Download the ${number(count)} lines left out`;
export const lineLabel = (line: number): string => `Line ${number(line)}`;
export const showMore = (count: number): string => `Show ${number(count)} more`;
export const notShown = (count: number): string => `${number(count)} more in the file, not shown.`;
export const EMPTY_LINE = 'No email';

export const REASONS: Readonly<Record<ImportReason, string>> = {
  extra_cells: 'It has more cells than there are columns. Put quotes around a cell with a comma.',
  no_email: 'It has no email.',
  invalid_email: 'The email is not a valid address.',
  duplicate: 'The same email is on an earlier line.',
  invalid_name: 'The name is too long, or has signs that cannot be stored.',
  unknown_role: 'There is no role with this name.',
  role_not_allowed: 'You cannot give this role with a file.',
  unknown_team: 'You have no team with this name.',
  ambiguous_team:
    'Several teams have this name. Write the one above it too, as in "Sales > North".',
};

export const CHOOSE_ANOTHER = 'Choose another file';
export function importLabel({ new: added, refused }: ImportCheckResponse['counts']): string {
  const main = `Import ${people(added)}`;
  return refused > 0 ? `${main}, leave out ${lines(refused)}` : main;
}
export const NOBODY_NEW = 'Nobody in this file can be added.';

export const importingTitle = (count: number): string => `Importing ${people(count)}`;
const LONG = 2000;
export const importingAbout = (count: number): string =>
  `The LMS is adding them now, with their teams and roles. ${
    count < LONG ? 'This takes a few seconds.' : 'For a file this long it can take up to a minute.'
  } Keep this page open and do not start it again. The result shows here.`;

const lasted = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  const rest = `${seconds % 60} ${seconds % 60 === 1 ? 'second' : 'seconds'}`;
  if (minutes === 0) {
    return rest;
  }
  const whole = `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  return seconds % 60 === 0 ? whole : `${whole} ${rest}`;
};
export const elapsedCopy = (seconds: number): string => `Working for ${lasted(seconds)}.`;
export const stillWorking = (seconds: number): string => `Still working after ${lasted(seconds)}.`;

export const FINDING_TITLE = 'Finding out what was saved';
export const FINDING_ABOUT =
  'The connection was cut, but the import may still be running. This page looks again every few seconds, for up to 3 minutes. You do not have to do anything, and nobody is added twice.';
export const hereTitle = (count: number): string =>
  `${people(count)} ${count === 1 ? 'is' : 'are'} here now`;
export const HERE_ABOUT =
  'The connection was cut, so this page checked the file again. Everyone it could add is here.';
export const NOT_SAVED_TITLE = 'Nobody has been added so far';
export const NOT_SAVED =
  'The connection was cut, and 3 minutes later the people in this file were still not here. Check the file again, then import it. Nobody is added twice.';
export const UNSURE_TITLE = 'We cannot tell yet what was saved';
export const UNSURE =
  'The connection was cut, and the LMS has not answered since. Check the file again later. If nobody in it is new, everyone it could add is here. Nobody is added twice.';

export const LEAVING = {
  title: 'Leave while people are being imported?',
  message: 'The import goes on without this page, but you will not see its result here.',
  confirmLabel: 'Leave',
  cancelLabel: 'Stay here',
} as const;
export const LEAVING_UNSURE = {
  ...LEAVING,
  title: 'Leave before this page knows what was saved?',
  message:
    'Leaving stops nothing that is still running, but you will not see here who was added, or whether anyone has a step left.',
} as const;

export const addedTitle = (count: number): string =>
  count === 0 ? 'Nobody was added' : `${people(count)} added`;
export function restCopy({ existing, skipped }: ImportResponse): string | null {
  const parts = [
    existing > 0 ? `${people(existing)} ${existing === 1 ? 'was' : 'were'} already here.` : null,
    skipped > 0 ? `${lines(skipped)} ${skipped === 1 ? 'was' : 'were'} left out.` : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(' ') : null;
}
export const CHANGED_MEANWHILE =
  'These numbers differ from the check, because something changed in between. Choose the file again to see its lines as they are now.';
export const SEE_PEOPLE = 'See people';
export const IMPORT_ANOTHER = 'Import another file';

export const refusedFile = (file: string): string => `${file} was not imported`;
const UNREADABLE =
  'It cannot be read. It may have been moved or changed. Choose it again, or choose another.';
const FILE_PROBLEMS: Readonly<Record<ImportFileProblem, string>> = {
  'file.empty': 'It has no people in it. Add a line for each person under the first line.',
  'file.encoding':
    'It is not a text file. In Excel or Google Sheets, save or download it as CSV, then choose that.',
  'file.columns':
    'Its first line has to name the columns, each once, and one of them has to be email. Commas, semicolons and tabs between columns all work.',
  'file.quotes': 'A quote in it is opened and never closed. Fix that line, then choose it again.',
  'file.lines': `It has more than ${number(IMPORT_LIMITS.lines)} people. Split it into smaller files.`,
};
const ANSWERS: Readonly<Record<string, string>> = {
  payload_too_large: TOO_BIG,
  conflict:
    'Another change to people is still running, maybe an earlier import of this file. Nobody was added this time. Wait a minute, then check the file again.',
  forbidden:
    'You can no longer add people, or give a role this file names. Your roles may have changed.',
  unauthenticated: 'Your session has ended. Sign in again in another tab, then try again here.',
  auth_unavailable: 'Your sign-in could not be checked just now. Try again in a minute.',
  unreachable: 'The LMS could not be reached. Check your connection, then try again.',
  file_unreadable: UNREADABLE,
};
const UNKNOWN = 'Something went wrong on our side. Try again in a moment.';
const known = (texts: Readonly<Record<string, string>>, code: string): string | undefined =>
  Object.hasOwn(texts, code) ? texts[code] : undefined;

/** Why a file was not checked or imported, in words of our own. */
export function refusalText({
  code,
  problems,
}: {
  code: string;
  problems: readonly string[];
}): string {
  const named = problems.map((problem) => known(FILE_PROBLEMS, problem)).find(Boolean);
  return named ?? known(ANSWERS, code) ?? UNKNOWN;
}
export const CHECK_AGAIN = 'Check the file again';

export const LEFT_OUT_FILE = 'lines-left-out.csv';
export const EXAMPLE_FILE = 'people-example.csv';
export const EXAMPLE_ROWS: readonly (readonly string[])[] = [
  ['name', 'email', 'team', 'role'],
  ['Priya Raman', 'priya.raman@example.com', '', 'Learner'],
  ['Kowalski, Anna', 'anna.kowalski@example.com', '', 'Manager'],
  ['Sam Okafor', 'sam.okafor@example.com', '', ''],
];
