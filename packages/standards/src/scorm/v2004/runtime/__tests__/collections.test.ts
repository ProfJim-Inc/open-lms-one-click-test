import { describe, expect, it } from 'vitest';
import { createScorm2004Api } from '../api.js';
import { type Scorm2004Api, type Scorm2004LaunchSettings } from '../types.js';

const LEARNER = { learnerId: 'learner-1', learnerName: 'Sam Sample' };

function running(settings: Partial<Scorm2004LaunchSettings> = {}): Scorm2004Api {
  const lms = createScorm2004Api({ settings: { ...LEARNER, ...settings } });
  lms.Initialize('');
  return lms;
}

function get(lms: Scorm2004Api, element: string): [string, string] {
  return [lms.GetValue(element), lms.GetLastError()];
}

function set(lms: Scorm2004Api, element: string, value: string): [string, string] {
  return [lms.SetValue(element, value), lms.GetLastError()];
}

const OK: [string, string] = ['true', '0'];
const refusedWith = (code: string): [string, string] => ['false', code];
const noValue = (code: string): [string, string] => ['', code];

function withObjective(id = 'objective-1'): Scorm2004Api {
  const lms = running();
  lms.SetValue('cmi.objectives.0.id', id);
  return lms;
}

describe('cmi.objectives (RTE 4.2.17)', () => {
  it('adds an objective when its id is set at the next free index', () => {
    const lms = running();
    expect(set(lms, 'cmi.objectives.0.id', 'objective-1')).toEqual(OK);
    expect(lms.GetValue('cmi.objectives._count')).toBe('1');
    expect(get(lms, 'cmi.objectives.0.id')).toEqual(['objective-1', '0']);
    expect(set(lms, 'cmi.objectives.1.id', 'objective-2')).toEqual(OK);
    expect(lms.GetValue('cmi.objectives._count')).toBe('2');
  });

  it.each([
    ['cmi.objectives.0.success_status', 'passed'],
    ['cmi.objectives.0.completion_status', 'completed'],
    ['cmi.objectives.0.progress_measure', '0.5'],
    ['cmi.objectives.0.description', 'Know the rules'],
    ['cmi.objectives.0.score.scaled', '0.5'],
    ['cmi.objectives.0.score.raw', '5'],
  ])('refuses %s before the id is set with 408, and adds nothing', (element, value) => {
    const lms = running();
    expect(set(lms, element, value)).toEqual(refusedWith('408'));
    expect(lms.GetValue('cmi.objectives._count')).toBe('0');
  });

  it('refuses an index that would leave a gap with 351 (RTE 3.1.7.6.3)', () => {
    const lms = withObjective();
    expect(set(lms, 'cmi.objectives.2.id', 'objective-3')).toEqual(refusedWith('351'));
    expect(set(lms, 'cmi.objectives.5.success_status', 'passed')).toEqual(refusedWith('351'));
    expect(lms.GetValue('cmi.objectives._count')).toBe('1');
  });

  it('refuses to read past the last objective with 301 (RTE 3.1.7.6.4)', () => {
    const lms = withObjective();
    expect(get(lms, 'cmi.objectives.1.id')).toEqual(noValue('301'));
    expect(get(lms, 'cmi.objectives.1.success_status')).toEqual(noValue('301'));
    expect(get(lms, 'cmi.objectives.7.score.raw')).toEqual(noValue('301'));
  });

  it('lets the same id be set again, and refuses a different one with 351 (RTE 3.1.7.6.9)', () => {
    const lms = withObjective();
    expect(set(lms, 'cmi.objectives.0.id', 'objective-1')).toEqual(OK);
    expect(set(lms, 'cmi.objectives.0.id', 'another')).toEqual(refusedWith('351'));
    expect(lms.GetValue('cmi.objectives.0.id')).toBe('objective-1');
  });

  it('refuses an id another objective already has with 351 (RTE 3.1.7.6.6)', () => {
    const lms = withObjective();
    expect(set(lms, 'cmi.objectives.1.id', 'objective-1')).toEqual(refusedWith('351'));
    expect(lms.GetValue('cmi.objectives._count')).toBe('1');
  });

  it.each(['', '   ', 'has space', 'a{b}'])('refuses the id "%s" with 406', (id) => {
    const lms = running();
    expect(set(lms, 'cmi.objectives.0.id', id)).toEqual(refusedWith('406'));
    expect(lms.GetValue('cmi.objectives._count')).toBe('0');
  });

  it('starts an objective with unknown statuses and nothing else set', () => {
    const lms = withObjective();
    expect(get(lms, 'cmi.objectives.0.success_status')).toEqual(['unknown', '0']);
    expect(get(lms, 'cmi.objectives.0.completion_status')).toEqual(['unknown', '0']);
    for (const name of ['progress_measure', 'description', 'score.scaled', 'score.raw']) {
      expect(get(lms, `cmi.objectives.0.${name}`)).toEqual(noValue('403'));
    }
    expect(get(lms, 'cmi.objectives.0.score._children')).toEqual(['scaled,raw,min,max', '0']);
  });

  it.each([
    ['success_status', 'passed'],
    ['success_status', 'failed'],
    ['completion_status', 'incomplete'],
    ['completion_status', 'not attempted'],
    ['progress_measure', '0.25'],
    ['description', '{lang=fr}Connaitre les regles'],
    ['score.scaled', '-0.5'],
    ['score.raw', '12'],
    ['score.min', '0'],
    ['score.max', '20'],
  ])('keeps %s "%s"', (name, value) => {
    const lms = withObjective();
    expect(set(lms, `cmi.objectives.0.${name}`, value)).toEqual(OK);
    expect(get(lms, `cmi.objectives.0.${name}`)).toEqual([value, '0']);
  });

  it.each([
    ['success_status', 'completed', '406'],
    ['completion_status', 'passed', '406'],
    ['progress_measure', 'most', '406'],
    ['progress_measure', '1.5', '407'],
    ['score.scaled', '1.5', '407'],
    ['score.scaled', '-1.5', '407'],
    ['score.scaled', 'x', '406'],
    ['score.raw', '', '406'],
    ['description', '{lang=!}Know the rules', '406'],
  ])('refuses %s "%s" with %s', (name, value, code) => {
    expect(set(withObjective(), `cmi.objectives.0.${name}`, value)).toEqual(refusedWith(code));
  });

  it('does not judge an objective by the passing score of the SCO', () => {
    const lms = running({ scaledPassingScore: 0.9, completionThreshold: 0.9 });
    lms.SetValue('cmi.objectives.0.id', 'objective-1');
    lms.SetValue('cmi.objectives.0.success_status', 'passed');
    lms.SetValue('cmi.objectives.0.completion_status', 'completed');
    expect(lms.GetValue('cmi.objectives.0.success_status')).toBe('passed');
    expect(lms.GetValue('cmi.objectives.0.completion_status')).toBe('completed');
  });

  it('cuts a description over 250 characters and keeps its language', () => {
    const lms = withObjective();
    expect(set(lms, 'cmi.objectives.0.description', `{lang=en}${'x'.repeat(300)}`)).toEqual(OK);
    expect(lms.GetDiagnostic('')).toContain('250');
    expect(lms.GetValue('cmi.objectives.0.description')).toBe(`{lang=en}${'x'.repeat(250)}`);
  });

  it('starts a new attempt with the objectives the manifest declares (REQ_72.3.3.1)', () => {
    const lms = running({ objectiveIds: ['main', 'second'] });
    expect(lms.GetValue('cmi.objectives._count')).toBe('2');
    expect(lms.GetValue('cmi.objectives.0.id')).toBe('main');
    expect(lms.GetValue('cmi.objectives.1.id')).toBe('second');
    expect(set(lms, 'cmi.objectives.0.success_status', 'passed')).toEqual(OK);
    expect(set(lms, 'cmi.objectives.2.id', 'main')).toEqual(refusedWith('351'));
  });

  it('keeps 400 objectives and refuses the next one with 351', () => {
    const lms = running();
    for (let index = 0; index < 400; index += 1) {
      lms.SetValue(`cmi.objectives.${index}.id`, `objective-${index}`);
    }
    expect(lms.GetValue('cmi.objectives._count')).toBe('400');
    expect(set(lms, 'cmi.objectives.400.id', 'one-too-many')).toEqual(refusedWith('351'));
    expect(lms.GetDiagnostic('')).toContain('400');
  });

  it.each([
    'cmi.objectives.01.id',
    'cmi.objectives.-1.id',
    'cmi.objectives.x.id',
    'cmi.objectives.0',
    'cmi.objectives.0.score',
    'cmi.objectives.id',
    'cmi.objectives.0.status',
    'cmi.objectives.0.0.id',
  ])('%s is undefined (401)', (element) => {
    const lms = withObjective();
    expect(get(lms, element)).toEqual(noValue('401'));
    expect(set(lms, element, 'x')).toEqual(refusedWith('401'));
  });
});

