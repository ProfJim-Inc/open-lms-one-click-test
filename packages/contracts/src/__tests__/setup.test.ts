import { describe, expect, it } from 'vitest';
import { CompleteSetup, Setup, SetupChoices } from '../index.js';

const choices = { signIn: 'company', people: 'sync', content: 'bring' };
const body = { name: 'Learning', choices, version: 0 };

describe('completing setup', () => {
  it.each([
    choices,
    { signIn: 'google', people: 'first-sign-in', content: 'upload' },
    { signIn: 'password', people: 'csv', content: 'empty' },
  ])('accepts the supported choices %j', (answers) => {
    expect(SetupChoices.parse(answers)).toEqual(answers);
    const updated = { ...body, choices: answers, version: 2 };
    expect(CompleteSetup.parse(updated)).toEqual(updated);
  });

  it.each(['A', 'École  de 東京', 'a'.repeat(80)])(
    'trims before checking the length of %j',
    (name) => {
      expect(CompleteSetup.parse({ ...body, name: `  ${name}  ` })).toEqual({ ...body, name });
    },
  );

  it.each(['', '   ', 'a'.repeat(81), 'A\0B', '\tA', 'A\n', 'A\u0085B', 'A\ud800B', 42, null])(
    'rejects an invalid organisation name %j',
    (name) => {
      expect(CompleteSetup.safeParse({ ...body, name }).success).toBe(false);
    },
  );

  it.each([
    { people: 'sync', content: 'bring' },
    { signIn: 'company', content: 'bring' },
    { signIn: 'company', people: 'sync' },
    { ...choices, signIn: 'code' },
    { ...choices, people: 'invite' },
    { ...choices, content: 'download' },
    { ...choices, token: 'secret' },
  ])('rejects missing, unknown or extra choices %j', (answers) => {
    expect(SetupChoices.safeParse(answers).success).toBe(false);
    expect(CompleteSetup.safeParse({ ...body, choices: answers }).success).toBe(false);
  });

  it.each([
    { choices, version: 0 },
    { name: body.name, version: 0 },
    { name: body.name, choices },
    { ...body, choices: null },
    { ...body, version: -1 },
    { ...body, version: 0.5 },
    { ...body, version: '0' },
    { ...body, organisationId: 'another' },
  ])('rejects an incomplete or invalid request %j', (input) => {
    expect(CompleteSetup.safeParse(input).success).toBe(false);
  });
});

describe('reading setup', () => {
  const completed = { ...body, version: 1, completedAt: '2026-12-22T10:00:00.000Z' };

  it('keeps an existing organisation name before anyone answers', () => {
    const initial = { name: 'a'.repeat(100), choices: null, version: 0, completedAt: null };
    expect(Setup.parse(initial)).toEqual(initial);
  });

  it('returns only the public fields of a completed setup', () => {
    expect(Setup.parse({ ...completed, organisationId: 'internal' })).toEqual(completed);
  });

  it.each(['name', 'choices', 'completedAt', 'version'])('requires %s in the answer', (field) => {
    expect(Setup.safeParse({ ...completed, [field]: undefined }).success).toBe(false);
  });

  it.each([
    { name: null },
    { choices: { ...choices, signIn: 'code' } },
    { completedAt: 'yesterday' },
    { version: -1 },
    { version: 0.5 },
  ])('rejects invalid stored answers %j', (changes) => {
    expect(Setup.safeParse({ ...completed, ...changes }).success).toBe(false);
  });
});
