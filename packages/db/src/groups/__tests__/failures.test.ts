import { describe, expect, it } from 'vitest';
import { constraintOf, retryOnDeadlock, sqlStateOf } from '../failures.js';

const deadlock = () => Object.assign(new Error('deadlock detected'), { code: '40P01' });
const wrapped = (cause: Error) => new Error('Failed query', { cause });

function failing(failures: Error[]) {
  let calls = 0;
  const run = (): Promise<string> => {
    const failure = failures[calls++];
    return failure ? Promise.reject(failure) : Promise.resolve('done');
  };
  return { run, calls: () => calls };
}

describe('a statement stopped to break a deadlock', () => {
  it('is run once more', async () => {
    const statement = failing([deadlock()]);
    expect(await retryOnDeadlock(statement.run)).toBe('done');
    expect(statement.calls()).toBe(2);
  });

  it('is run once more when Drizzle wrapped the failure', async () => {
    const statement = failing([wrapped(deadlock())]);
    expect(await retryOnDeadlock(statement.run)).toBe('done');
  });

  it('fails when the second run is stopped as well', async () => {
    const statement = failing([deadlock(), deadlock()]);
    await expect(retryOnDeadlock(statement.run)).rejects.toThrow('deadlock detected');
    expect(statement.calls()).toBe(2);
  });
});

describe('any other failure', () => {
  it('is not run again', async () => {
    const statement = failing([Object.assign(new Error('refused'), { code: '23503' })]);
    await expect(retryOnDeadlock(statement.run)).rejects.toThrow('refused');
    expect(statement.calls()).toBe(1);
  });
});

describe('what Postgres said', () => {
  it('is read from the failure or from the one Drizzle wrapped', () => {
    const refused = Object.assign(new Error('duplicate'), { code: '23505', constraint: 'x_key' });
    expect([sqlStateOf(refused), constraintOf(refused)]).toEqual(['23505', 'x_key']);
    expect([sqlStateOf(wrapped(refused)), constraintOf(wrapped(refused))]).toEqual([
      '23505',
      'x_key',
    ]);
  });

  it('is nothing for a failure that did not come from Postgres', () => {
    expect(sqlStateOf(new Error('plain'))).toBeUndefined();
    expect(sqlStateOf(undefined)).toBeUndefined();
  });
});
