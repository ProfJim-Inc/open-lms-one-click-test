import { type Context, type Indexes } from './element.js';
import { ERROR, type Outcome, done, refused } from './errors.js';

const CHILDREN_KEYWORD = '_children';
const COUNT_KEYWORD = '_count';
const VERSION_KEYWORD = '_version';
const KEYWORDS: readonly string[] = [CHILDREN_KEYWORD, COUNT_KEYWORD, VERSION_KEYWORD];
const ROOT = 'cmi';

/** RTE 4.2.1 gives "1.0" as the value of `cmi._version`. */
const VERSION = '1.0';
const SCORE_CHILDREN = 'scaled,raw,min,max';
const COMMENT_CHILDREN = 'comment,location,timestamp';

const CHILDREN: ReadonlyMap<string, string> = new Map([
  ['cmi.comments_from_learner', COMMENT_CHILDREN],
  ['cmi.comments_from_lms', COMMENT_CHILDREN],
  [
    'cmi.interactions',
    'id,type,objectives,timestamp,correct_responses,weighting,learner_response,result,latency,description',
  ],
  ['cmi.learner_preference', 'audio_level,language,delivery_speed,audio_captioning'],
  ['cmi.objectives', 'id,score,success_status,completion_status,progress_measure,description'],
  ['cmi.objectives.0.score', SCORE_CHILDREN],
  ['cmi.score', SCORE_CHILDREN],
  ['adl.data', 'id,store'],
]);

type Counter = (context: Context, indexes: Indexes) => number | undefined;

/** The next free interaction has empty lists, so content can ask for their count before writing. */
function nested(key: 'objectives' | 'correctResponses'): Counter {
  return ({ state }, [index]) =>
    index !== undefined && index <= state.interactions.length
      ? (state.interactions[index]?.[key].length ?? 0)
      : undefined;
}

const COUNTS: ReadonlyMap<string, Counter> = new Map<string, Counter>([
  ['cmi.comments_from_learner', ({ state }) => state.commentsFromLearner.length],
  ['cmi.comments_from_lms', ({ settings }) => settings.commentsFromLms.length],
  ['cmi.objectives', ({ state }) => state.objectives.length],
  ['cmi.interactions', ({ state }) => state.interactions.length],
  ['cmi.interactions.0.objectives', nested('objectives')],
  ['cmi.interactions.0.correct_responses', nested('correctResponses')],
  // This LMS provides no shared data stores, and says so by counting none.
  ['adl.data', () => 0],
]);

/** Names that exist in the data model but hold no value of their own. */
const CONTAINERS: ReadonlySet<string> = new Set([
  ...CHILDREN.keys(),
  ...COUNTS.keys(),
  'cmi.comments_from_learner.0',
  'cmi.comments_from_lms.0',
  'cmi.objectives.0',
  'cmi.interactions.0',
  'cmi.interactions.0.objectives.0',
  'cmi.interactions.0.correct_responses.0',
  'adl.data.0',
]);

export interface Keyword {
  /** The element the keyword was asked of, with indexes written as 0. */
  base: string;
  keyword: string;
}

export function keywordOf(pattern: string): Keyword | undefined {
  const dot = pattern.lastIndexOf('.');
  const keyword = pattern.slice(dot + 1);
  return dot > 0 && KEYWORDS.includes(keyword)
    ? { base: pattern.slice(0, dot), keyword }
    : undefined;
}

export function isContainer(pattern: string): boolean {
  return CONTAINERS.has(pattern);
}

/** `cmi._version` is the only keyword the root has (RTE 4.2.1). */
export function isRootKeyword({ base, keyword }: Keyword): boolean | undefined {
  return base === ROOT ? keyword === VERSION_KEYWORD : undefined;
}

function countOf(base: string, context: Context, indexes: Indexes): Outcome<string> {
  const count = COUNTS.get(base)?.(context, indexes);
  return count === undefined
    ? refused(ERROR.getFailure, 'is not a collection that can be counted here')
    : done(String(count));
}

/**
 * The caller has already checked that `base` names something in the data model. A keyword an
 * element does not have is error 301 (RTE 3.1.7.6.1, 3.1.7.6.2 and 3.1.7.6.8).
 */
export function readKeyword(
  { base, keyword }: Keyword,
  context: Context,
  indexes: Indexes,
): Outcome<string> {
  if (base === ROOT) {
    return done(VERSION);
  }
  if (keyword === VERSION_KEYWORD) {
    return refused(ERROR.getFailure, `is not there: only ${ROOT} has a version`);
  }
  if (keyword === COUNT_KEYWORD) {
    return countOf(base, context, indexes);
  }
  const children = CHILDREN.get(base);
  return children === undefined
    ? refused(ERROR.getFailure, 'is not there: the element has no children')
    : done(children);
}