describe('cmi.comments_from_learner (RTE 4.2.2)', () => {
  it.each([
    ['comment', 'A useful page'],
    ['location', 'page-4'],
    ['timestamp', '2026-03-01T10:15:00'],
  ])('adds a comment when %s is set at the next free index', (name, value) => {
    const lms = running();
    expect(set(lms, `cmi.comments_from_learner.0.${name}`, value)).toEqual(OK);
    expect(lms.GetValue('cmi.comments_from_learner._count')).toBe('1');
    expect(get(lms, `cmi.comments_from_learner.0.${name}`)).toEqual([value, '0']);
  });

  it('reports the parts of a comment that were not set with 403', () => {
    const lms = running();
    lms.SetValue('cmi.comments_from_learner.0.comment', 'A useful page');
    expect(get(lms, 'cmi.comments_from_learner.0.location')).toEqual(noValue('403'));
    expect(get(lms, 'cmi.comments_from_learner.0.timestamp')).toEqual(noValue('403'));
  });

  it('refuses a gap with 351 and reading past the end with 301', () => {
    const lms = running();
    expect(set(lms, 'cmi.comments_from_learner.1.comment', 'x')).toEqual(refusedWith('351'));
    expect(get(lms, 'cmi.comments_from_learner.0.comment')).toEqual(noValue('301'));
  });

  it('adds nothing when the first value of a new comment is refused', () => {
    const lms = running();
    expect(set(lms, 'cmi.comments_from_learner.0.timestamp', 'yesterday')).toEqual(
      refusedWith('406'),
    );
    expect(set(lms, 'cmi.comments_from_learner.0.comment', '{lang=}x')).toEqual(refusedWith('406'));
    expect(lms.GetValue('cmi.comments_from_learner._count')).toBe('0');
  });

  it('keeps 4000 characters of a comment and 250 of its location', () => {
    const lms = running();
    lms.SetValue('cmi.comments_from_learner.0.comment', `{lang=en}${'x'.repeat(4001)}`);
    expect(lms.GetLastError()).toBe('0');
    expect(lms.GetValue('cmi.comments_from_learner.0.comment')).toBe(
      `{lang=en}${'x'.repeat(4000)}`,
    );
    lms.SetValue('cmi.comments_from_learner.0.location', 'y'.repeat(251));
    expect(lms.GetValue('cmi.comments_from_learner.0.location')).toHaveLength(250);
  });
});

