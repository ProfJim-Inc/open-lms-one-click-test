import { describe, expect, it } from 'vitest';
import { createScorm2004Api } from '../api.js';
import { isScorm2004AttemptState } from '../restore.js';
import {
  type Scorm2004Api,
  type Scorm2004AttemptState,
  type Scorm2004InteractionType,
} from '../types.js';

const SETTINGS = { learnerId: 'learner-1', learnerName: 'Sam Sample' };
const SMILE = '\u{1F600}';

/** An id one character over the limit whose cut falls inside a %XX escape. */
const escapedAt = (limit: number, offset: number): string =>
  `${'a'.repeat(limit - offset)}%20${'b'.repeat(offset)}`;

/** Text over the limit whose cut falls inside a character that takes two places. */
const pairAt = (limit: number): string => `${'x'.repeat(limit - 1)}${SMILE}${'x'.repeat(10)}`;

function withInteraction(lms: Scorm2004Api, type: Scorm2004InteractionType): void {
  lms.SetValue('cmi.interactions.0.id', 'question-1');
  lms.SetValue('cmi.interactions.0.type', type);
}

interface Case {
  element: string;
  value: string;
  before?: (lms: Scorm2004Api) => void;
}

const I = 'cmi.interactions.0';
const ids = (element: string, limit: number, before?: Case['before']): Case[] =>
  [1, 2, 3].map((offset) => ({ element, value: escapedAt(limit, offset), before }));
const objective = (lms: Scorm2004Api): void => {
  lms.SetValue('cmi.objectives.0.id', 'objective-1');
};
const typed =
  (type: Scorm2004InteractionType) =>
  (lms: Scorm2004Api): void => {
    withInteraction(lms, type);
  };

// Every value the library cuts to a length (RTE 3.1.7.6.7, REQ_7.15). Whatever it keeps, the
// next launch must accept as stored state.
const CASES: Case[] = [
  { element: 'cmi.location', value: pairAt(1000) },
  { element: 'cmi.suspend_data', value: pairAt(64_000) },
  { element: 'cmi.comments_from_learner.0.comment', value: `{lang=en}${pairAt(4000)}` },
  { element: 'cmi.comments_from_learner.0.location', value: pairAt(250) },
  ...ids('cmi.objectives.0.id', 4000),
  { element: 'cmi.objectives.0.description', value: pairAt(250), before: objective },
  ...ids(`${I}.id`, 4000),
  // A cut that falls inside the brackets of an IPv6 host (RFC 3986 section 3.2.2).
  { element: `${I}.id`, value: `http://${'u'.repeat(3990)}@[2001:db8::7]/q` },
  ...ids(`${I}.objectives.0.id`, 4000, typed('choice')),
  { element: `${I}.description`, value: pairAt(250), before: typed('choice') },
  ...ids(`${I}.learner_response`, 250, typed('choice')),
  ...ids(`${I}.learner_response`, 250, typed('likert')),
  ...ids(`${I}.learner_response`, 250, typed('sequencing')),
  { element: `${I}.learner_response`, value: pairAt(250), before: typed('fill-in') },
  { element: `${I}.learner_response`, value: pairAt(4000), before: typed('long-fill-in') },
  { element: `${I}.learner_response`, value: pairAt(4000), before: typed('other') },
  {
    element: `${I}.learner_response`,
    value: `${escapedAt(250, 2)}[.]${escapedAt(250, 1)}`,
    before: typed('matching'),
  },
  {
    element: `${I}.learner_response`,
    value: `step-1[.]${pairAt(250)}`,
    before: typed('performance'),
  },
  ...ids(`${I}.correct_responses.0.pattern`, 250, typed('choice')),
  ...ids(`${I}.correct_responses.0.pattern`, 250, typed('likert')),
  {
    element: `${I}.correct_responses.0.pattern`,
    value: `{case_matters=true}${pairAt(250)}`,
    before: typed('fill-in'),
  },
  {
    element: `${I}.correct_responses.0.pattern`,
    value: `{case_matters=true}${pairAt(4000)}`,
    before: typed('long-fill-in'),
  },
];

function stored(test: Case): { state: Scorm2004AttemptState; kept: string } {
  const lms = createScorm2004Api({ settings: SETTINGS });
  lms.Initialize('');
  test.before?.(lms);
  expect([lms.SetValue(test.element, test.value), lms.GetLastError()]).toEqual(['true', '0']);
  const kept = lms.GetValue(test.element);
  lms.SetValue('cmi.exit', 'suspend');
  lms.Terminate('');
  return { state: JSON.parse(JSON.stringify(lms.snapshot())) as Scorm2004AttemptState, kept };
}

describe('every value the library cuts reads back at the next launch', () => {
  it.each(CASES.map((test) => [test.element, test.value.length, test] as const))(
    '%s cut from %s characters',
    (element, _length, test) => {
      const { state, kept } = stored(test);
      expect(isScorm2004AttemptState(state)).toBe(true);
      const lms = createScorm2004Api({ settings: SETTINGS, stored: state });
      lms.Initialize('');
      expect(lms.GetValue(element)).toBe(kept);
      expect(kept).not.toMatch(/%[0-9A-Fa-f]?$/);
      expect(kept).not.toMatch(/[\uD800-\uDBFF]$/);
    },
  );
});
