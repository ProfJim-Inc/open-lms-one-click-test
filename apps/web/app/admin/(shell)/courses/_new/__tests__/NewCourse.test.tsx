import type { SaveModulesBody } from '@open-lms/contracts';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import { anAddedPackage } from '../../../../../../test/courses';
import { anItem, savedModules, theModules, moduleId } from '../../../../../../test/modules';
import {
  addCourseAction,
  changeCourseAction,
  findUnansweredAction,
  publishCourseAction,
  readModulesAction,
  saveModulesAction,
} from '../../_actions/actions';
import type { SaveResult } from '../../_actions/change';
import { defaultPictureOf } from '../../_cover/picture';
import { FIELD_ERRORS } from '../../_form/form-copy';
import { EDITOR_COPY } from '../../_modules/editor-copy';
import { lookAt } from '../../_package/look';
import { PACKAGE_COPY } from '../../_package/package-copy';
import { sendPackage } from '../../_package/send';
import { NEW_COPY } from '../new-copy';
import { NewCourse } from '../NewCourse';

const router = { push: vi.fn() };
const moved = new Set<() => void>();
vi.mock('../../_library/pick/actions', () => ({
  findItemsAction: () => Promise.resolve({ kind: 'found', items: [], next: null }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () =>
    new URLSearchParams(
      useSyncExternalStore(
        (tell) => {
          moved.add(tell);
          return () => moved.delete(tell);
        },
        () => window.location.search,
      ),
    ),
}));
const wait = vi.hoisted(() => ({ ms: 0 }));
vi.mock('../../../../_ui/double-tap', () => ({
  get DOUBLE_TAP_MS() {
    return wait.ms;
  },
}));
vi.mock('../../_package/look', () => ({ lookAt: vi.fn() }));
vi.mock('../../_package/send', () => ({ sendPackage: vi.fn() }));
vi.mock('../../_actions/actions', () => ({
  addCourseAction: vi.fn(),
  changeCourseAction: vi.fn(),
  findUnansweredAction: vi.fn(),
  publishCourseAction: vi.fn(),
  readModulesAction: vi.fn(),
  saveModulesAction: vi.fn(),
}));

vi.mock('../../_cover/defaults', () => ({
  DEFAULT_PICTURES: ['/one.webp', '/two.webp', '/three.webp', '/four.webp', '/five.webp'],
}));

const ID = '22222222-2222-4222-8222-222222222201';
// Whose course it is. The wizard only tells one owner from another.
const ADMIN = 'the person typing';
const PAGE = 'https://learn.example.org/price-talk';
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const noButton = (name: string | RegExp) =>
  expect(screen.queryByRole('button', { name })).toBeNull();
const field = (name: string) => screen.getByRole('textbox', { name: new RegExp(`^${name}`) });
const fill = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const press = (name: string | RegExp) => userEvent.click(button(name));
const title = () => screen.getByRole('heading', { level: 1 }).textContent;

const go = { push: window.history.pushState, replace: window.history.replaceState };

/** Next.js tells the page about these two; here the test does. */
function tellThePage(): void {
  const told =
    (move: typeof go.push): typeof go.push =>
    (...args) => {
      move.apply(window.history, args);
      moved.forEach((tell) => tell());
    };
  window.history.pushState = told(go.push);
  window.history.replaceState = told(go.replace);
}

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  wait.ms = 0;
  tellThePage();
  go.replace.call(window.history, null, '', '/admin/courses/new');
  vi.mocked(lookAt).mockResolvedValue({ ok: true, kind: 'scorm' });
  vi.mocked(addCourseAction).mockResolvedValue({ kind: 'saved', id: ID });
  vi.mocked(changeCourseAction).mockResolvedValue({ kind: 'saved', id: ID });
  vi.mocked(findUnansweredAction).mockResolvedValue({ kind: 'found', id: null });
  vi.mocked(publishCourseAction).mockResolvedValue({ kind: 'done', state: 'published' });
  vi.mocked(saveModulesAction).mockImplementation((_, body) =>
    Promise.resolve({ kind: 'modules', modules: savedModules(body as SaveModulesBody) }),
  );
});
afterEach(() => {
  cleanup();
  window.history.pushState = go.push;
  window.history.replaceState = go.replace;
});

