import { describe, expect, it } from 'vitest';
import { LearnerCompletion } from '../attempt.js';
import { CourseContent, CourseContentInput, CourseKind } from '../content.js';

const COACH = { kind: 'coach', url: 'https://coach.example.test/', targetId: 'coach-profile-7' };
const ROLEPLAY = { kind: 'roleplay', url: 'https://roleplay.example.test/', targetId: 'agent-42' };

describe('a coach or roleplay course', () => {
  it.each(['coach', 'roleplay'])('has %s as a course kind', (kind) => {
    expect(CourseKind.parse(kind)).toBe(kind);
  });

  it.each([COACH, ROLEPLAY])('is read with its server address and target id: $kind', (content) => {
    expect(CourseContent.parse(content)).toEqual(content);
  });

  it.each([
    ['no target id', { ...COACH, targetId: undefined }],
    ['an empty target id', { ...ROLEPLAY, targetId: '' }],
  ])('is not read with %s', (_, content) => {
    expect(CourseContent.safeParse(content).success).toBe(false);
  });

  it('is completed by the result its server reports', () => {
    expect(LearnerCompletion.parse({ rule: 'on_result' })).toEqual({ rule: 'on_result' });
  });

  // Authors get these kinds with their admin screen; until then no request can create one.
  it.each([COACH, ROLEPLAY])('cannot be authored through the API yet: $kind', (content) => {
    expect(CourseContentInput.safeParse(content).success).toBe(false);
  });
});

describe('the kinds from before', () => {
  it.each([
    { kind: 'link', url: 'https://example.test/a', completionRule: 'on_open' },
    {
      kind: 'video',
      url: 'https://example.test/v',
      file: null,
      durationSeconds: 60,
      completionPercent: 90,
    },
  ])('are read as before: $kind', (content) => {
    expect(CourseContent.parse(content)).toEqual(content);
  });
});