describe('cmi.comments_from_lms (RTE 4.2.3)', () => {
  const settings = {
    commentsFromLms: [
      { comment: '{lang=en}Welcome back', location: 'start', timestamp: '2026-03-01T09:00:00' },
      { comment: 'Remember the quiz' },
    ],
  };

  it('serves the comments the launch gives', () => {
    const lms = running(settings);
    expect(lms.GetValue('cmi.comments_from_lms._count')).toBe('2');
    expect(lms.GetValue('cmi.comments_from_lms.0.comment')).toBe('{lang=en}Welcome back');
    expect(lms.GetValue('cmi.comments_from_lms.0.location')).toBe('start');
    expect(lms.GetValue('cmi.comments_from_lms.0.timestamp')).toBe('2026-03-01T09:00:00');
    expect(lms.GetValue('cmi.comments_from_lms.1.comment')).toBe('Remember the quiz');
  });

  it('reports a part the LMS did not give with 403, and a missing comment with 301', () => {
    const lms = running(settings);
    expect(get(lms, 'cmi.comments_from_lms.1.location')).toEqual(noValue('403'));
    expect(get(lms, 'cmi.comments_from_lms.2.comment')).toEqual(noValue('301'));
  });

  it.each(['comment', 'location', 'timestamp'])('is read only: %s', (name) => {
    const lms = running(settings);
    expect(set(lms, `cmi.comments_from_lms.0.${name}`, 'x')).toEqual(refusedWith('404'));
    expect(set(lms, `cmi.comments_from_lms.5.${name}`, 'x')).toEqual(refusedWith('404'));
  });
});
