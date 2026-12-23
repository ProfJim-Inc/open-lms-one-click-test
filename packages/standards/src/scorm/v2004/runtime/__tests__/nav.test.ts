import { describe, expect, it, vi } from 'vitest';
import { createScorm2004Api } from '../api.js';
import { type Scorm2004Api, type Scorm2004ApiOptions } from '../types.js';

const SETTINGS = { learnerId: 'learner-1', learnerName: 'Sam Sample' };
const REQUEST = 'adl.nav.request';
const VALID = 'adl.nav.request_valid';

function running(options: Partial<Scorm2004ApiOptions> = {}): Scorm2004Api {
  const lms = createScorm2004Api({ settings: SETTINGS, ...options });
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

describe('adl.nav.request (REQ_47)', () => {
  it('starts as _none_', () => {
    expect(get(running(), REQUEST)).toEqual(['_none_', '0']);
  });

  it.each([
    'continue',
    'previous',
    'exit',
    'exitAll',
    'abandon',
    'abandonAll',
    'suspendAll',
    '_none_',
    '{target=lesson-2}choice',
    '{target=lesson-2}jump',
    '{target=module.1.intro}choice',
  ])('keeps the request "%s"', (value) => {
    const lms = running();
    expect(set(lms, REQUEST, value)).toEqual(OK);
    expect(get(lms, REQUEST)).toEqual([value, '0']);
  });

  it.each([
    ['choice with no target', 'choice'],
    ['jump with no target', 'jump'],
    ['an empty target', '{target=}choice'],
    ['a target on a request that takes none', '{target=lesson-2}continue'],
    ['the wrong case', 'Continue'],
    ['an empty string', ''],
    ['a word outside the vocabulary', 'next'],
    ['text after the request', 'continue now'],
  ])('refuses %s with 406 and keeps the old request', (_why, value) => {
    const lms = running();
    lms.SetValue(REQUEST, 'continue');
    expect(set(lms, REQUEST, value)).toEqual(['false', '406']);
    expect(lms.GetValue(REQUEST)).toBe('continue');
  });

  it('counts the target in characters, not in UTF-16 code units', () => {
    const lms = running();
    expect(set(lms, REQUEST, `{target=${'\u{1F600}'.repeat(4000)}}choice`)).toEqual(OK);
    expect(set(lms, REQUEST, `{target=${'\u{1F600}'.repeat(4001)}}choice`)).toEqual([
      'false',
      '406',
    ]);
  });

  it('refuses a target longer than 4000 characters', () => {
    const lms = running();
    expect(set(lms, REQUEST, `{target=${'a'.repeat(4000)}}choice`)).toEqual(OK);
    expect(set(lms, REQUEST, `{target=${'a'.repeat(4001)}}choice`)).toEqual(['false', '406']);
    expect(set(lms, REQUEST, `{target=${'a'.repeat(4000)}}jump`)).toEqual(OK);
    expect(set(lms, REQUEST, `{target=${'a'.repeat(4001)}}jump`)).toEqual(['false', '406']);
  });

  it.each([
    // cmi.exit, what the SCO asked for, what the LMS is told to process
    ['normal', 'continue', 'continue'],
    ['', 'previous', 'previous'],
    ['suspend', 'continue', '_none_'],
    ['suspend', 'suspendAll', 'suspendAll'],
    ['suspend', '_none_', '_none_'],
    ['time-out', 'continue', 'exitAll'],
    ['time-out', '_none_', 'exitAll'],
    ['logout', 'previous', 'exitAll'],
  ])(
    'after exit "%s" and the request "%s", tells the LMS to process "%s" (REQ_47.5, REQ_63.4)',
    (exit, asked, processed) => {
      const onCommit = vi.fn();
      const lms = running({ onCommit });
      lms.SetValue('cmi.exit', exit);
      lms.SetValue(REQUEST, asked);
      lms.Terminate('');
      expect(onCommit.mock.calls[0]?.[1].navRequest).toEqual({ request: processed, target: null });
      expect(onCommit.mock.calls[0]?.[0].navRequest).toBe(asked);
    },
  );

  it('keeps the target of a choice the LMS is told to process', () => {
    const onCommit = vi.fn();
    const lms = running({ onCommit });
    lms.SetValue('cmi.exit', 'suspend');
    lms.SetValue(REQUEST, '{target=lesson-2}choice');
    lms.Commit('');
    expect(onCommit.mock.calls[0]?.[1].navRequest).toEqual({ request: '_none_', target: null });
  });

  it('hands the request to the LMS with every commit, and does not act on it', () => {
    const onCommit = vi.fn();
    const lms = running({ onCommit });
    lms.Commit('');
    expect(onCommit.mock.calls[0]?.[1].navRequest).toEqual({ request: '_none_', target: null });
    lms.SetValue(REQUEST, '{target=lesson-2}choice');
    lms.Terminate('');
    expect(onCommit.mock.calls[1]?.[1]).toEqual({
      terminated: true,
      navRequest: { request: 'choice', target: 'lesson-2' },
    });
    expect(lms.phase()).toBe('terminated');
  });

  it('belongs to one session: the next session starts with _none_', () => {
    const first = running();
    first.SetValue('cmi.exit', 'suspend');
    first.SetValue(REQUEST, 'continue');
    first.Terminate('');
    expect(first.snapshot().navRequest).toBe('continue');
    expect(running({ stored: first.snapshot() }).GetValue(REQUEST)).toBe('_none_');
  });
});

describe('adl.nav.request_valid (REQ_48 to REQ_50, REQ_119)', () => {
  it.each([
    `${VALID}.continue`,
    `${VALID}.previous`,
    `${VALID}.choice.{target=lesson-2}`,
    `${VALID}.jump.{target=lesson-2}`,
  ])('%s is unknown when the LMS says nothing about navigation, and read only', (element) => {
    const lms = running();
    expect(get(lms, element)).toEqual(['unknown', '0']);
    expect(set(lms, element, 'true')).toEqual(['false', '404']);
  });

  it('says what the LMS knows', () => {
    const navigation = { continue: true, previous: false, targets: ['lesson-2', 'module.1'] };
    const lms = running({ settings: { ...SETTINGS, navigation } });
    expect(lms.GetValue(`${VALID}.continue`)).toBe('true');
    expect(lms.GetValue(`${VALID}.previous`)).toBe('false');
    expect(lms.GetValue(`${VALID}.choice.{target=lesson-2}`)).toBe('true');
    expect(lms.GetValue(`${VALID}.choice.{target=module.1}`)).toBe('true');
    expect(lms.GetValue(`${VALID}.choice.{target=lesson-9}`)).toBe('false');
    expect(lms.GetValue(`${VALID}.jump.{target=lesson-2}`)).toBe('true');
    expect(lms.GetValue(`${VALID}.jump.{target=lesson-9}`)).toBe('false');
    expect(lms.GetLastError()).toBe('0');
  });

  it.each([
    `${VALID}.choice`,
    `${VALID}.jump`,
    `${VALID}.exit`,
    `${VALID}.suspendAll`,
    `${VALID}.choice.lesson-2`,
    `${VALID}.choice.{target=}`,
    `${VALID}.continue.{target=lesson-2}`,
    `${VALID}`,
    'adl.nav.request.extra',
    'adl.nav._children',
    'adl.nav.requests',
  ])('%s is undefined (401)', (element) => {
    const lms = running();
    expect(get(lms, element)).toEqual(['', '401']);
    expect(set(lms, element, 'x')).toEqual(['false', '401']);
  });

  it('has no children and no count', () => {
    const lms = running();
    expect(get(lms, 'adl.nav.request._children')).toEqual(['', '301']);
    expect(get(lms, 'adl.nav.request._count')).toEqual(['', '301']);
  });
});

describe('adl.data: this LMS provides no shared data stores', () => {
  it('says so by counting none', () => {
    const lms = running();
    expect(get(lms, 'adl.data._count')).toEqual(['0', '0']);
    expect(get(lms, 'adl.data._children')).toEqual(['id,store', '0']);
  });

  it('refuses to read or write a store that is not there', () => {
    const lms = running();
    expect(get(lms, 'adl.data.0.id')).toEqual(['', '301']);
    expect(get(lms, 'adl.data.0.store')).toEqual(['', '301']);
    expect(set(lms, 'adl.data.0.id', 'store-1')).toEqual(['false', '404']);
    expect(set(lms, 'adl.data.0.store', 'value')).toEqual(['false', '351']);
  });
});
