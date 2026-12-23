import type { Course } from '../../../../../_api/course-shape';
import { describe, expect, it } from 'vitest';
import {
  aCoach,
  aCourse,
  anOtherCourse,
  anUploadedVideo,
  aPackageCourse,
  aRoleplay,
  aToolCourse,
  aVideo,
} from '../../../../../../test/courses';
import { theModules } from '../../../../../../test/modules';
import { draftOf } from '../../_modules/draft';
import { curriculumOf, curriculumOfModules } from '../course-modules';

const itemOf = (course: Course) => curriculumOf(course)[0]?.items[0];

describe('what a course is made of', () => {
  it('is one part, not a numbered module, as a course holds one item', () => {
    expect(curriculumOf(aCourse())).toEqual([
      {
        key: 'course',
        title: null,
        items: [
          {
            key: 'content',
            kind: 'link',
            name: 'learn.example.org/price',
            about: 'Done when the learner says they have finished',
            href: 'https://learn.example.org/price',
          },
        ],
      },
    ]);
    expect(curriculumOf(aCourse({ content: null }))).toEqual([]);
  });

  it('says how long a video is, or that nobody said yet', () => {
    expect(itemOf(aVideo())?.about).toBe('12 min 34 s. Done when 90% of it has been watched');
    const content = {
      kind: 'video' as const,
      url: 'https://m.example.org/a',
      file: null,
      durationSeconds: null,
      completionPercent: 90,
    };
    expect(itemOf(aVideo({ content }))?.about).toMatch(/^Length not given yet/);
  });

  it('names the file of an uploaded video, which has no address to open', () => {
    expect(itemOf(anUploadedVideo())).toEqual({
      key: 'content',
      kind: 'video',
      name: 'renewal-call.mp4',
      about: '12 min 34 s. Done when 90% of it has been watched',
    });
  });

  it.each([
    ['scorm', 'SCORM package'],
    ['cmi5', 'cmi5 package'],
  ] as const)('has nothing to open for a package (%s)', (kind, name) => {
    expect(itemOf(aPackageCourse(kind))).toEqual({
      key: 'content',
      kind,
      name,
      about: 'Done when the content reports that the learner has finished',
    });
  });

  it('has a neutral line for a type it does not know', () => {
    expect(itemOf(anOtherCourse())).toEqual({
      key: 'content',
      kind: 'other',
      name: 'Another type',
      about: 'Something this page has no details for',
    });
  });

  it('says a coach or a roleplay is done when it sends back a result', () => {
    expect(itemOf(aCoach())?.about).toBe('Done when the coach sends back a result');
    expect(itemOf(aRoleplay())?.about).toBe('Done when the roleplay sends back a result');
  });

  it('gives the address of an outside tool as text, as it only works from a launch', () => {
    expect(itemOf(aToolCourse())).toEqual({
      key: 'content',
      kind: 'lti',
      name: 'tool.example.org/launch',
      about: 'Done when the tool sends back a result',
    });
  });

  it('never makes a link of an address that is not a web address', () => {
    const content = {
      kind: 'link' as const,
      url: 'javascript:alert(1)',
      completionRule: 'on_open' as const,
    };
    expect(itemOf(aCourse({ content }))?.href).toBeUndefined();
  });
});

describe('what a course of modules is made of', () => {
  it('is each module with its items, by the names they were given', () => {
    const [basics, practice] = curriculumOfModules(draftOf(theModules()));
    expect(basics?.title).toBe('The basics');
    expect(basics?.items.map(({ name, description }) => [name, description])).toEqual([
      ['Why price comes up', 'A short read.'],
      ['Data safety', undefined],
    ]);
    expect(basics?.items.map(({ href }) => href)).toEqual([
      'https://learn.example.org/1',
      undefined,
    ]);
    expect(practice).toMatchObject({ title: 'Practice', items: [] });
  });
});
