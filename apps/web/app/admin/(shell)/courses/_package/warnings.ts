const ON_THE_WEB = 'Part of it is on the web and not in the package. That part is not used.';
const FILE_NAMED = 'It names a file that cannot be used, so something in it may be missing.';
const MARKS = 'Its pass or completion mark is wrong or given twice, so it may not count.';
const STANDARD_MARK = 'Its pass mark is wrong, so the usual one is used.';
const TIME_LIMIT = 'Its time limit is wrong and is not used.';

const TOLD: Readonly<Record<string, string>> = {
  'external-url':
    'The lesson is on another web site, not in the package. It opens in a new tab, and that site must be able to reach this LMS to save progress.',
  'mastery-score-precision': 'Its pass mark has more than four decimals.',
  'launch-on-web': ON_THE_WEB,
  'href-on-web': ON_THE_WEB,
  'resource-without-href': 'Part of it has nothing to open.',
  'unsafe-file-href': FILE_NAMED,
  'missing-dependency': FILE_NAMED,
  'invalid-mastery-score': MARKS,
  'invalid-completion-threshold': MARKS,
  'completion-threshold-conflict': MARKS,
  'invalid-min-normalized-measure': STANDARD_MARK,
  'invalid-satisfied-by-measure': STANDARD_MARK,
  'invalid-max-time-allowed': TIME_LIMIT,
  'invalid-duration-limit': TIME_LIMIT,
  'invalid-time-limit-action': TIME_LIMIT,
  'data-from-lms-too-long': 'It asks to start with more data than the standard allows.',
  'too-many-problems': 'It has more notes than are listed here.',
};

const RULES = new Set([
  'control-mode-not-enforced',
  'sequencing-rules-not-enforced',
  'limit-conditions-not-enforced',
  'rollup-rules-not-enforced',
  'randomization-not-enforced',
  'delivery-controls-not-enforced',
  'constrained-choice-not-enforced',
  'rollup-considerations-not-enforced',
  'objective-maps-not-enforced',
]);

export interface Warnings {
  /** What an author can act on or should expect, in plain words. */
  told: string[];
  /** The package asks for SCORM 2004 rules this LMS does not follow. */
  rules: boolean;
  /** Codes that only mean something to whoever made the package. */
  technical: string[];
}

/** Sorts what the API noticed about a package by who it is for. */
export function sortWarnings(codes: readonly string[]): Warnings {
  const isTold = (code: string) => Object.hasOwn(TOLD, code);
  return {
    told: [...new Set(codes.flatMap((code) => (isTold(code) ? (TOLD[code] ?? []) : [])))],
    rules: codes.some((code) => RULES.has(code)),
    technical: [...new Set(codes.filter((code) => !isTold(code) && !RULES.has(code)))],
  };
}
