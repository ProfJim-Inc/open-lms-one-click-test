import { describe, expect, it } from 'vitest';
import { createScorm2004Api } from '../api.js';
import { type Scorm2004Api } from '../types.js';

const PATTERN = 'cmi.interactions.0.correct_responses.0.pattern';
const RESPONSE = 'cmi.interactions.0.learner_response';

function interaction(type: string): Scorm2004Api {
  const lms = createScorm2004Api({
    settings: { learnerId: 'learner-1', learnerName: 'Sam Sample' },
  });
  lms.Initialize('');
  lms.SetValue('cmi.interactions.0.id', 'question-1');
  lms.SetValue('cmi.interactions.0.type', type);
  return lms;
}

/** Error code of setting a value, then what was stored (null when nothing was). */
function stored(type: string, element: string, value: string): [string, string | null] {
  const lms = interaction(type);
  lms.SetValue(element, value);
  const code = lms.GetLastError();
  const kept = lms.GetValue(element);
  return [code, lms.GetLastError() === '0' ? kept : null];
}

const accepted = (value: string): [string, string] => ['0', value];
const MISMATCH: [string, null] = ['406', null];

function ids(count: number): string {
  return Array.from({ length: count }, (_unused, n) => `id${n}`).join('[,]');
}

describe.each([
  ['correct response pattern (RTE 4.2.9.1)', PATTERN],
  ['learner response (RTE 4.2.9.2)', RESPONSE],
])('true-false %s', (_label, element) => {
  it.each(['true', 'false'])('accepts "%s"', (value) => {
    expect(stored('true-false', element, value)).toEqual(accepted(value));
  });

  it.each(['True', 'yes', '1', '', 'true[,]false', ' true'])('refuses "%s"', (value) => {
    expect(stored('true-false', element, value)).toEqual(MISMATCH);
  });
});

describe.each([
  ['correct response pattern (RTE 4.2.9.1)', PATTERN],
  ['learner response (RTE 4.2.9.2)', RESPONSE],
])('choice %s', (_label, element) => {
  it.each(['a', 'a[,]b[,]c', 'option_1[,]urn:x:option-2', ''])('accepts "%s"', (value) => {
    expect(stored('choice', element, value)).toEqual(accepted(value));
  });

  it.each([
    ['the same id twice', 'a[,]b[,]a'],
    ['an empty id', 'a[,]'],
    ['an empty id in front', '[,]a'],
    ['an id with a space', 'a b'],
    ['a plain comma as the separator', 'a, b'],
    ['an id past the 36 kept that repeats one kept', `${ids(36)}[,]id0`],
    [
      'two ids that are the same once cut to 250 characters',
      `${'a'.repeat(250)}x[,]${'a'.repeat(250)}y`,
    ],
  ])('refuses %s', (_why, value) => {
    // RTE 4.2.9.1: the ids of a choice set are unique, all of them and not only those kept.
    expect(stored('choice', element, value)).toEqual(MISMATCH);
  });

  it('keeps the first 36 ids of a longer set, reports success, and says so', () => {
    const lms = interaction('choice');
    expect(lms.SetValue(element, ids(37))).toBe('true');
    expect(lms.GetLastError()).toBe('0');
    expect(lms.GetDiagnostic('')).toContain('36');
    expect(lms.GetValue(element)).toBe(ids(36));
  });
});

describe('fill-in', () => {
  it.each([
    'answer',
    '',
    'one[,]two[,]three',
    '{lang=en}car[,]{lang=fr}voiture',
    '{case_matters=true}Answer',
    '{order_matters=false}one[,]two',
    '{case_matters=true}{order_matters=false}one[,]two',
    '{order_matters=false}{case_matters=true}{lang=en}one[,]two',
  ])('accepts the correct response pattern "%s"', (value) => {
    expect(stored('fill-in', PATTERN, value)).toEqual(accepted(value));
  });

  it.each([
    ['a case_matters that is not a boolean', '{case_matters=maybe}Answer'],
    ['an order_matters that is not a boolean', '{order_matters=1}one'],
    ['case_matters twice', '{case_matters=true}{case_matters=false}Answer'],
    ['a language that is not a language', '{lang=!}car'],
    ['a bad language on a later answer', 'car[,]{lang=}voiture'],
  ])('refuses a correct response pattern with %s', (_why, value) => {
    expect(stored('fill-in', PATTERN, value)).toEqual(MISMATCH);
  });

  it.each(['answer', '', 'one[,]two', '{lang=fr}voiture'])(
    'accepts the learner response "%s"',
    (value) => {
      expect(stored('fill-in', RESPONSE, value)).toEqual(accepted(value));
    },
  );

  it('refuses a learner response with a language that is not a language', () => {
    expect(stored('fill-in', RESPONSE, '{lang=}voiture')).toEqual(MISMATCH);
  });

  it('keeps 10 answers of 250 characters each, and cuts what is over', () => {
    const long = Array.from({ length: 11 }, () => 'x'.repeat(251)).join('[,]');
    const cut = Array.from({ length: 10 }, () => 'x'.repeat(250)).join('[,]');
    expect(stored('fill-in', RESPONSE, long)).toEqual(accepted(cut));
    expect(stored('fill-in', PATTERN, `{case_matters=true}${long}`)).toEqual(
      accepted(`{case_matters=true}${cut}`),
    );
  });
});

