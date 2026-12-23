import { expect, it } from 'vitest';
import { myCourse } from '../../../../test/learning';
import type { MyCourse } from '../../../_api/my-course';
import { courseCards } from '../course-cards';

function course(title: string, over: Partial<MyCourse> = {}): MyCourse {
  const base = myCourse();
  return {
    ...base,
    enrolmentId: title,
    course: { ...base.course, id: title, title },
    ...over,
  } as MyCourse;
}

it('puts started courses first and finished ones last, each with how far it is', () => {
  const cards = courseCards([
    course('done', { state: 'completed' }),
    course('new'),
    course('begun', { state: 'in_progress' }),
  ]);
  expect(cards.map(({ title, percent, href }) => [title, percent, href])).toEqual([
    ['begun', 0, '/courses/begun/upskill'],
    ['new', null, '/courses/new/upskill'],
    ['done', 100, '/courses/done/upskill'],
  ]);
});

it('leaves out a finished course that was taken offline, as it cannot open', () => {
  expect(courseCards([course('gone', { state: 'completed', available: false })])).toEqual([]);
});
