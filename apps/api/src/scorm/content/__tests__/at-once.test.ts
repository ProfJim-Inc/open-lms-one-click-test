import { expect, it } from 'vitest';
import { atMostAtOnce, inTurn } from '../at-once.js';

it('refuses more than so many at once for one key, and takes them again when some are done', async () => {
  const atOnce = atMostAtOnce(2);
  const ends: (() => void)[] = [];
  const work = () => new Promise<void>((resolve) => ends.push(resolve));
  const first = atOnce('a', work);
  const second = atOnce('a', work);
  await expect(atOnce('a', work)).rejects.toMatchObject({ code: 'too_many_requests' });
  const other = atOnce('b', work);
  ends[0]();
  await first;
  const third = atOnce('a', work);
  ends.forEach((end) => end());
  await Promise.all([second, other, third]);
});

it('counts work that failed as done', async () => {
  const atOnce = atMostAtOnce(1);
  const failing = () => Promise.reject(new Error('no'));
  await expect(atOnce('a', failing)).rejects.toThrow('no');
  await expect(atOnce('a', failing)).rejects.toThrow('no');
});

it.each(['55P03', '40P01', '40001'])(
  'asks for the same again when Postgres let another change through first (%s)',
  async (code) => {
    const stopped = Object.assign(new Error('stopped'), { severity: 'ERROR', code });
    const failed = Object.assign(new Error('Failed query'), {
      query: 'select 1',
      params: [],
      cause: stopped,
    });
    for (const atOnce of [atMostAtOnce(1), inTurn(1)]) {
      const answer = atOnce('a', () => Promise.reject(failed));
      await expect(answer).rejects.toMatchObject({ status: 429, code: 'too_many_requests' });
    }
  },
);

it('does work with one key in the order it came, and refuses more than so many in line', async () => {
  const turns = inTurn(2);
  const done: string[] = [];
  let end = () => {};
  const first = turns('a', async () => {
    await new Promise<void>((resolve) => (end = resolve));
    done.push('first');
  });
  const second = turns('a', async () => void done.push('second'));
  await expect(turns('a', async () => undefined)).rejects.toMatchObject({
    code: 'too_many_requests',
  });
  await turns('b', async () => void done.push('other'));
  end();
  await Promise.all([first, second]);
  expect(done).toEqual(['other', 'first', 'second']);
});

it('goes on with the next piece when one fails', async () => {
  const turns = inTurn(2);
  const failing = turns('a', () => Promise.reject(new Error('no')));
  const next = turns('a', () => Promise.resolve('done'));
  await expect(failing).rejects.toThrow('no');
  expect(await next).toBe('done');
});
