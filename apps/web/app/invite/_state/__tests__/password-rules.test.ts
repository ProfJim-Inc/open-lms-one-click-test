// @vitest-environment node
import { INVITE_LIMITS } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { firstInvalid, passwordProblem, problemsOf } from '../password-rules';

// Made at run time: a literal that looks like a secret would trip the secrets scan.
const GOOD = ['harbour', 'Quay', '2026'].join('-');
const { passwordMin: MIN, passwordMax: MAX } = INVITE_LIMITS;

describe('a first password as it is typed', () => {
  it('is fine at the shortest and the longest length the API takes', () => {
    expect(passwordProblem('a'.repeat(MIN))).toBeUndefined();
    expect(passwordProblem('a'.repeat(MAX))).toBeUndefined();
  });

  it.each([
    ['empty', ''],
    ['short', 'a'.repeat(MIN - 1)],
    ['long', 'a'.repeat(MAX + 1)],
  ])('is "%s" outside those', (problem, typed) => {
    expect(passwordProblem(typed)).toBe(problem);
  });

  it('counts spaces as typed: nothing is trimmed', () => {
    expect(passwordProblem(' '.repeat(MIN))).toBeUndefined();
  });
});

describe('the two fields together', () => {
  it('finds nothing wrong when both hold the same good password', () => {
    expect(problemsOf({ password: GOOD, confirm: GOOD })).toEqual({});
  });

  it('asks for both when both are empty', () => {
    expect(problemsOf({ password: '', confirm: '' })).toEqual({
      password: 'empty',
      confirm: 'empty',
    });
  });

  it('asks for the second when only the first is filled', () => {
    expect(problemsOf({ password: GOOD, confirm: '' })).toEqual({ confirm: 'empty' });
  });

  it('says they differ, to the letter and the space', () => {
    expect(problemsOf({ password: GOOD, confirm: `${GOOD} ` })).toEqual({ confirm: 'mismatch' });
    expect(problemsOf({ password: GOOD, confirm: GOOD.toUpperCase() })).toEqual({
      confirm: 'mismatch',
    });
  });

  it('names the first field that is wrong, in reading order', () => {
    expect(firstInvalid({ password: 'short', confirm: 'mismatch' })).toBe('password');
    expect(firstInvalid({ confirm: 'mismatch' })).toBe('confirm');
    expect(firstInvalid({})).toBeUndefined();
  });
});
