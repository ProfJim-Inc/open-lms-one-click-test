import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { anUploadedVideo } from '../../../../../../test/courses';
import { renderInTheme } from '../../../../../../test/render';
import { changeCourseAction } from '../../_actions/actions';
import type { SaveResult } from '../../_actions/change';
import { CONTENT_COPY as LEAVE } from '../../_modules/content-copy';
import { EMPTY_FORM, rulesOf, valuesOf } from '../course-form';
import { CourseForm } from '../CourseForm';
import { FIELD_ERRORS } from '../form-copy';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/admin/courses/1/edit',
}));
vi.mock('../../_actions/actions', () => ({ changeCourseAction: vi.fn() }));

const ID = '22222222-2222-4222-8222-222222222201';
const field = (name: string) => screen.getByRole('textbox', { name: new RegExp(`^${name}`) });
const fill = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('changing a course', () => {
  const change = (published: boolean) =>
    renderInTheme(
      <CourseForm
        course={{ id: ID, title: 'Price talk' }}
        rules={{ needsLength: published }}
        initial={{
          ...EMPTY_FORM,
          title: 'Price talk',
          kind: 'video',
          url: 'https://m.example.org/a.mp4',
        }}
      />,
    );

  it('keeps a published video from losing its length', async () => {
    change(true);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText(FIELD_ERRORS.lengthNeeded)).toBeTruthy();
    expect(changeCourseAction).not.toHaveBeenCalled();
  });

  it('sends the name alone when only that changed, and goes back to the course', async () => {
    vi.mocked(changeCourseAction).mockResolvedValue({ kind: 'saved', id: ID });
    change(false);
    fill(field('Course name'), 'Price talks');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(changeCourseAction).toHaveBeenCalledWith(ID, {
      values: expect.objectContaining({ title: 'Price talks', kind: 'video' }) as unknown,
      rules: { needsLength: false, contentFixed: true },
    });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/admin/courses/${ID}?changed=1`));
  });

  it('asks for no length while an uploaded file stays, and for one once an address replaces it', async () => {
    vi.mocked(changeCourseAction).mockResolvedValue({ kind: 'saved', id: ID });
    const course = anUploadedVideo();
    const rules = rulesOf(course);
    const initial = valuesOf(course);
    renderInTheme(<CourseForm course={course} rules={rules} initial={initial} />);
    expect(screen.queryByRole('textbox', { name: 'Minutes' })).toBeNull();
    fill(field('Address'), 'https://m.example.org/b.mp4');
    expect(field('Minutes')).toBeTruthy();
    fill(field('Address'), '');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    const values = expect.objectContaining({ url: '', kind: 'video' }) as unknown;
    expect(changeCourseAction).toHaveBeenCalledWith(course.id, {
      values,
      rules: { ...rules, contentFixed: true },
    });
  });

  it('sends what the course opens when that changed', async () => {
    vi.mocked(changeCourseAction).mockResolvedValue({ kind: 'saved', id: ID });
    change(false);
    fill(field('Address'), 'https://m.example.org/b.mp4');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(changeCourseAction).toHaveBeenCalledWith(ID, {
      values: expect.objectContaining({ url: 'https://m.example.org/b.mp4' }) as unknown,
      rules: { needsLength: false },
    });
  });

  it('names what is wrong, goes to the first field, and sends nothing', async () => {
    change(false);
    fill(field('Course name'), ' ');
    fill(field('Address'), 'learn.example.org');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText(FIELD_ERRORS.titleNeeded)).toBeTruthy();
    expect(screen.getByText(FIELD_ERRORS.url)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field('Course name')));
    expect(changeCourseAction).not.toHaveBeenCalled();
  });

  it('warns about a video address a browser may refuse', () => {
    change(false);
    fill(field('Address'), 'http://media.example.org/a.mp4');
    expect(screen.getByText(/may refuse to play it here/)).toBeTruthy();
  });

  it('says why a change of type was refused', async () => {
    vi.mocked(changeCourseAction).mockResolvedValue({ kind: 'conflict' });
    change(false);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /type cannot change once people have started/,
    );
  });

  it('asks a course with a package for its name and description only', async () => {
    vi.mocked(changeCourseAction).mockResolvedValue({ kind: 'saved', id: ID });
    renderInTheme(
      <CourseForm
        course={{ id: ID, title: 'Data safety' }}
        rules={{ contentFixed: true, needsLength: true }}
        initial={{ ...EMPTY_FORM, title: 'Data safety' }}
      />,
    );
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    expect(screen.queryByRole('radio')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(changeCourseAction).toHaveBeenCalled();
  });
});

describe('leaving the form', () => {
  const PAGE = `/admin/courses/${ID}`;
  const show = () =>
    renderInTheme(
      <CourseForm
        course={{ id: ID, title: 'Price talk' }}
        rules={{ contentFixed: true }}
        initial={{ ...EMPTY_FORM, title: 'Price talk', description: 'How to talk about price.' }}
      />,
    );
  const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
  const cancel = () => screen.getByRole('link', { name: 'Cancel' });
  const question = () => screen.queryByRole('alertdialog');
  const asksOnReload = (): boolean => {
    const leaving = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leaving);
    return leaving.defaultPrevented;
  };
  const type = (value: string) => fill(field('Description'), value);
  // jsdom cannot follow a link, so one that is let through is stopped after the page saw it.
  const stop = (event: Event) =>
    (event.target as Element).closest('a') ? event.preventDefault() : undefined;
  beforeEach(() => window.addEventListener('click', stop));
  afterEach(() => window.removeEventListener('click', stop));

  it('asks nothing while nothing is typed, or once it is typed back', () => {
    show();
    fireEvent.click(cancel());
    expect(question()).toBeNull();
    expect(asksOnReload()).toBe(false);
    type('Something else');
    type('How to talk about price.');
    fireEvent.click(cancel());
    expect(question()).toBeNull();
    expect(asksOnReload()).toBe(false);
  });

  it.each(['Cancel', 'Courses'])('asks before %s loses what was typed', async (name) => {
    show();
    type('Something else');
    expect(asksOnReload()).toBe(true);
    const link = screen.getByRole('link', { name });
    fireEvent.click(link);
    expect(screen.getByRole('alertdialog', { name: LEAVE.leaveTitle })).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
    await press(LEAVE.leave);
    expect(router.push).toHaveBeenCalledExactlyOnceWith(link.getAttribute('href'));
  });

  it('goes back to the link and keeps the text when the answer is to stay', async () => {
    show();
    type('Something else');
    cancel().focus();
    fireEvent.click(cancel());
    await press(LEAVE.stay);
    await waitFor(() => expect(question()).toBeNull());
    expect(document.activeElement).toBe(cancel());
    expect((field('Description') as HTMLTextAreaElement).value).toBe('Something else');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('asks nothing once it is saved', async () => {
    vi.mocked(changeCourseAction).mockResolvedValue({ kind: 'saved', id: ID });
    show();
    type('Something else');
    await press('Save changes');
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`${PAGE}?changed=1`));
    expect(asksOnReload()).toBe(false);
    fireEvent.click(cancel());
    expect(question()).toBeNull();
  });

  it('still asks, with the text there, after a save that failed', async () => {
    vi.mocked(changeCourseAction).mockResolvedValue({ kind: 'unreachable' });
    show();
    type('Something else');
    await press('Save changes');
    await waitFor(() => expect(screen.getByRole('alert').textContent).not.toBe(''));
    expect((field('Description') as HTMLTextAreaElement).value).toBe('Something else');
    expect(asksOnReload()).toBe(true);
    fireEvent.click(cancel());
    expect(question()).toBeTruthy();
  });

  it('stays away when someone left while it was being saved', async () => {
    let answer: (result: SaveResult) => void = () => undefined;
    vi.mocked(changeCourseAction).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    show();
    type('Something else');
    await press('Save changes');
    fireEvent.click(screen.getByRole('link', { name: 'Courses' }));
    expect(screen.getByRole('alertdialog', { name: LEAVE.leaveSavingTitle })).toBeTruthy();
    await press(LEAVE.leave);
    await act(async () => answer({ kind: 'saved', id: ID }));
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/admin/courses');
  });
});
