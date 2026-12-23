import { describe, expect, it } from 'vitest';
import AnalyticsLoading from '../../analytics/loading';
import SkillLoading from '../../skills/[skillId]/loading';
import { loadingOf } from '../loading-of';

describe('what a page shows while it loads', () => {
  it('is the shape it names, with the coach, who is always there', () => {
    expect(loadingOf('courses')().props).toEqual({ screen: 'courses', hasCoach: true });
  });

  it.each([
    { page: 'Analytics', Page: AnalyticsLoading, shape: 'analytics' },
    { page: 'a skill', Page: SkillLoading, shape: 'upskill' },
  ])('is the real page of $page, not a card that says it is not connected', ({ Page, shape }) => {
    expect(Page().props).toMatchObject({ screen: shape });
  });
});
