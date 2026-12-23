import { describe, expect, it } from 'vitest';
import { createScorm12Api } from '../api.js';
import { type Scorm12Api } from '../types.js';

function running(): Scorm12Api {
  const api = createScorm12Api({
    settings: { learnerId: 'learner-1', learnerName: 'Rivera, Sam' },
  });
  api.LMSInitialize('');
  return api;
}

function get(api: Scorm12Api, element: string): [string, string] {
  return [api.LMSGetValue(element), api.LMSGetLastError()];
}

function set(api: Scorm12Api, element: string, value: string): [string, string] {
  return [api.LMSSetValue(element, value), api.LMSGetLastError()];
}

const OK = '0';

describe('cmi.objectives', () => {
  it('appends at index _count and reads the values back', () => {
    const api = running();
    expect(set(api, 'cmi.objectives.0.id', 'obj-intro')).toEqual(['true', OK]);
    expect(get(api, 'cmi.objectives._count')).toEqual(['1', OK]);
    expect(set(api, 'cmi.objectives.0.status', 'passed')).toEqual(['true', OK]);
    expect(set(api, 'cmi.objectives.0.score.raw', '90')).toEqual(['true', OK]);
    expect(set(api, 'cmi.objectives.0.score.min', '0')).toEqual(['true', OK]);
    expect(set(api, 'cmi.objectives.0.score.max', '100')).toEqual(['true', OK]);
    expect(set(api, 'cmi.objectives.1.id', 'obj-quiz')).toEqual(['true', OK]);
    expect(get(api, 'cmi.objectives._count')).toEqual(['2', OK]);
    expect(get(api, 'cmi.objectives.0.id')).toEqual(['obj-intro', OK]);
    expect(get(api, 'cmi.objectives.0.status')).toEqual(['passed', OK]);
    expect(get(api, 'cmi.objectives.0.score.raw')).toEqual(['90', OK]);
    expect(get(api, 'cmi.objectives.0.score.min')).toEqual(['0', OK]);
    expect(get(api, 'cmi.objectives.0.score.max')).toEqual(['100', OK]);
    expect(get(api, 'cmi.objectives.1.id')).toEqual(['obj-quiz', OK]);
  });

  it('starts a new objective with empty fields, whichever field is set first', () => {
    const api = running();
    expect(set(api, 'cmi.objectives.0.status', 'incomplete')).toEqual(['true', OK]);
    expect(get(api, 'cmi.objectives.0.id')).toEqual(['', OK]);
    expect(get(api, 'cmi.objectives.0.score.raw')).toEqual(['', OK]);
    expect(get(api, 'cmi.objectives.0.score.min')).toEqual(['', OK]);
    expect(get(api, 'cmi.objectives.0.score.max')).toEqual(['', OK]);
  });

  it('overwrites an existing objective without changing the count', () => {
    const api = running();
    set(api, 'cmi.objectives.0.id', 'first');
    expect(set(api, 'cmi.objectives.0.id', 'renamed')).toEqual(['true', OK]);
    expect(get(api, 'cmi.objectives._count')).toEqual(['1', OK]);
    expect(api.LMSGetValue('cmi.objectives.0.id')).toBe('renamed');
  });

  it('refuses to skip an index: 201 and nothing is created (RTE 3.4.3)', () => {
    const api = running();
    expect(set(api, 'cmi.objectives.1.id', 'skipped')).toEqual(['false', '201']);
    expect(get(api, 'cmi.objectives._count')).toEqual(['0', OK]);
    set(api, 'cmi.objectives.0.id', 'first');
    expect(set(api, 'cmi.objectives.2.id', 'skipped')).toEqual(['false', '201']);
    expect(get(api, 'cmi.objectives._count')).toEqual(['1', OK]);
  });

  it('returns "" with 201 when reading an index that does not exist', () => {
    const api = running();
    expect(get(api, 'cmi.objectives.0.id')).toEqual(['', '201']);
    set(api, 'cmi.objectives.0.id', 'first');
    expect(get(api, 'cmi.objectives.1.status')).toEqual(['', '201']);
  });

  it('does not create an objective when the value is refused', () => {
    const api = running();
    expect(set(api, 'cmi.objectives.0.id', 'has space')).toEqual(['false', '405']);
    expect(set(api, 'cmi.objectives.0.score.raw', '101')).toEqual(['false', '405']);
    expect(set(api, 'cmi.objectives.0.status', 'done')).toEqual(['false', '405']);
    expect(get(api, 'cmi.objectives._count')).toEqual(['0', OK]);
  });

  it.each(['passed', 'completed', 'failed', 'incomplete', 'browsed', 'not attempted'])(
    'accepts the status %s',
    (status) => {
      const api = running();
      expect(set(api, 'cmi.objectives.0.status', status)).toEqual(['true', OK]);
      expect(api.LMSGetValue('cmi.objectives.0.status')).toBe(status);
    },
  );

  it('checks the identifier type: no white space, at most 255 characters', () => {
    const api = running();
    expect(set(api, 'cmi.objectives.0.id', 'a'.repeat(255))).toEqual(['true', OK]);
    expect(set(api, 'cmi.objectives.0.id', 'a'.repeat(256))).toEqual(['false', '405']);
    expect(set(api, 'cmi.objectives.0.id', '')).toEqual(['false', '405']);
    expect(set(api, 'cmi.objectives.0.id', 'a\tb')).toEqual(['false', '405']);
  });

  it('checks the score range and lets a score be blanked', () => {
    const api = running();
    expect(set(api, 'cmi.objectives.0.score.raw', '100')).toEqual(['true', OK]);
    expect(set(api, 'cmi.objectives.0.score.raw', '100.5')).toEqual(['false', '405']);
    expect(set(api, 'cmi.objectives.0.score.raw', '-1')).toEqual(['false', '405']);
    expect(set(api, 'cmi.objectives.0.score.raw', '')).toEqual(['true', OK]);
  });

  it.each([
    'cmi.objectives.00.id',
    'cmi.objectives.01.id',
    'cmi.objectives.-1.id',
    'cmi.objectives.1e0.id',
    'cmi.objectives.n.id',
    'cmi.objectives.0x0.id',
    'cmi.objectives. 0.id',
    'cmi.objectives.0.0.id',
  ])('treats %s as an unknown element: 201', (element) => {
    const api = running();
    set(api, 'cmi.objectives.0.id', 'first');
    expect(get(api, element)).toEqual(['', '201']);
    expect(set(api, element, 'x')).toEqual(['false', '201']);
  });

  it('refuses an absurdly large index without creating anything', () => {
    const api = running();
    expect(set(api, 'cmi.objectives.99999999999999999999.id', 'x')).toEqual(['false', '201']);
    expect(set(api, 'cmi.objectives.4294967296.id', 'x')).toEqual(['false', '201']);
    expect(get(api, 'cmi.objectives._count')).toEqual(['0', OK]);
  });

  it('rejects unknown fields of an objective', () => {
    const api = running();
    expect(set(api, 'cmi.objectives.0.mastery_time', '00:01:00')).toEqual(['false', '201']);
    expect(get(api, 'cmi.objectives.0.score')).toEqual(['', '201']);
    expect(get(api, 'cmi.objectives.0.score._count')).toEqual(['', '203']);
  });
});