async function toContent(hasTools = false): Promise<void> {
  renderInTheme(<NewCourse owner={ADMIN} hasTools={hasTools} />);
  fill('Course name', 'Price talk');
  await press(NEW_COPY.toContent);
}

const openDialog = async () => {
  await press(/^Add item to /);
  await userEvent.click(screen.getByRole('tab', { name: EDITOR_COPY.fromNew }));
};

async function addPage(address = PAGE): Promise<void> {
  await openDialog();
  fill('Address', address);
  await press(EDITOR_COPY.add);
  await press(EDITOR_COPY.done);
}
const saved = () => vi.mocked(saveModulesAction).mock.calls.map(([, body]) => body);

describe('the three steps of a new course', () => {
  it('needs a name before the next step, and says so on the field', async () => {
    renderInTheme(<NewCourse owner={ADMIN} />);
    expect(title()).toBe(NEW_COPY.detailsTitle);
    await press(NEW_COPY.toContent);
    expect(screen.getByText(FIELD_ERRORS.titleNeeded)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field('Course name')));
    await press('Preview and publish');
    expect(title()).toBe(NEW_COPY.detailsTitle);
  });

  it('moves focus to the next step and keeps what was typed on the way back', async () => {
    await toContent();
    expect(title()).toBe('Content');
    expect(document.activeElement?.textContent).toBe('Content');
    expect(window.location.search).toBe('?step=content');
    await press(NEW_COPY.back);
    expect((field('Course name') as HTMLInputElement).value).toBe('Price talk');
  });

  it('starts at the first step when a reload lost what was typed', () => {
    go.replace.call(window.history, null, '', '/admin/courses/new?step=preview');
    renderInTheme(<NewCourse owner={ADMIN} />);
    expect(title()).toBe(NEW_COPY.detailsTitle);
    expect(window.location.search).toBe('');
  });

  it('follows the browser back to the step before', async () => {
    await toContent();
    act(() => {
      go.replace.call(window.history, null, '', '/admin/courses/new');
      moved.forEach((tell) => tell());
    });
    expect(title()).toBe(NEW_COPY.detailsTitle);
  });

  it('does not let the second half of a double tap skip a step', async () => {
    wait.ms = 60_000;
    await toContent();
    await press(NEW_COPY.toPreview);
    expect(title()).toBe('Content');
    await addPage();
    await press(NEW_COPY.toPreview);
    expect(title()).toBe('Preview and publish');
  });

  it('asks before leaving loses what was typed', async () => {
    renderInTheme(<NewCourse owner={ADMIN} />);
    fill('Course name', 'Price talk');
    await press(NEW_COPY.cancel);
    expect(router.push).not.toHaveBeenCalled();
    await press(NEW_COPY.leave);
    expect(router.push).toHaveBeenCalledWith('/admin/courses');
  });

  it('leaves at once when nothing was typed', async () => {
    renderInTheme(<NewCourse owner={ADMIN} />);
    await press(NEW_COPY.cancel);
    expect(router.push).toHaveBeenCalledWith('/admin/courses');
  });

  const choosePackage = async () => {
    await openDialog();
    await userEvent.click(screen.getByRole('radio', { name: EDITOR_COPY.package }));
    const file = new File(['zip'], 'height.zip', { type: 'application/zip' });
    const picker = document.querySelector('input[type="file"]')!;
    fireEvent.change(picker, { target: { files: [file] } });
  };

  it('saves a draft for a package, and goes on with the same course after it', async () => {
    const added = anAddedPackage();
    const item = anItem(9, added.title, { content: { kind: 'scorm' } });
    const module = { id: moduleId(101), title: 'Untitled', items: [item] };
    const course = theModules({ courseId: ID, revision: 2, modules: [module] });
    vi.mocked(sendPackage).mockResolvedValue({
      ok: true,
      added,
      stored: { itemId: item.id, course },
    });
    await toContent();
    await choosePackage();
    await screen.findByRole('heading', { name: PACKAGE_COPY.doneTitle });
    expect(vi.mocked(addCourseAction).mock.calls[0]?.[0]).toMatchObject({ url: '' });
    const place = { kind: 'module', id: moduleId(101) };
    expect(vi.mocked(sendPackage).mock.calls[0]?.[0]).toMatchObject({ courseId: ID, place });
    await press(EDITOR_COPY.done);
    expect(button(EDITOR_COPY.itemActions(added.title))).toBeTruthy();
    await press(NEW_COPY.toPreview);
    await press(NEW_COPY.publish.full);
    await waitFor(() => expect(publishCourseAction).toHaveBeenCalledWith(ID, true));
    expect(addCourseAction).toHaveBeenCalledTimes(1);
    expect(saveModulesAction).toHaveBeenCalledTimes(1);
  });

  it('stays, and says so, when the draft for a package could not be saved', async () => {
    vi.mocked(addCourseAction).mockResolvedValue({ kind: 'forbidden' });
    await toContent();
    await choosePackage();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await screen.findByRole('alert')).textContent).toMatch(/no longer add courses/);
    expect(sendPackage).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('the preview of a new course', () => {
  it('draws the picture the saved course will have in the list: the default one of its name', async () => {
    await toContent();
    await press(NEW_COPY.toPreview);
    const details = screen.getByRole('group', { name: 'Course details' });
    expect(details.querySelector('img')?.getAttribute('src')).toBe(defaultPictureOf('Price talk'));
  });
});

describe('saving a new course', () => {
  it('creates it, publishes it and goes to the page that says it is live', async () => {
    await toContent();
    await addPage();
    await press(NEW_COPY.toPreview);
    const details = within(screen.getByRole('group', { name: 'Course details' }));
    expect(details.getByRole('heading', { name: 'Price talk' })).toBeTruthy();
    const curriculum = within(screen.getByRole('region', { name: 'Curriculum' }));
    expect(curriculum.getByText('learn.example.org/price-talk')).toBeTruthy();
    await press(/^Publish/);
    expect(addCourseAction).toHaveBeenCalledWith(expect.objectContaining({ title: 'Price talk' }));
    const content = { kind: 'link', url: PAGE, completionRule: 'on_confirm' };
    const item = { title: 'learn.example.org/price-talk', description: null, content };
    expect(saved()).toEqual([{ revision: 0, modules: [{ title: 'Untitled', items: [item] }] }]);
    expect(publishCourseAction).toHaveBeenCalledWith(ID, true);
    expect(router.push).toHaveBeenCalledWith(`/admin/courses/${ID}/published`);
  });

  it('can be saved as a draft with nothing in it, but not published', async () => {
    await toContent();
    await press(NEW_COPY.toPreview);
    expect(screen.getByText(NEW_COPY.needsContent)).toBeTruthy();
    noButton(/^Publish/);
    await press(/^Save/);
    expect(saveModulesAction).not.toHaveBeenCalled();
    expect(publishCourseAction).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith(`/admin/courses/${ID}?added=1`);
  });

  it('asks for the length of a video before it can be published', async () => {
    await toContent();
    await openDialog();
    await userEvent.click(screen.getByRole('radio', { name: 'A video' }));
    fill('Address', 'https://media.example.org/a.mp4');
    await press(EDITOR_COPY.add);
    await press(EDITOR_COPY.done);
    await press(NEW_COPY.toPreview);
    expect(screen.getByText(NEW_COPY.needsLength)).toBeTruthy();
    noButton(/^Publish/);
  });

  it('leads to the draft when publishing fails, so nothing is created twice', async () => {
    vi.mocked(publishCourseAction).mockResolvedValue({ kind: 'unreachable' });
    await toContent();
    await addPage();
    await press(NEW_COPY.toPreview);
    await press(/^Publish/);
    expect(router.push).toHaveBeenCalledWith(`/admin/courses/${ID}/publish?kept=1`);
    await press(/^Publish/);
    expect(addCourseAction).toHaveBeenCalledTimes(1);
  });

  it('says why it was not saved, and can be tried again', async () => {
    vi.mocked(addCourseAction).mockResolvedValueOnce({ kind: 'forbidden' });
    await toContent();
    await press(NEW_COPY.toPreview);
    await press(/^Save/);
    expect(screen.getByRole('alert').textContent).toMatch(/You can no longer add courses/);
    await press(/^Save/);
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('warns that the course may be there already when no answer came', async () => {
    vi.mocked(addCourseAction).mockResolvedValueOnce({ kind: 'unreachable' });
    await toContent();
    await press(NEW_COPY.toPreview);
    await press(/^Save/);
    expect(screen.getByRole('alert').textContent).toMatch(/may already be in your list/);
    expect(screen.getByRole('link', { name: NEW_COPY.openCourses })).toHaveProperty(
      'target',
      '_blank',
    );
    await press(NEW_COPY.editDetails);
    fill('Course name', 'Price talk two');
    await press(NEW_COPY.toContent);
    await press(NEW_COPY.toPreview);
    expect(screen.getByRole('alert').textContent).toBe('');
  });

  it('goes on with the same course when only what is in it was not saved', async () => {
    vi.mocked(saveModulesAction).mockResolvedValueOnce({ kind: 'unreachable' });
    vi.mocked(readModulesAction).mockResolvedValue({
      kind: 'modules',
      modules: theModules({ revision: 0, modules: [] }),
    });
    await toContent();
    await addPage();
    await press(NEW_COPY.toPreview);
    await press(/^Save/);
    expect(screen.getByRole('alert').textContent).toMatch(/saved as a draft, but maybe not/);
    await press(/^Save/);
    expect(addCourseAction).toHaveBeenCalledTimes(1);
    expect(changeCourseAction).toHaveBeenCalledTimes(1);
    expect(saved()).toHaveLength(2);
    expect(router.push).toHaveBeenCalledExactlyOnceWith(`/admin/courses/${ID}?added=1`);
  });

  it('finds the course a lost answer was about, and makes no second one', async () => {
    vi.mocked(addCourseAction).mockResolvedValueOnce({ kind: 'unreachable' });
    vi.mocked(findUnansweredAction).mockResolvedValue({ kind: 'found', id: ID });
    await toContent();
    await press(NEW_COPY.toPreview);
    await press(/^Save/);
    await press(/^Save/);
    expect(findUnansweredAction).toHaveBeenCalledExactlyOnceWith('Price talk', expect.any(Number));
    expect(addCourseAction).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledExactlyOnceWith(`/admin/courses/${ID}?added=1`);
  });

  it('stays where it is while it is being saved', async () => {
    vi.mocked(addCourseAction).mockReturnValue(new Promise(() => undefined));
    await toContent();
    await press(NEW_COPY.toPreview);
    await press(/^Save/);
    await press(NEW_COPY.editDetails);
    expect(title()).toBe('Preview and publish');
  });

  it('goes back to the name when the server refuses it', async () => {
    vi.mocked(addCourseAction).mockResolvedValue({
      kind: 'invalid',
      errors: { title: FIELD_ERRORS.title },
    });
    await toContent();
    await press(NEW_COPY.toPreview);
    await press(/^Save/);
    expect(title()).toBe(NEW_COPY.detailsTitle);
    expect(screen.getByText(FIELD_ERRORS.title)).toBeTruthy();
  });
});

describe('an error on the name', () => {
  const refused = async (): Promise<void> => {
    renderInTheme(<NewCourse owner={ADMIN} />);
    await press(NEW_COPY.toContent);
    expect(screen.getByText(FIELD_ERRORS.titleNeeded)).toBeTruthy();
  };

  it('goes as soon as the name is one', async () => {
    await refused();
    fill('Course name', 'P');
    expect(screen.queryByText(FIELD_ERRORS.titleNeeded)).toBeNull();
    expect(field('Course name').getAttribute('aria-invalid')).not.toBe('true');
  });

  it('stays while what is typed is still not a name', async () => {
    await refused();
    fill('Course name', '   ');
    expect(screen.getByText(FIELD_ERRORS.titleNeeded)).toBeTruthy();
    expect(field('Course name').getAttribute('aria-invalid')).toBe('true');
  });

  it('stays while another field is typed in', async () => {
    await refused();
    fill('Description', 'How to talk about price.');
    expect(screen.getByText(FIELD_ERRORS.titleNeeded)).toBeTruthy();
  });

  it('from the server goes once the name is changed', async () => {
    vi.mocked(addCourseAction).mockResolvedValue({
      kind: 'invalid',
      errors: { title: FIELD_ERRORS.title },
    });
    await toContent();
    await press(NEW_COPY.toPreview);
    await press(/^Save/);
    expect(screen.getByText(FIELD_ERRORS.title)).toBeTruthy();
    fill('Course name', 'Price talk two');
    expect(screen.queryByText(FIELD_ERRORS.title)).toBeNull();
  });
});

describe('a new course that was left unfinished', () => {
  const notice = () => screen.queryByText(NEW_COPY.restored);
  /** A menu link, the browser's Back or a reload: the page goes, and is opened again. */
  const leaveAndReturn = (as = ADMIN): void => {
    cleanup();
    go.replace.call(window.history, null, '', '/admin/courses/new');
    renderInTheme(<NewCourse owner={as} />);
  };

  it('says nothing about it on a first visit', () => {
    renderInTheme(<NewCourse owner={ADMIN} />);
    expect(notice()).toBeNull();
  });

  it('is back as it was typed, and says so politely', async () => {
    renderInTheme(<NewCourse owner={ADMIN} />);
    fill('Course name', 'Price talk');
    fill('Description', 'How to talk about price.');
    leaveAndReturn();
    expect((field('Course name') as HTMLInputElement).value).toBe('Price talk');
    expect((field('Description') as HTMLTextAreaElement).value).toBe('How to talk about price.');
    expect(screen.getByText(NEW_COPY.restored).closest('[role="status"]')).not.toBeNull();
  });

  it('is not shown to the next person who signs in in the same tab, nor kept for the first', async () => {
    await toContent();
    leaveAndReturn('the next person');
    expect(title()).toBe(NEW_COPY.detailsTitle);
    expect((field('Course name') as HTMLInputElement).value).toBe('');
    expect(notice()).toBeNull();
    leaveAndReturn();
    expect(notice()).toBeNull();
    expect((field('Course name') as HTMLInputElement).value).toBe('');
  });

  it('is back on the step it was left on, with its item', async () => {
    await toContent();
    await addPage();
    leaveAndReturn();
    expect(title()).toBe('Content');
    expect(screen.getByText('learn.example.org/price-talk')).toBeTruthy();
    expect(notice()).not.toBeNull();
    await press(NEW_COPY.toPreview);
    expect(notice()).toBeNull();
  });

  it('starts again from an empty form, with focus on the heading', async () => {
    await toContent();
    leaveAndReturn();
    await press(NEW_COPY.startAgain);
    expect(title()).toBe(NEW_COPY.detailsTitle);
    expect((field('Course name') as HTMLInputElement).value).toBe('');
    expect(notice()).toBeNull();
    expect(document.activeElement?.textContent).toBe(NEW_COPY.detailsTitle);
    leaveAndReturn();
    expect(notice()).toBeNull();
  });

  it('is not kept once the course is saved', async () => {
    await toContent();
    await press(NEW_COPY.toPreview);
    await press(/^Save/);
    expect(router.push).toHaveBeenCalledWith(`/admin/courses/${ID}?added=1`);
    leaveAndReturn();
    expect(notice()).toBeNull();
    expect((field('Course name') as HTMLInputElement).value).toBe('');
  });

  it('is not kept once the course is published', async () => {
    await toContent();
    await addPage();
    await press(NEW_COPY.toPreview);
    await press(/^Publish/);
    expect(router.push).toHaveBeenCalledWith(`/admin/courses/${ID}/published`);
    leaveAndReturn();
    expect(notice()).toBeNull();
  });

  it.each(['pending', 'unreachable', 'failed'] as const)(
    'warns after a reload when the save is %s',
    async (kind) => {
      if (kind === 'pending') {
        vi.mocked(addCourseAction).mockReturnValueOnce(new Promise<SaveResult>(() => undefined));
      } else {
        vi.mocked(addCourseAction).mockResolvedValueOnce(
          kind === 'failed' ? { kind, requestId: null } : { kind },
        );
      }
      await toContent();
      await press(NEW_COPY.toPreview);
      await press(/^Save/);
      leaveAndReturn();
      expect(title()).toBe('Preview and publish');
      expect(screen.getByText(/may already be in your list/)).toBeTruthy();
      expect(screen.getByRole('link', { name: 'View courses' }).getAttribute('href')).toBe(
        '/admin/courses',
      );
      await press(NEW_COPY.startAgain);
      expect(screen.queryByText(/may already be in your list/)).toBeNull();
    },
  );

  it.each(['conflict', 'forbidden', 'signed_out', 'invalid'] as const)(
    'keeps an ordinary draft after %s',
    async (kind) => {
      vi.mocked(addCourseAction).mockResolvedValueOnce(
        kind === 'invalid' ? { kind, errors: {} } : { kind },
      );
      await toContent();
      await press(NEW_COPY.toPreview);
      await press(/^Save/);
      leaveAndReturn();
      expect(notice()).not.toBeNull();
    },
  );

  it('cannot be started again while it is being saved', async () => {
    let answer: (result: SaveResult) => void = () => undefined;
    vi.mocked(addCourseAction).mockReturnValueOnce(
      new Promise<SaveResult>((done) => {
        answer = done;
      }),
    );
    await toContent();
    await press(NEW_COPY.toPreview);
    leaveAndReturn();
    const again = () => button(NEW_COPY.startAgain) as HTMLButtonElement;
    expect(again().disabled).toBe(false);
    await press(/^Save/);
    expect(again().disabled).toBe(true);
    answer({ kind: 'unreachable' });
    await waitFor(() => expect(again().disabled).toBe(false));
    expect(title()).toBe('Preview and publish');
  });

  it('is not kept after leaving with Cancel', async () => {
    renderInTheme(<NewCourse owner={ADMIN} />);
    fill('Course name', 'Price talk');
    await press(NEW_COPY.cancel);
    await press(NEW_COPY.leave);
    leaveAndReturn();
    expect(notice()).toBeNull();
    expect((field('Course name') as HTMLInputElement).value).toBe('');
  });
});

describe("the browser's own question before a reload or a closed tab", () => {
  const asked = (): boolean => {
    const leaving = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leaving);
    return leaving.defaultPrevented;
  };

  it('is asked while something is typed, and not before', () => {
    renderInTheme(<NewCourse owner={ADMIN} />);
    expect(asked()).toBe(false);
    fill('Course name', 'Price talk');
    expect(asked()).toBe(true);
  });

  it('is asked for a course that was put back, and not after starting again', async () => {
    renderInTheme(<NewCourse owner={ADMIN} />);
    fill('Course name', 'Price talk');
    cleanup();
    renderInTheme(<NewCourse owner={ADMIN} />);
    expect(asked()).toBe(true);
    await press(NEW_COPY.startAgain);
    expect(asked()).toBe(false);
  });
});

describe('a course that is one outside tool', () => {
  const link = () => screen.queryByRole('link', { name: 'Use an outside tool' });

  it('is offered under an empty course, when there is a tool', async () => {
    await toContent(true);
    expect(link()?.getAttribute('href')).toBe('/admin/courses/new/tool?from=new');
    await addPage();
    expect(link()).toBeNull();
  });

  it('is not offered when there is none', async () => {
    await toContent();
    expect(link()).toBeNull();
  });
});