describe('long-fill-in', () => {
  it.each([
    'An essay.',
    '',
    '{lang=en}An essay.',
    '{case_matters=true}{lang=en}An essay.',
    '{order_matters=perhaps}An essay.',
  ])('accepts the correct response pattern "%s"', (value) => {
    expect(stored('long-fill-in', PATTERN, value)).toEqual(accepted(value));
  });

  it.each(['{case_matters=sometimes}An essay.', '{lang=}An essay.'])(
    'refuses the correct response pattern "%s"',
    (value) => {
      expect(stored('long-fill-in', PATTERN, value)).toEqual(MISMATCH);
    },
  );

  it('accepts a learner response, with commas and brackets as plain text', () => {
    const value = '{lang=en}First[,] second, and [.] third';
    expect(stored('long-fill-in', RESPONSE, value)).toEqual(accepted(value));
  });

  it('keeps 4000 characters and cuts what is over', () => {
    expect(stored('long-fill-in', RESPONSE, 'x'.repeat(4001))).toEqual(accepted('x'.repeat(4000)));
  });
});

describe.each([
  ['correct response pattern (RTE 4.2.9.1)', PATTERN],
  ['learner response (RTE 4.2.9.2)', RESPONSE],
])('likert %s', (_label, element) => {
  it.each(['agree', 'urn:scale:5'])('accepts "%s"', (value) => {
    expect(stored('likert', element, value)).toEqual(accepted(value));
  });

  it.each(['', 'strongly agree', 'a[,]b'])('refuses "%s"', (value) => {
    expect(stored('likert', element, value)).toEqual(MISMATCH);
  });
});

describe.each([
  ['correct response pattern (RTE 4.2.9.1)', PATTERN],
  ['learner response (RTE 4.2.9.2)', RESPONSE],
])('matching %s', (_label, element) => {
  it.each(['a[.]1', 'a[.]1[,]b[.]2[,]c[.]1'])('accepts "%s"', (value) => {
    expect(stored('matching', element, value)).toEqual(accepted(value));
  });

  it('needs at least one pair in a correct response, and lets a learner match nothing', () => {
    expect(stored('matching', PATTERN, '')).toEqual(MISMATCH);
    expect(stored('matching', RESPONSE, '')).toEqual(accepted(''));
  });

  it.each([
    ['a source with no target', 'a'],
    ['an empty target', 'a[.]'],
    ['an empty source', '[.]1'],
    ['three parts in a pair', 'a[.]1[.]2'],
    ['a trailing separator', 'a[.]1[,]'],
    ['a source with a space', 'a b[.]1'],
  ])('refuses %s', (_why, value) => {
    expect(stored('matching', element, value)).toEqual(MISMATCH);
  });

  it('keeps the first 36 pairs of a longer list', () => {
    const pairs = (count: number): string =>
      Array.from({ length: count }, (_unused, n) => `s${n}[.]t${n}`).join('[,]');
    expect(stored('matching', element, pairs(37))).toEqual(accepted(pairs(36)));
  });
});

