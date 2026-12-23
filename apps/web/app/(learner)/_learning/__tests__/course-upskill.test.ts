import { expect, it } from 'vitest';
import { COURSE_ID, launchedCourse, myCourse } from '../../../../test/learning';
import { changed, ITEMS, outline } from '../../../../test/outline';
import type { MyItem } from '../../../_api/my-outline';
import { upskillOf } from '../course-upskill';

const titles = (items: readonly { title: string }[]) => items.map(({ title }) => title);

it('puts each item of a course under its type, in order, with where it opens', () => {
  const mixed = changed(outline(), (item) => {
    if (item.id === ITEMS.pricing) {
      return { ...item, kind: 'coach' } as MyItem;
    }
    return item.id === ITEMS.game ? ({ ...item, kind: 'roleplay' } as MyItem) : item;
  });
  const upskill = upskillOf(myCourse(), mixed);
  expect(titles(upskill.courses)).toEqual(['Welcome', 'Price objections']);
  expect(titles(upskill.coaches)).toEqual(['Our pricing page']);
  expect(titles(upskill.roleplays)).toEqual(['Pricing game']);
  expect(upskill.assessments).toEqual([]);
  expect(upskill.courses[0]).toMatchObject({ text: 'Web page · Completed', action: 'Open' });
  expect(upskill.courses[1]).toMatchObject({
    text: 'Video · 12 min',
    href: `/courses/${COURSE_ID}/items/${ITEMS.objections}`,
  });
});

it('lists a course that was never divided as its one item', () => {
  const { courses, coaches } = upskillOf(launchedCourse('coach', { state: 'in_progress' }), null);
  expect(courses).toEqual([]);
  expect(coaches).toMatchObject([
    { title: 'Giving feedback', href: `/courses/${COURSE_ID}`, action: 'Continue' },
  ]);
});
