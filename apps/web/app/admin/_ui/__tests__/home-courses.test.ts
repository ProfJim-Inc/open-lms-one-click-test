// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { HomeCourse } from '../../(shell)/courses/_list/load';
import { courseLine } from '../home-courses';

const VIDEO: Omit<HomeCourse, 'counts'> = {
  id: 'a',
  title: 'Price talk',
  kind: 'video',
  state: 'published',
  changed: '2 Nov 2026',
  thumbnailUrl: null,
};
const course = (counts: HomeCourse['counts'], state: HomeCourse['state'] = 'published') => {
  const line = courseLine({ ...VIDEO, state, counts });
  return { ...line, note: line.note?.replaceAll('\u00a0', ' ') };
};

describe('the line under a course on Home', () => {
  it.each([
    [412, 264, '412 learners • 64% done'],
    [1204, 1204, '1,204 learners • 100% done'],
    // Neither all nor nobody, so neither 100% nor 0%.
    [300, 299, '300 learners • 99% done'],
    [300, 1, '300 learners • 1% done'],
  ])('for %i learners of whom %i are done', (learners, completed, note) => {
    expect(course({ learners, completed })).toEqual({ note, progress: completed / learners });
  });

  it('draws no empty bar while nobody is done, but keeps its room', () => {
    expect(course({ learners: 1, completed: 0 })).toEqual({
      note: '1 learner • 0% done',
      progress: null,
    });
    expect(course({ learners: 0, completed: 0 })).toEqual({
      note: 'No learners yet',
      progress: null,
    });
  });

  it('breaks between the figures on a narrow card, not inside one', () => {
    const counts = { learners: 110, completed: 55 };
    const { note } = courseLine({ ...VIDEO, counts });
    expect(note?.split(' ')).toEqual(['110\u00a0learners', '•', '50%\u00a0done']);
  });

  // The card says Draft across from the course's type, as on the Courses page.
  it('says who does not see a draft, in place of how far they are', () => {
    const draft = (learners: number, completed: number) => course({ learners, completed }, 'ready');
    expect(draft(0, 0)).toEqual({ note: 'No learners yet', progress: null });
    expect(draft(2, 0)).toEqual({ note: 'Not visible to 2 learners', progress: null });
    expect(draft(2, 1)).toEqual({ note: 'Not visible to 1 of 2 learners', progress: null });
    expect(draft(2, 2)).toEqual({ note: '2 learners • 100% done', progress: 1 });
  });

  it('adds nothing when the numbers are not known', () => {
    expect(courseLine({ ...VIDEO, counts: null })).toEqual({});
  });
});