describe('performance', () => {
  it.each([
    'step1[.]open the valve',
    'step1[.]open[,]step2[.]close',
    '{order_matters=false}step1[.]open[,]step2[.]close',
    'step1[.]',
    '[.]open the valve',
    'step1[.]1[:]5',
    'step1[.][:]5',
    'step1[.]1[:]',
    'step1[.]3.5[:]3.5',
  ])('accepts the correct response pattern "%s"', (value) => {
    expect(stored('performance', PATTERN, value)).toEqual(accepted(value));
  });

  it.each([
    ['nothing', ''],
    ['a step with no separator', 'step1'],
    ['a step with neither name nor answer', '[.]'],
    ['a step name with a space', 'step 1[.]open'],
    ['a range that runs backwards', 'step1[.]5[:]1'],
    ['a range that is not numeric', 'step1[.]low[:]high'],
    ['an order_matters that is not a boolean', '{order_matters=no}step1[.]open'],
    ['a trailing separator', 'step1[.]open[,]'],
    ['two separators in one step', 'step1[.]open[.]shut'],
  ])('refuses a correct response pattern with %s', (_why, value) => {
    expect(stored('performance', PATTERN, value)).toEqual(MISMATCH);
  });

  it.each(['step1[.]open the valve', 'step1[.]open[,]step2[.]3.5', 'step1[.]', '[.]open'])(
    'accepts the learner response "%s"',
    (value) => {
      expect(stored('performance', RESPONSE, value)).toEqual(accepted(value));
    },
  );

  it.each(['', 'step1', '[.]', 'step 1[.]open', 'step1[.]open[.]shut'])(
    'refuses the learner response "%s"',
    (value) => {
      expect(stored('performance', RESPONSE, value)).toEqual(MISMATCH);
    },
  );

  it('keeps 125 steps of a pattern and 250 steps of a response', () => {
    const steps = (count: number): string =>
      Array.from({ length: count }, (_unused, n) => `s${n}[.]a`).join('[,]');
    expect(stored('performance', PATTERN, steps(126))).toEqual(accepted(steps(125)));
    expect(stored('performance', RESPONSE, steps(251))).toEqual(accepted(steps(250)));
  });
});

describe.each([
  ['correct response pattern (RTE 4.2.9.1)', PATTERN],
  ['learner response (RTE 4.2.9.2)', RESPONSE],
])('sequencing %s', (_label, element) => {
  it.each(['a', 'a[,]b[,]c', 'a[,]b[,]a'])('accepts "%s"', (value) => {
    expect(stored('sequencing', element, value)).toEqual(accepted(value));
  });

  // RTE 4.2.9.1 and 4.2.9.2: an array of zero or more short identifiers, as for choice.
  it('accepts an empty list', () => {
    expect(stored('sequencing', element, '')).toEqual(accepted(''));
  });

  it.each(['a[,]', '[,]a', 'a b[,]c'])('refuses "%s"', (value) => {
    expect(stored('sequencing', element, value)).toEqual(MISMATCH);
  });

  it('keeps the first 36 ids of a longer list', () => {
    expect(stored('sequencing', element, ids(37))).toEqual(accepted(ids(36)));
  });
});

describe('numeric', () => {
  it.each(['1[:]5', '[:]5', '1[:]', '[:]', '3.5[:]3.5', '-2[:]2'])(
    'accepts the correct response pattern "%s"',
    (value) => {
      expect(stored('numeric', PATTERN, value)).toEqual(accepted(value));
    },
  );

  it.each([
    ['a number with no range separator', '5'],
    ['a range that runs backwards', '5[:]1'],
    ['a range that is not numeric', 'low[:]high'],
    ['three parts', '1[:]2[:]3'],
    ['nothing', ''],
  ])('refuses a correct response pattern with %s', (_why, value) => {
    expect(stored('numeric', PATTERN, value)).toEqual(MISMATCH);
  });

  it.each(['3.5', '-2', '0'])('accepts the learner response "%s"', (value) => {
    expect(stored('numeric', RESPONSE, value)).toEqual(accepted(value));
  });

  it.each(['three', '', '1[:]2', '1e'])('refuses the learner response "%s"', (value) => {
    expect(stored('numeric', RESPONSE, value)).toEqual(MISMATCH);
  });
});

describe.each([
  ['correct response pattern (RTE 4.2.9.1)', PATTERN],
  ['learner response (RTE 4.2.9.2)', RESPONSE],
])('other %s', (_label, element) => {
  it.each(['anything at all', '', '{"x":[1,2]}', 'a[,]b[.]c[:]d'])('accepts "%s"', (value) => {
    expect(stored('other', element, value)).toEqual(accepted(value));
  });

  it('keeps 4000 characters and cuts what is over', () => {
    expect(stored('other', element, 'x'.repeat(4001))).toEqual(accepted('x'.repeat(4000)));
  });
});
