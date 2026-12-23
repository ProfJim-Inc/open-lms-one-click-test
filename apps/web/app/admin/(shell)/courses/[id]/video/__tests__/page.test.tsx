import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  aCoach,
  aCourse,
  anOtherCourse,
  anUploadedVideo,
  aPackageCourse,
  aRoleplay,
  aToolCourse,
  COURSE_ID,
} from '../../../../../../../test/courses';
import { signedInAs } from '../../../../../../../test/me';
import { renderInTheme } from '../../../../../../../test/render';
import { loadMe } from '../../../../../../_api/me';
import { listVideoUploads } from '../../../../../../_api/video-uploads';
import { loadCourseView } from '../../../_course/load';
import { UPLOAD_COPY } from '../../../_upload/upload-copy';
import VideoPage from '../page';

// The real redirect throws too: nothing after it is drawn.
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => `/admin/courses/${COURSE_ID}/video`,
}));
vi.mock('../../../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../../../../_api/video-uploads', () => ({ listVideoUploads: vi.fn() }));
vi.mock('../../../_course/load', () => ({ loadCourseView: vi.fn() }));

const open = (course = aCourse()) => {
  vi.mocked(loadCourseView).mockResolvedValue({ kind: 'course', course });
  return VideoPage({ params: Promise.resolve({ id: COURSE_ID }) });
};

beforeEach(() => {
  vi.mocked(loadMe).mockReset().mockResolvedValue(signedInAs('admin'));
  vi.mocked(listVideoUploads)
    .mockReset()
    .mockResolvedValue({ ok: true, data: { items: [] } });
});
afterEach(cleanup);

describe('the page that uploads a video', () => {
  it.each([
    ['nothing in it', aCourse({ content: null }), UPLOAD_COPY.upload],
    ['a link', aCourse(), UPLOAD_COPY.upload],
    ['a video', anUploadedVideo(), UPLOAD_COPY.replace],
  ])('opens for a course with %s', async (_has, course, title) => {
    renderInTheme(await open(course));
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy();
  });

  it.each([
    ['coach', aCoach()],
    ['roleplay', aRoleplay()],
    ['outside tool', aToolCourse()],
    ['SCORM package', aPackageCourse('scorm')],
    ['cmi5 package', aPackageCourse('cmi5')],
    ['type it does not know', anOtherCourse()],
  ])('goes back to the course for a %s', async (_kind, course) => {
    await expect(open(course)).rejects.toThrow(new Error(`REDIRECT /admin/courses/${COURSE_ID}`));
    expect(listVideoUploads).not.toHaveBeenCalled();
  });

  it('goes to the modules of a course that has them', async () => {
    const course = aCourse({ content: null, moduleCounts: { modules: 1, items: 0 } });
    await expect(open(course)).rejects.toThrow(
      new Error(`REDIRECT /admin/courses/${COURSE_ID}/content`),
    );
    expect(listVideoUploads).not.toHaveBeenCalled();
  });
});