describe('cmi.interactions', () => {
  it('records a full interaction and counts its lists', () => {
    const api = running();
    expect(set(api, 'cmi.interactions.0.id', 'q1')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.objectives.0.id', 'obj-quiz')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.objectives.1.id', 'obj-safety')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.time', '14:05:59')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.type', 'choice')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.correct_responses.0.pattern', 'a,c')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.weighting', '1.5')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.student_response', 'a,b')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.result', 'wrong')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.latency', '00:00:12.5')).toEqual(['true', OK]);
    expect(get(api, 'cmi.interactions._count')).toEqual(['1', OK]);
    expect(get(api, 'cmi.interactions.0.objectives._count')).toEqual(['2', OK]);
    expect(get(api, 'cmi.interactions.0.correct_responses._count')).toEqual(['1', OK]);
    expect(api.snapshot().interactions).toEqual([]);
    api.LMSCommit('');
    expect(api.snapshot().interactions).toEqual([
      {
        id: 'q1',
        objectives: ['obj-quiz', 'obj-safety'],
        time: '14:05:59',
        type: 'choice',
        correctResponses: ['a,c'],
        weighting: '1.5',
        studentResponse: 'a,b',
        result: 'wrong',
        latency: '00:00:12.5',
      },
    ]);
  });

  it.each([
    'cmi.interactions.0.id',
    'cmi.interactions.0.objectives.0.id',
    'cmi.interactions.0.time',
    'cmi.interactions.0.type',
    'cmi.interactions.0.correct_responses.0.pattern',
    'cmi.interactions.0.weighting',
    'cmi.interactions.0.student_response',
    'cmi.interactions.0.result',
    'cmi.interactions.0.latency',
  ])('%s is write only: reading it returns "" with 404', (element) => {
    const api = running();
    expect(get(api, element)).toEqual(['', '404']);
    api.LMSSetValue('cmi.interactions.0.id', 'q1');
    api.LMSSetValue('cmi.interactions.0.objectives.0.id', 'o1');
    api.LMSSetValue('cmi.interactions.0.correct_responses.0.pattern', 't');
    expect(get(api, element)).toEqual(['', '404']);
  });

  it('refuses to skip an interaction index: 201', () => {
    const api = running();
    expect(set(api, 'cmi.interactions.1.id', 'q2')).toEqual(['false', '201']);
    expect(get(api, 'cmi.interactions._count')).toEqual(['0', OK]);
  });

  it('refuses to skip an index in a nested list: 201 and nothing is created', () => {
    const api = running();
    expect(set(api, 'cmi.interactions.0.objectives.1.id', 'o')).toEqual(['false', '201']);
    expect(set(api, 'cmi.interactions.0.correct_responses.1.pattern', 't')).toEqual([
      'false',
      '201',
    ]);
    expect(get(api, 'cmi.interactions._count')).toEqual(['0', OK]);
    set(api, 'cmi.interactions.0.id', 'q1');
    set(api, 'cmi.interactions.0.objectives.0.id', 'o1');
    expect(set(api, 'cmi.interactions.0.objectives.2.id', 'o3')).toEqual(['false', '201']);
    expect(get(api, 'cmi.interactions.0.objectives._count')).toEqual(['1', OK]);
  });

  it('lets a nested list entry start a new interaction', () => {
    const api = running();
    expect(set(api, 'cmi.interactions.0.correct_responses.0.pattern', 'true')).toEqual([
      'true',
      OK,
    ]);
    expect(get(api, 'cmi.interactions._count')).toEqual(['1', OK]);
    expect(get(api, 'cmi.interactions.0.correct_responses._count')).toEqual(['1', OK]);
    expect(get(api, 'cmi.interactions.0.objectives._count')).toEqual(['0', OK]);
  });

  it('overwrites a nested list entry without changing its count', () => {
    const api = running();
    set(api, 'cmi.interactions.0.objectives.0.id', 'first');
    expect(set(api, 'cmi.interactions.0.objectives.0.id', 'second')).toEqual(['true', OK]);
    expect(get(api, 'cmi.interactions.0.objectives._count')).toEqual(['1', OK]);
    api.LMSCommit('');
    expect(api.snapshot().interactions[0]?.objectives).toEqual(['second']);
  });

  it('reports 0 for the nested count of the next free interaction and 201 beyond it', () => {
    const api = running();
    expect(get(api, 'cmi.interactions.0.objectives._count')).toEqual(['0', OK]);
    expect(get(api, 'cmi.interactions.0.correct_responses._count')).toEqual(['0', OK]);
    expect(get(api, 'cmi.interactions.1.objectives._count')).toEqual(['', '201']);
    expect(get(api, 'cmi.interactions._count')).toEqual(['0', OK]);
  });

  it.each([
    'true-false',
    'choice',
    'fill-in',
    'matching',
    'performance',
    'likert',
    'sequencing',
    'numeric',
  ])('accepts the type %s', (type) => {
    expect(set(running(), 'cmi.interactions.0.type', type)).toEqual(['true', OK]);
  });

  it.each(['multiple-choice', 'Choice', 'true_false', '', 'other'])(
    'refuses the type %j with 405',
    (type) => {
      expect(set(running(), 'cmi.interactions.0.type', type)).toEqual(['false', '405']);
    },
  );

  it.each(['correct', 'wrong', 'unanticipated', 'neutral', '0', '1', '0.75', '-2.5', '85'])(
    'accepts the result %s',
    (result) => {
      expect(set(running(), 'cmi.interactions.0.result', result)).toEqual(['true', OK]);
    },
  );

  it.each(['Correct', 'incorrect', 'right', '', 'x.x', '1,5'])(
    'refuses the result %j with 405',
    (result) => {
      expect(set(running(), 'cmi.interactions.0.result', result)).toEqual(['false', '405']);
    },
  );

  it('checks time as a 24 hour clock time', () => {
    const api = running();
    expect(set(api, 'cmi.interactions.0.time', '23:59:59.99')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.time', '24:00:00')).toEqual(['false', '405']);
    expect(set(api, 'cmi.interactions.0.time', '2026-01-05T10:00:00')).toEqual(['false', '405']);
  });

  it('checks latency as a timespan and weighting as a decimal of any size', () => {
    const api = running();
    expect(set(api, 'cmi.interactions.0.latency', '0000:00:05')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.latency', '5')).toEqual(['false', '405']);
    expect(set(api, 'cmi.interactions.0.weighting', '250')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.weighting', '-3.5')).toEqual(['true', OK]);
    expect(set(api, 'cmi.interactions.0.weighting', 'heavy')).toEqual(['false', '405']);
  });

  it('takes responses and patterns as text of up to 255 characters, whatever the type', () => {
    const api = running();
    for (const element of [
      'cmi.interactions.0.student_response',
      'cmi.interactions.0.correct_responses.0.pattern',
    ]) {
      expect(set(api, element, '{a.1,b.2}')).toEqual(['true', OK]);
      expect(set(api, element, 'free text answer, with spaces')).toEqual(['true', OK]);
      expect(set(api, element, 'x'.repeat(255))).toEqual(['true', OK]);
      expect(set(api, element, 'x'.repeat(256))).toEqual(['false', '405']);
    }
  });

  it('does not create an interaction when the value is refused', () => {
    const api = running();
    expect(set(api, 'cmi.interactions.0.id', 'has space')).toEqual(['false', '405']);
    expect(set(api, 'cmi.interactions.0.objectives.0.id', '')).toEqual(['false', '405']);
    expect(get(api, 'cmi.interactions._count')).toEqual(['0', OK]);
  });

  it('keeps interactions independent of each other', () => {
    const api = running();
    set(api, 'cmi.interactions.0.id', 'q1');
    set(api, 'cmi.interactions.1.id', 'q2');
    set(api, 'cmi.interactions.1.objectives.0.id', 'only-q2');
    expect(get(api, 'cmi.interactions.0.objectives._count')).toEqual(['0', OK]);
    expect(get(api, 'cmi.interactions.1.objectives._count')).toEqual(['1', OK]);
    expect(get(api, 'cmi.interactions._count')).toEqual(['2', OK]);
  });
});
