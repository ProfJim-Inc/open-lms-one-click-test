import { describe, expect, it, vi } from 'vitest';
import { createScorm12Api } from '../api.js';
import { newAttemptState, newInteraction, newObjective } from '../state.js';
import { type Scorm12Api, type Scorm12AttemptState } from '../types.js';

const SETTINGS = { learnerId: 'learner-1', learnerName: 'Sam Sample' };
const INTERACTION = 'cmi.interactions.0';

function launch(stored?: Scorm12AttemptState): Scorm12Api {
  const lms = createScorm12Api({ settings: SETTINGS, stored });
  lms.LMSInitialize('');
  return lms;
}

const set = (lms: Scorm12Api, element: string, value: string): string[] => [
  lms.LMSSetValue(element, value),
  lms.LMSGetLastError(),
];
const OK = ['true', '0'];
// RTE 3.3.3: a general exception, as no other code says that a list is full.
const FULL = ['false', '101'];

function withRecords(objectives: number, interactions: number): Scorm12AttemptState {
  return {
    ...newAttemptState(),
    objectives: Array.from({ length: objectives }, newObjective),
    interactions: Array.from({ length: interactions }, newInteraction),
  };
}

describe('how many records an attempt holds', () => {
  it.each([
    ['cmi.objectives', 400, 'id', 'goal-1'],
    ['cmi.objectives', 400, 'score.raw', '50'],
    ['cmi.interactions', 1000, 'id', 'question-1'],
    ['cmi.interactions', 1000, 'objectives.0.id', 'goal-1'],
    ['cmi.interactions', 1000, 'correct_responses.0.pattern', 'a'],
  ])('is limited for %s to %s (setting %s)', (collection, limit, field, value) => {
    const lms = launch(withRecords(399, 999));
    expect(set(lms, `${collection}.${limit - 1}.${field}`, value)).toEqual(OK);
    expect(set(lms, `${collection}.${limit}.${field}`, value)).toEqual(FULL);
    expect(lms.LMSGetDiagnostic('')).toContain(`at most ${limit}`);
    expect(lms.LMSGetValue(`${collection}._count`)).toBe(String(limit));
  });

  it.each([
    ['objectives', 'id'],
    ['correct_responses', 'pattern'],
  ])('is limited to 40 for the %s of one interaction', (list, field) => {
    const lms = launch();
    for (let n = 0; n < 40; n += 1) {
      expect(set(lms, `${INTERACTION}.${list}.${n}.${field}`, `a${n}`)).toEqual(OK);
    }
    expect(set(lms, `${INTERACTION}.${list}.40.${field}`, 'more')).toEqual(FULL);
    expect(lms.LMSGetValue(`${INTERACTION}.${list}._count`)).toBe('40');
    expect(set(lms, `cmi.interactions.1.${list}.0.${field}`, 'a')).toEqual(OK);
  });

  it('does not stop changes to the records of a full attempt', () => {
    const lms = launch(withRecords(400, 1000));
    expect(set(lms, 'cmi.objectives.399.status', 'passed')).toEqual(OK);
    expect(set(lms, 'cmi.interactions.0.result', 'correct')).toEqual(OK);
    expect(set(lms, 'cmi.core.lesson_location', 'page-4')).toEqual(OK);
    expect(lms.LMSFinish('')).toBe('true');
  });

  it('still says that an index would leave a gap, and that a value is wrong', () => {
    const lms = launch(withRecords(400, 1000));
    expect(set(lms, 'cmi.objectives.401.id', 'goal-1')).toEqual(['false', '201']);
    expect(set(lms, 'cmi.objectives.400.score.raw', 'ten')).toEqual(['false', '405']);
  });

  it('keeps the records of an attempt stored before there was a limit', () => {
    const lms = launch(withRecords(450, 1200));
    expect(lms.LMSGetValue('cmi.objectives._count')).toBe('450');
    expect(set(lms, 'cmi.interactions.1199.id', 'question-1')).toEqual(OK);
    expect(set(lms, 'cmi.interactions.1200.id', 'question-1')).toEqual(FULL);
  });
});

describe('a write to a long attempt', () => {
  /** How many list entries are gone through, and objects taken apart, while content writes. */
  function workOf(lms: Scorm12Api): number {
    const mapped = vi.spyOn(Array.prototype, 'map');
    const opened = (['keys', 'values', 'entries'] as const).map((name) => vi.spyOn(Object, name));
    const written = vi.spyOn(JSON, 'stringify');
    const answers = [
      set(lms, 'cmi.interactions.0.result', 'correct'),
      set(lms, 'cmi.objectives.0.score.raw', '50'),
      set(lms, 'cmi.core.lesson_location', 'page-4'),
    ];
    let work = written.mock.calls.length;
    for (const list of mapped.mock.contexts) {
      work += (list as unknown[]).length;
    }
    for (const spy of opened) {
      work += spy.mock.calls.length;
      spy.mockRestore();
    }
    mapped.mockRestore();
    written.mockRestore();
    expect(answers).toEqual([OK, OK, OK]);
    return work;
  }

  // The size limit of SCORM 2004 once copied and measured the whole attempt for every write.
  it('takes no more work than one to a short attempt', () => {
    const short = workOf(launch(withRecords(1, 1)));
    expect(short).toBeGreaterThan(0);
    expect(workOf(launch(withRecords(399, 999)))).toBe(short);
  });
});
