import { describe, expect, it } from 'vitest';
import { aCourse, aVideo } from '../../../../../../test/courses';
import { cardText } from '../../_copy/courses';
import { canPublish, coursePath, readableDate, stateOf, toCard, toReportCard } from '../model';

const video = aVideo().content;

describe('where a course stands', () => {
  it('is published whatever its content', () => {
    expect(stateOf(aCourse())).toBe('published');
  });

  it('can be published once its content can be opened', () => {
    const draft = aCourse({ published: false });
    expect(stateOf(draft)).toBe('ready');
    expect(canPublish(stateOf(draft))).toBe(true);
  });

  it('cannot be published as a video without its length', () => {
    const noLength = aVideo({
      published: false,
      content: video?.kind === 'video' ? { ...video, durationSeconds: null } : null,
    });
    expect(stateOf(noLength)).toBe('needs_length');
    expect(canPublish('needs_length')).toBe(false);
  });

  it('cannot be published with no content, as an old course', () => {
    expect(stateOf(aCourse({ published: false, content: null }))).toBe('no_content');
    expect(canPublish('no_content')).toBe(false);
    expect(canPublish('published')).toBe(false);
  });
});

describe('where a course of modules stands', () => {
  const divided = (items: number) =>
    aCourse({ published: false, content: null, moduleCounts: { modules: 2, items } });

  it('goes by how many items it has, where that is all that is known', () => {
    expect(stateOf(divided(3))).toBe('ready');
    expect(stateOf(divided(0))).toBe('no_content');
  });

  it('needs the length of each video, where its items are known', () => {
    const noLength =
      video?.kind === 'video' ? { ...video, durationSeconds: null } : { kind: 'other' as const };
    expect(stateOf(divided(2), [{ kind: 'scorm' }, noLength])).toBe('needs_length');
    expect(stateOf(divided(1), [{ kind: 'scorm' }])).toBe('ready');
  });

  it('says on its card how many modules it has', () => {
    expect(cardText(toCard(divided(3))).label).toBe('2 modules');
    expect(cardText(toCard(aCourse())).label).toBe('Web page');
  });
});

describe('a course card', () => {
  it('holds only what the list shows', () => {
    expect(toCard(aVideo({ updatedAt: '2026-11-02T23:30:00.000Z' }))).toEqual({
      id: aCourse().id,
      title: 'Renewal call practice',
      kind: 'video',
      state: 'published',
      changed: '2 Nov 2026',
      thumbnailUrl: null,
    });
  });

  it('keeps the address of the picture a course has of its own', () => {
    const thumbnailUrl = 'https://images.example.org/price.webp';
    expect(toCard(aCourse({ thumbnailUrl })).thumbnailUrl).toBe(thumbnailUrl);
  });

  it('has no picture of its own for a progress reader, who is not told of one', () => {
    const reported = { id: aCourse().id, title: 'T', published: true, learners: 0, completed: 0 };
    expect(toReportCard(reported).thumbnailUrl).toBeNull();
  });

  it('has no type for a course with no content', () => {
    expect(toCard(aCourse({ content: null, published: false }))).toMatchObject({
      kind: null,
      state: 'no_content',
    });
  });

  it('writes dates the same way everywhere', () => {
    expect(readableDate('2026-01-09T00:00:00.000Z')).toBe('9 Jan 2026');
  });

  it('keeps an id inside its own path', () => {
    expect(coursePath('a/b')).toBe('/admin/courses/a%2Fb');
  });
});
