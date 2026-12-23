import { describe, expect, it } from 'vitest';
import { createScorm2004Api } from '../api.js';
import { type Scorm2004Api } from '../types.js';

function running(): Scorm2004Api {
  const lms = createScorm2004Api({
    settings: { learnerId: 'learner-1', learnerName: 'Sam Sample' },
  });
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
const FIRST = 'cmi.interactions.0';

function withInteraction(type?: string): Scorm2004Api {
  const lms = running();
  lms.SetValue(`${FIRST}.id`, 'question-1');
  if (type !== undefined) {
    lms.SetValue(`${FIRST}.type`, type);
  }
  return lms;
}

describe('cmi.interactions (RTE 4.2.9)', () => {
  it('lets the id of an existing interaction change', () => {
    const lms = withInteraction();
    expect(set(lms, `${FIRST}.id`, 'question-1b')).toEqual(OK);
    expect(get(lms, `${FIRST}.id`)).toEqual(['question-1b', '0']);
    expect(lms.GetValue('cmi.interactions._count')).toBe('1');
  });

  it('keeps 250 characters of a description', () => {
    const lms = withInteraction();
    expect(set(lms, `${FIRST}.description`, 'x'.repeat(251))).toEqual(OK);
    expect(lms.GetDiagnostic('')).toContain('250');
    expect(lms.GetValue(`${FIRST}.description`)).toHaveLength(250);
  });

  it('counts the empty lists of the next free interaction, and nothing past it', () => {
    const lms = running();
    expect(get(lms, `${FIRST}.objectives._count`)).toEqual(['0', '0']);
    expect(get(lms, `${FIRST}.correct_responses._count`)).toEqual(['0', '0']);
    expect(get(lms, 'cmi.interactions.1.objectives._count')).toEqual(noValue('301'));
  });

  it('adds an interaction when its id is set at the next free index, and reads it back', () => {
    const lms = running();
    expect(set(lms, `${FIRST}.id`, 'question-1')).toEqual(OK);
    expect(lms.GetValue('cmi.interactions._count')).toBe('1');
    expect(get(lms, `${FIRST}.id`)).toEqual(['question-1', '0']);
  });

  it.each([
    ['type', 'choice'],
    ['timestamp', '2026-03-01T10:15:00'],
    ['weighting', '1'],
    ['learner_response', 'a'],
    ['result', 'correct'],
    ['latency', 'PT5S'],
    ['description', 'Pick one'],
    ['objectives.0.id', 'objective-1'],
    ['correct_responses.0.pattern', 'a'],
  ])('refuses %s before the id is set with 408, and adds nothing', (name, value) => {
    const lms = running();
    expect(set(lms, `${FIRST}.${name}`, value)).toEqual(refusedWith('408'));
    expect(lms.GetValue('cmi.interactions._count')).toBe('0');
  });

  it('refuses a gap with 351 and reading past the end with 301', () => {
    const lms = withInteraction();
    expect(set(lms, 'cmi.interactions.2.id', 'question-3')).toEqual(refusedWith('351'));
    expect(set(lms, 'cmi.interactions.2.type', 'choice')).toEqual(refusedWith('351'));
    expect(get(lms, 'cmi.interactions.1.id')).toEqual(noValue('301'));
    expect(get(lms, 'cmi.interactions.1.type')).toEqual(noValue('301'));
  });

  it('lets the id of an interaction change, and lets two interactions share an id', () => {
    const lms = withInteraction();
    expect(set(lms, `${FIRST}.id`, 'question-1b')).toEqual(OK);
    expect(set(lms, 'cmi.interactions.1.id', 'question-1b')).toEqual(OK);
    expect(lms.GetValue('cmi.interactions._count')).toBe('2');
  });

  it.each(['', 'has space', 'a|b'])('refuses the id "%s" with 406', (id) => {
    const lms = running();
    expect(set(lms, `${FIRST}.id`, id)).toEqual(refusedWith('406'));
    expect(lms.GetValue('cmi.interactions._count')).toBe('0');
  });

  it('reports everything but the id as not set (403) on a new interaction', () => {
    const lms = withInteraction();
    const names = [
      'type',
      'timestamp',
      'weighting',
      'learner_response',
      'result',
      'latency',
      'description',
    ];
    for (const name of names) {
      expect(get(lms, `${FIRST}.${name}`)).toEqual(noValue('403'));
    }
    expect(get(lms, `${FIRST}.objectives._count`)).toEqual(['0', '0']);
    expect(get(lms, `${FIRST}.correct_responses._count`)).toEqual(['0', '0']);
  });

  it.each([
    'true-false',
    'choice',
    'fill-in',
    'long-fill-in',
    'likert',
    'matching',
    'performance',
    'sequencing',
    'numeric',
    'other',
  ])('keeps the type "%s"', (type) => {
    const lms = withInteraction();
    expect(set(lms, `${FIRST}.type`, type)).toEqual(OK);
    expect(lms.GetValue(`${FIRST}.type`)).toBe(type);
  });

  it.each([
    ['type', 'essay'],
    ['type', 'Choice'],
    ['type', ''],
    ['timestamp', '10:15:00'],
    ['timestamp', '2026-13-01'],
    ['weighting', 'heavy'],
    ['latency', '00:00:05'],
    ['result', 'right'],
    ['result', ''],
    ['description', '{lang=}Pick one'],
  ])('refuses %s "%s" with 406', (name, value) => {
    const lms = withInteraction();
    expect(set(lms, `${FIRST}.${name}`, value)).toEqual(refusedWith('406'));
    expect(get(lms, `${FIRST}.${name}`)).toEqual(noValue('403'));
  });

  it.each([
    ['timestamp', '2026-03-01T10:15:00.5Z'],
    ['weighting', '-0.5'],
    ['latency', 'PT1M5.25S'],
    ['result', 'correct'],
    ['result', 'incorrect'],
    ['result', 'unanticipated'],
    ['result', 'neutral'],
    ['result', '0.75'],
    ['result', '-3'],
    ['description', '{lang=en}Pick one'],
  ])('keeps %s "%s"', (name, value) => {
    const lms = withInteraction();
    expect(set(lms, `${FIRST}.${name}`, value)).toEqual(OK);
    expect(get(lms, `${FIRST}.${name}`)).toEqual([value, '0']);
  });

  it('keeps 1000 interactions and refuses the next one with 351', () => {
    const lms = running();
    for (let index = 0; index < 1000; index += 1) {
      lms.SetValue(`cmi.interactions.${index}.id`, `question-${index}`);
    }
    expect(lms.GetValue('cmi.interactions._count')).toBe('1000');
    expect(set(lms, 'cmi.interactions.1000.id', 'one-too-many')).toEqual(refusedWith('351'));
  });

  it.each([
    'cmi.interactions.0',
    'cmi.interactions.0.student_response',
    'cmi.interactions.0.time',
    'cmi.interactions.0.objectives.0',
    'cmi.interactions.0.correct_responses.0',
    'cmi.interactions.0.correct_responses.pattern',
  ])('%s is undefined (401)', (element) => {
    const lms = withInteraction('choice');
    expect(get(lms, element)).toEqual(noValue('401'));
    expect(set(lms, element, 'x')).toEqual(refusedWith('401'));
  });

  it.each([
    'cmi.interactions.0.objectives._children',
    'cmi.interactions.0.correct_responses._children',
    'cmi.interactions.0._children',
    'cmi.interactions.0._count',
  ])('%s is refused with 301, because the standard defines no such keyword there', (element) => {
    expect(get(withInteraction('choice'), element)).toEqual(noValue('301'));
  });
});

describe('cmi.interactions.n.objectives.m.id', () => {
  it('adds ids in order and counts them', () => {
    const lms = withInteraction();
    expect(set(lms, `${FIRST}.objectives.0.id`, 'objective-1')).toEqual(OK);
    expect(set(lms, `${FIRST}.objectives.1.id`, 'objective-2')).toEqual(OK);
    expect(lms.GetValue(`${FIRST}.objectives._count`)).toBe('2');
    expect(get(lms, `${FIRST}.objectives.1.id`)).toEqual(['objective-2', '0']);
  });

  it('refuses a gap with 351 and reading past the end with 301', () => {
    const lms = withInteraction();
    expect(set(lms, `${FIRST}.objectives.1.id`, 'objective-2')).toEqual(refusedWith('351'));
    expect(get(lms, `${FIRST}.objectives.0.id`)).toEqual(noValue('301'));
    expect(get(lms, 'cmi.interactions.3.objectives.0.id')).toEqual(noValue('301'));
    expect(get(lms, 'cmi.interactions.3.objectives._count')).toEqual(noValue('301'));
  });

  it('refuses an id the interaction already lists with 351, and allows the same id in place', () => {
    const lms = withInteraction();
    lms.SetValue(`${FIRST}.objectives.0.id`, 'objective-1');
    expect(set(lms, `${FIRST}.objectives.1.id`, 'objective-1')).toEqual(refusedWith('351'));
    expect(set(lms, `${FIRST}.objectives.0.id`, 'objective-1')).toEqual(OK);
    expect(set(lms, `${FIRST}.objectives.0.id`, 'objective-9')).toEqual(OK);
    expect(lms.GetValue(`${FIRST}.objectives._count`)).toBe('1');
  });

  it('refuses an id that is not an identifier with 406', () => {
    const lms = withInteraction();
    expect(set(lms, `${FIRST}.objectives.0.id`, 'has space')).toEqual(refusedWith('406'));
  });

  it('keeps 40 ids and refuses the next one with 351', () => {
    const lms = withInteraction();
    for (let index = 0; index < 40; index += 1) {
      lms.SetValue(`${FIRST}.objectives.${index}.id`, `objective-${index}`);
    }
    expect(set(lms, `${FIRST}.objectives.40.id`, 'one-too-many')).toEqual(refusedWith('351'));
  });
});

describe('responses need the type of the interaction (RTE 4.2.9, error 408)', () => {
  it('refuses a correct response and a learner response until the type is set', () => {
    const lms = withInteraction();
    expect(set(lms, `${FIRST}.correct_responses.0.pattern`, 'a')).toEqual(refusedWith('408'));
    expect(set(lms, `${FIRST}.learner_response`, 'a')).toEqual(refusedWith('408'));
    lms.SetValue(`${FIRST}.type`, 'choice');
    expect(set(lms, `${FIRST}.correct_responses.0.pattern`, 'a')).toEqual(OK);
    expect(set(lms, `${FIRST}.learner_response`, 'a')).toEqual(OK);
  });

  it('adds patterns in order, counts them and reads them back', () => {
    const lms = withInteraction('choice');
    lms.SetValue(`${FIRST}.correct_responses.0.pattern`, 'a[,]b');
    lms.SetValue(`${FIRST}.correct_responses.1.pattern`, 'c');
    expect(lms.GetValue(`${FIRST}.correct_responses._count`)).toBe('2');
    expect(get(lms, `${FIRST}.correct_responses.0.pattern`)).toEqual(['a[,]b', '0']);
    expect(set(lms, `${FIRST}.correct_responses.3.pattern`, 'd')).toEqual(refusedWith('351'));
    expect(get(lms, `${FIRST}.correct_responses.2.pattern`)).toEqual(noValue('301'));
  });

  it('replaces a pattern in place', () => {
    const lms = withInteraction('choice');
    lms.SetValue(`${FIRST}.correct_responses.0.pattern`, 'a');
    expect(set(lms, `${FIRST}.correct_responses.0.pattern`, 'b')).toEqual(OK);
    expect(set(lms, `${FIRST}.correct_responses.0.pattern`, 'b')).toEqual(OK);
    expect(lms.GetValue(`${FIRST}.correct_responses._count`)).toBe('1');
    expect(lms.GetValue(`${FIRST}.correct_responses.0.pattern`)).toBe('b');
  });

  it.each(['true-false', 'likert', 'numeric', 'other'])(
    'allows one correct response only for %s, and refuses a second with 351',
    (type) => {
      const first: Record<string, string> = {
        'true-false': 'true',
        likert: 'agree',
        numeric: '1[:]2',
        other: 'anything',
      };
      const lms = withInteraction(type);
      const value = first[type] ?? '';
      expect(set(lms, `${FIRST}.correct_responses.0.pattern`, value)).toEqual(OK);
      expect(set(lms, `${FIRST}.correct_responses.1.pattern`, value)).toEqual(refusedWith('351'));
    },
  );

  it('refuses a choice pattern that repeats an earlier set with 351, whatever the order', () => {
    const lms = withInteraction('choice');
    lms.SetValue(`${FIRST}.correct_responses.0.pattern`, 'a[,]b');
    expect(set(lms, `${FIRST}.correct_responses.1.pattern`, 'b[,]a')).toEqual(refusedWith('351'));
    expect(set(lms, `${FIRST}.correct_responses.1.pattern`, 'a[,]c')).toEqual(OK);
  });

  it('refuses a sequencing pattern that repeats an earlier one with 351, order included', () => {
    const lms = withInteraction('sequencing');
    lms.SetValue(`${FIRST}.correct_responses.0.pattern`, 'a[,]b');
    expect(set(lms, `${FIRST}.correct_responses.1.pattern`, 'a[,]b')).toEqual(refusedWith('351'));
    expect(set(lms, `${FIRST}.correct_responses.1.pattern`, 'b[,]a')).toEqual(OK);
  });

  it('keeps 40 patterns and refuses the next one with 351', () => {
    const lms = withInteraction('fill-in');
    for (let index = 0; index < 40; index += 1) {
      lms.SetValue(`${FIRST}.correct_responses.${index}.pattern`, `answer ${index}`);
    }
    expect(set(lms, `${FIRST}.correct_responses.40.pattern`, 'one more')).toEqual(
      refusedWith('351'),
    );
  });
});
