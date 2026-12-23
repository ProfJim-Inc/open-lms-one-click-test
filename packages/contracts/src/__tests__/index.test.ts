import { describe, expect, it } from 'vitest';
import { CourseSummary } from '../index.js';

describe('CourseSummary', () => {
  it('rejects an empty title', () => {
    const r = CourseSummary.safeParse({
      id: '00000000-0000-4000-8000-000000000000',
      title: '',
      published: false,
    });
    expect(r.success).toBe(false);
  });
});
