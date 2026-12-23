import type { PackageProblem } from './look';

const AGAIN = 'Export it again from the tool that made it.';
const NO_MANIFEST =
  'It has no imsmanifest.xml or cmi5.xml at its top level, so it is not a package this LMS can play. Export the course for SCORM 1.2, SCORM 2004 or cmi5.';
const TOO_BIG = 'It is over 512 MB. Make its videos and images smaller, then export it again.';
const NOT_ZIP = 'It is not a zip, or it is damaged. Export the package again, then choose that.';
const ONE_LESSON =
  'It holds more than one lesson, and this LMS plays packages with one. Export each lesson on its own, and add them one by one.';
const UNREADABLE =
  'It cannot be read. It may have been moved or changed, or its drive was removed.';

const LOOK: Readonly<Record<PackageProblem, string>> = {
  empty: 'It is empty. Choose another file.',
  too_big: TOO_BIG,
  unreadable: UNREADABLE,
  not_zip: NOT_ZIP,
  folder:
    'The package is inside a folder in this zip. Open that folder, select everything in it, and zip that instead.',
  not_package: NO_MANIFEST,
};
export const lookText = (problem: PackageProblem): string => LOOK[problem];

/** The API's codes for what is wrong with a package. */
const PROBLEMS: Readonly<Record<string, string>> = {
  not_a_zip: NOT_ZIP,
  too_large: TOO_BIG,
  too_many_files: 'It holds more than 10,000 files. Export it with fewer.',
  too_large_unpacked:
    'It is over 2 GB once unpacked. Make its videos and images smaller, then export it again.',
  file_too_large: 'One of its files is over 512 MB. Make that file smaller, then export it again.',
  zip_bomb: `It unpacks to far more than its size. ${AGAIN}`,
  unsafe_path:
    'One of its files has a name this LMS cannot store. A name cannot hold signs such as : * ? or be very long. Rename the file, then export it again.',
  duplicate_path:
    'Two of its files have the same name, or one that differs only in capitals. Rename one, then export it again.',
  unsafe_file_type:
    'It holds a shortcut or a special file. A package can only hold ordinary files.',
  unsupported_entry:
    'It has a password, or was zipped in a way this LMS cannot open. Make an ordinary zip without a password.',
  no_manifest: NO_MANIFEST,
  manifest_too_large: `The file that describes the course is too large. ${AGAIN}`,
  manifest_invalid: `The file that describes the course has mistakes in it. ${AGAIN}`,
  launch_file_missing: `The page the course starts from is not in it. ${AGAIN}`,
  scorm_version_unsupported:
    'It is for a version of SCORM this LMS does not play. Export it for SCORM 1.2 or SCORM 2004.',
  multi_sco_unsupported: ONE_LESSON,
  multi_au_unsupported: ONE_LESSON,
  no_sco:
    'Nothing in it reports progress, so the LMS could not tell when someone has finished. Turn on tracking in the tool that made it, then export it again.',
};

const LOST_AFTER =
  'No clear answer came back, so the package may be in the course already. Look at the course before you try again.';

const ANSWERS: Readonly<Record<string, string>> = {
  payload_too_large: TOO_BIG,
  over_limit:
    'It is over the size this LMS lets through. Ask the person who runs it to raise the limit for uploads to 512 MB.',
  package_refused: `This LMS cannot play it. ${AGAIN}`,
  not_found: 'This course is no longer there. Someone may have deleted it.',
  unauthenticated:
    'Your session has ended. Sign in again in another tab, then choose the file again here.',
  auth_unavailable:
    'Your sign-in could not be checked just now, so nothing was added. Try again in a minute.',
  forbidden: 'You can no longer change this course. Your roles may have changed.',
  content_unavailable:
    'Packages are not set up on this LMS. Ask the person who runs it to set them up.',
  storage_unavailable:
    'The LMS could not store the file, so nothing was added. Its storage may be full: ask an admin to make room, then try again.',
  unreachable: 'The LMS could not be reached. Check your connection, then try again.',
  file_unreadable: UNREADABLE,
};
const UNKNOWN = 'Something went wrong on our side. Try again in a moment.';

const KIND_FIXED =
  'A course keeps its type once people have started it, and people may have started this one. Make a new course for the package. If nobody has started it, try again in a moment.';
const ITEM_KIND_FIXED =
  'An item keeps its type once people have opened it, and people may have opened this one. Add the package to the module as a new item. If nobody has opened it, try again in a moment.';
const BUSY = 'Someone else is changing this course right now. Try again in a moment.';

export interface Refusal {
  code: string;
  problems: readonly string[];
  /** The course opens something of another type now. */
  changesType: boolean;
  /** Every byte had gone, so the LMS may have done the work without being heard. */
  allSent: boolean;
  /** What the package was sent to. */
  into: 'course' | 'module' | 'item';
}

type Into = Refusal['into'];

const CONFLICT: Readonly<Record<Into, string>> = {
  course: KIND_FIXED,
  module: BUSY,
  item: ITEM_KIND_FIXED,
};

/** The same codes, where they mean something else for a place in a course. */
const IN_PLACE: Readonly<Record<Into, Readonly<Record<string, string>>>> = {
  course: {},
  module: {
    not_found: 'This module is no longer there. Someone may have removed it, or the course.',
    module_full:
      'This module is full: it holds up to 100 items. Add the package to another module.',
    course_full: 'This course is full: it holds up to 200 items.',
  },
  item: {
    not_found: 'This item is no longer there. Someone may have removed it, or the course.',
  },
};

const known = (texts: Readonly<Record<string, string>>, code: string): string | undefined =>
  Object.hasOwn(texts, code) ? texts[code] : undefined;

function answerText({ code, changesType, allSent, into }: Refusal): string {
  if (code === 'conflict') {
    return changesType ? CONFLICT[into] : BUSY;
  }
  if (allSent && (code === 'unreachable' || code === 'unexpected')) {
    return LOST_AFTER;
  }
  return known(IN_PLACE[into], code) ?? known(ANSWERS, code) ?? UNKNOWN;
}

/** Why a package was not added, each reason once, in words of our own. */
export function refusalTexts(refusal: Refusal): string[] {
  const named = refusal.problems.flatMap((problem) => known(PROBLEMS, problem) ?? []);
  return named.length > 0 ? [...new Set(named)] : [answerText(refusal)];
}
