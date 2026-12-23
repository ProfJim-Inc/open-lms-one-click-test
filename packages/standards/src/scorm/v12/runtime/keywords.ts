import { COUNTS } from './collections.js';
import { type Indexes } from './element.js';
import { ERROR, type Outcome, done, refused } from './errors.js';
import { type Scorm12AttemptState } from './types.js';

const CHILDREN_KEYWORD = '_children';
const COUNT_KEYWORD = '_count';
const VERSION_KEYWORD = '_version';
const ROOT = 'cmi';

/** RTE 3.3.2.1 gives "3.4" as the value of `cmi._version`. */
const VERSION = '3.4';
const SCORE_CHILDREN = 'raw,min,max';

const CHILDREN: ReadonlyMap<string, string> = new Map([
  [
    ROOT,
    'core,suspend_data,launch_data,comments,comments_from_lms,objectives,student_data,student_preference,interactions',
  ],
  [
    'cmi.core',
    'student_id,student_name,lesson_location,credit,lesson_status,entry,score,total_time,lesson_mode,exit,session_time',
  ],
  ['cmi.core.score', SCORE_CHILDREN],
  ['cmi.objectives', 'id,score,status'],
  ['cmi.objectives.0.score', SCORE_CHILDREN],
  ['cmi.student_data', 'mastery_score,max_time_allowed,time_limit_action'],
  ['cmi.student_preference', 'audio,language,speed,text'],
  [
    'cmi.interactions',
    'id,objectives,time,type,correct_responses,weighting,student_response,result,latency',
  ],
]);

/** Names that exist in the data model but hold no value of their own. */
const CONTAINERS: ReadonlySet<string> = new Set([
  ...CHILDREN.keys(),
  ...COUNTS.keys(),
  'cmi.objectives.0',
  'cmi.interactions.0',
  'cmi.interactions.0.objectives.0',
  'cmi.interactions.0.correct_responses.0',
]);

export interface Keyword {
  /** The element the keyword was asked of, with indexes written as 0. */
  base: string;
  keyword: string;
}

export function keywordOf(pattern: string): Keyword | undefined {
  const cut = pattern.lastIndexOf('.');
  const keyword = pattern.slice(cut + 1);
  const isKeyword = [CHILDREN_KEYWORD, COUNT_KEYWORD, VERSION_KEYWORD].includes(keyword);
  return cut > 0 && isKeyword ? { base: pattern.slice(0, cut), keyword } : undefined;
}

export function isContainer(pattern: string): boolean {
  return CONTAINERS.has(pattern);
}

function countOf(base: string, state: Scorm12AttemptState, indexes: Indexes): Outcome<string> {
  const counter = COUNTS.get(base);
  if (counter === undefined) {
    return refused(ERROR.notAnArray, `${base} is not an array`);
  }
  const count = counter(state, indexes);
  return count === undefined
    ? refused(ERROR.invalidArgument, `${base} has no record at that index`)
    : done(String(count));
}

/** The caller has already checked that `base` names something in the data model. */
export function readKeyword(
  { base, keyword }: Keyword,
  state: Scorm12AttemptState,
  indexes: Indexes,
): Outcome<string> {
  if (keyword === VERSION_KEYWORD) {
    return base === ROOT
      ? done(VERSION)
      : refused(ERROR.invalidArgument, `Only ${ROOT} has a version`);
  }
  if (keyword === COUNT_KEYWORD) {
    return countOf(base, state, indexes);
  }
  const children = CHILDREN.get(base);
  return children === undefined
    ? refused(ERROR.noChildren, `${base} has no children`)
    : done(children);
}
