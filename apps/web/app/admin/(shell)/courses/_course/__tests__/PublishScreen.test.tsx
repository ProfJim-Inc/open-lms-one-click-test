import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aCourse, COURSE_ID } from '../../../../../../test/courses';
import { anItem, moduleId, theModules } from '../../../../../../test/modules';
import { renderInTheme } from '../../../../../../test/render';
import { publishCourseAction } from '../../_actions/actions';
import { PublishScreen, type PublishScreenProps } from '../PublishScreen';

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/' }));
vi.mock('../../_actions/actions', () => ({ publishCourseAction: vi.fn() }));
const wait = vi.hoisted(() => ({ ms: 0 }));
vi.mock('../../../../_ui/double-tap', () => ({
  get DOUBLE_TAP_MS() {
    return wait.ms;
  },
}));

const PATH = `/admin/courses/${COURSE_ID}`;
const divided = aCourse({
  content: null,
  published: false,
  moduleCounts: { modules: 2, items: 2 },
});
const show = (changes: Partial<PublishScreenProps> = {}) =>
  renderInTheme(
    <PublishScreen
      course={divided}
      content={{ kind: 'modules', modules: theModules() }}
      failed={false}
      {...changes}
    />,
  );
const button = (name: string | RegExp) => screen.queryByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.click(button(name) as HTMLElement);

beforeEach(() => {
  vi.mocked(publishCourseAction).mockReset();
  router.push.mockReset();
  wait.ms = 0;
});
afterEach(cleanup);

describe('the last step of a saved draft', () => {
  it('shows what learners get, and publishes it', async () => {
    vi.mocked(publishCourseAction).mockResolvedValue({ kind: 'done', state: 'published' });
    show();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Preview and publish');
    expect(screen.getByRole('region', { name: 'Curriculum' })).toBeTruthy();
    press(/^Publish/);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`${PATH}/published`));
    expect(publishCourseAction).toHaveBeenCalledWith(COURSE_ID, true);
  });

  it('does not let the second half of a double tap publish it', async () => {
    vi.mocked(publishCourseAction).mockResolvedValue({ kind: 'done', state: 'published' });
    wait.ms = 60_000;
    show();
    press(/^Publish/);
    press(/^Save/);
    expect(publishCourseAction).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('region', { name: 'Curriculum' }));
    press(/^Publish/);
    await waitFor(() => expect(publishCourseAction).toHaveBeenCalledWith(COURSE_ID, true));
  });

  it('can be left as a draft', () => {
    show();
    press(/^Save/);
    expect(router.push).toHaveBeenCalledWith(`${PATH}?added=1`);
    expect(publishCourseAction).not.toHaveBeenCalled();
  });

  it('goes back to the content', () => {
    show();
    press('Back');
    expect(router.push).toHaveBeenCalledWith(`${PATH}/content`);
  });

  it('says why when the LMS refuses', async () => {
    vi.mocked(publishCourseAction).mockResolvedValue({ kind: 'forbidden' });
    show();
    press(/^Publish/);
    await waitFor(() => expect(screen.getAllByRole('alert')[0]?.textContent).not.toBe(''));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('says that a new course was saved when publishing it failed', () => {
    show({ failed: true });
    expect(screen.getByText(/saved as a draft, but it could not be published/)).toBeTruthy();
    expect(button(/^Publish/)).toBeTruthy();
  });

  it('is not published while a video has no length', () => {
    const video = {
      kind: 'video',
      url: 'https://media.example.org/a.mp4',
      file: null,
      durationSeconds: null,
      completionPercent: 90,
    } as const;
    const items = [anItem(1, 'A clip', { content: video })];
    const modules = theModules({ modules: [{ id: moduleId(1), title: 'One', items }] });
    show({ content: { kind: 'modules', modules } });
    expect(button(/^Publish/)).toBeNull();
    expect(button(/^Save/)).toBeTruthy();
  });
});
