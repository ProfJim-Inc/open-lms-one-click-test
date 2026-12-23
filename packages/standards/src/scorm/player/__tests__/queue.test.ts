import { expect, it } from 'vitest';
import { CallQueue } from '../queue.js';

it('forgets nothing and sends nothing twice when an old answer comes after a newer one', () => {
  const queue = new CallQueue();
  ['a', 'b', 'c'].forEach((value) => queue.add({ element: 'cmi.location', value }));
  queue.confirm(2);
  queue.confirm(1);
  expect(queue.next(1000)).toEqual({
    from: 2,
    calls: [{ element: 'cmi.location', value: 'c' }],
    last: true,
  });
});
