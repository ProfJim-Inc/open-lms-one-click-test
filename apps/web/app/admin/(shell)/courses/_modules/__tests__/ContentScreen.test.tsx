import type { SaveModulesBody } from '@open-lms/contracts';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CourseModules } from '../../../../../_api/course-shape';
import { anAddedPackage, COURSE_ID } from '../../../../../../test/courses';
import { anItem, itemId, moduleId, savedModules, theModules } from '../../../../../../test/modules';
import { renderInTheme } from '../../../../../../test/render';
import { readModulesAction, saveModulesAction } from '../../_actions/actions';
import type { ModulesAnswer } from '../../_actions/modules';
import { NEW_COPY, STEP_NAME } from '../../_new/new-copy';
import { lookAt } from '../../_package/look';
import { PACKAGE_COPY as P } from '../../_package/package-copy';
import { sendPackage } from '../../_package/send';
import { CONTENT_COPY as C, mergedText } from '../content-copy';
import { ContentScreen, type ContentScreenProps } from '../ContentScreen';
import { EDITOR_COPY as E } from '../editor-copy';

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock('../../_library/pick/actions', () => ({
  findItemsAction: () => Promise.resolve({ kind: 'found', items: [], next: null }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/' }));
vi.mock('../../_package/look', () => ({ lookAt: vi.fn() }));
vi.mock('../../_package/send', () => ({ sendPackage: vi.fn() }));
vi.mock('../../_actions/actions', () => ({
  readModulesAction: vi.fn(),
  saveModulesAction: vi.fn(),
}));

const COURSE = { id: COURSE_ID, title: 'Price talk', published: true };
const show = (changes: Partial<ContentScreenProps> = {}) =>
  renderInTheme(
    <ContentScreen
      course={COURSE}
      owner="the person changing"
      view={{ kind: 'modules', modules: theModules() }}
      {...changes}
    />,
  );
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => userEvent.click(button(name));
const field = (place = 1) =>
  screen.getByRole('textbox', { name: E.moduleName(place) }) as HTMLInputElement;
const rename = (title: string) => fireEvent.change(field(), { target: { value: title } });
const sent = () =>
  vi.mocked(saveModulesAction).mock.calls.map(([, body]) => body as SaveModulesBody);
const PAGE = `/admin/courses/${COURSE_ID}`;

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  vi.mocked(saveModulesAction).mockImplementation((_, body) =>
    Promise.resolve({ kind: 'modules', modules: savedModules(body as SaveModulesBody) }),
  );
});
afterEach(cleanup);

describe('changing what a course is made of', () => {
  it('saves with the revision it started from, then goes to the course', async () => {
    show();
    expect(button(C.save)).toHaveProperty('disabled', true);
    rename('Before you start');
    await press(C.save);
    expect(sent()).toHaveLength(1);
    expect(sent()[0]).toMatchObject({ revision: 4 });
    expect(sent()[0]?.modules[0]).toMatchObject({ id: moduleId(1), title: 'Before you start' });
    expect(router.push).toHaveBeenCalledWith(`${PAGE}?changed=1`);
  });

  it('keeps both sides when someone else saved first, and saves on the next try', async () => {
    const theirs = theModules({ revision: 7 });
    theirs.modules[1] = { id: moduleId(2), title: 'Role plays', items: [] };
    vi.mocked(saveModulesAction).mockResolvedValueOnce({ kind: 'modules_changed' });
    vi.mocked(readModulesAction).mockResolvedValue({ kind: 'modules', modules: theirs });
    show();
    rename('Before you start');
    await press(C.save);
    expect(screen.getByRole('alert').textContent).toBe(mergedText({ shown: [], gone: [] }));
    expect([field(1).value, field(2).value]).toEqual(['Before you start', 'Role plays']);
    expect(router.push).not.toHaveBeenCalled();
    await press(C.save);
    expect(sent()[1]).toMatchObject({ revision: 7 });
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('names what both changed', async () => {
    const theirs = theModules({ revision: 7 });
    theirs.modules[0] = { ...theirs.modules[0]!, title: 'Theirs' };
    vi.mocked(saveModulesAction).mockResolvedValueOnce({ kind: 'modules_changed' });
    vi.mocked(readModulesAction).mockResolvedValue({ kind: 'modules', modules: theirs });
    show();
    rename('Before you start');
    await press(C.save);
    expect(screen.getByRole('alert').textContent).toBe(
      mergedText({ shown: ['Before you start'], gone: [] }),
    );
    expect(field().value).toBe('Before you start');
  });

  it('does not pull back whoever left while it was being saved', async () => {
    let answer: (result: ModulesAnswer) => void = () => undefined;
    vi.mocked(saveModulesAction).mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    show();
    rename('Before you start');
    await press(C.save);
    fireEvent.click(screen.getByRole('link', { name: C.cancel }));
    expect(screen.getByText(C.leaveSavingTitle)).toBeTruthy();
    await press(C.leave);
    await act(async () => answer({ kind: 'modules', modules: theModules() }));
    expect(router.push).toHaveBeenCalledExactlyOnceWith(PAGE);
  });

  it('tells whoever left during a save about the others on the way back', async () => {
    let answer: (result: ModulesAnswer) => void = () => undefined;
    vi.mocked(saveModulesAction).mockResolvedValueOnce({ kind: 'modules_changed' });
    vi.mocked(readModulesAction).mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const theirs = theModules({ revision: 7 });
    theirs.modules[0] = { ...theirs.modules[0]!, title: 'Theirs' };
    show();
    rename('Before you start');
    await press(C.save);
    fireEvent.click(screen.getByRole('link', { name: C.cancel }));
    await press(C.leave);
    cleanup();
    await act(async () => answer({ kind: 'modules', modules: theirs }));
    show({ view: { kind: 'modules', modules: theirs } });
    expect(screen.getByRole('alert').textContent).toMatch(/Someone else changed this course/);
    expect(field().value).toBe('Before you start');
  });

  it('says why it was not saved and keeps what was changed', async () => {
    vi.mocked(saveModulesAction).mockResolvedValueOnce({ kind: 'signed_out' });
    show();
    rename('Before you start');
    await press(C.save);
    expect(screen.getByRole('alert').textContent).toMatch(/Your session has ended/);
    expect(field().value).toBe('Before you start');
  });

  it('is put back after a reload, and can be undone', async () => {
    show();
    rename('Before you start');
    cleanup();
    show();
    expect(field().value).toBe('Before you start');
    expect(screen.getByText(C.restored)).toBeTruthy();
    await press(C.undo);
    expect(field().value).toBe('The basics');
    expect(document.activeElement?.textContent).toBe(C.title);
    cleanup();
    show();
    expect(screen.queryByText(C.restored)).toBeNull();
  });

  it('is not shown to the next person in the same tab', () => {
    show();
    rename('Before you start');
    cleanup();
    show({ owner: 'the next person' });
    expect(field().value).toBe('The basics');
  });

  it('asks before a link leaves with changes, and forgets them when told to', async () => {
    show();
    rename('Before you start');
    fireEvent.click(screen.getByRole('link', { name: C.cancel }));
    await press(C.leave);
    expect(router.push).toHaveBeenCalledWith(PAGE);
    cleanup();
    show();
    expect(field().value).toBe('The basics');
  });
});

describe('the content of a draft', () => {
  const DRAFT = { ...COURSE, published: false };

  it('is the second step of making it, and goes on to the preview', async () => {
    show({ course: DRAFT });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(STEP_NAME.content);
    await press(NEW_COPY.toPreview);
    expect(saveModulesAction).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith(`${PAGE}/publish`);
  });

  it('goes back to the details, and offers to cancel once something is changed', async () => {
    show({ course: DRAFT });
    await press(NEW_COPY.back);
    expect(router.push).toHaveBeenCalledWith(`${PAGE}/edit`);
    rename('Before you start');
    expect(screen.queryByRole('button', { name: NEW_COPY.back })).toBeNull();
    expect(screen.getByRole('link', { name: C.cancel })).toBeTruthy();
  });

  it('is saved before the preview when it was changed', async () => {
    show({ course: DRAFT });
    rename('Before you start');
    await press(NEW_COPY.toPreview);
    expect(sent()).toHaveLength(1);
    expect(router.push).toHaveBeenCalledExactlyOnceWith(`${PAGE}/publish`);
  });
});

describe('uploading a package into a module', () => {
  const zip = new File(['zip'], 'height.zip', { type: 'application/zip' });
  const chooseFile = () =>
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [zip] } });
  const choosePackage = async (module: string) => {
    await press(E.addItemTo(module));
    await userEvent.click(screen.getByRole('tab', { name: E.fromNew }));
    await userEvent.click(screen.getByRole('radio', { name: E.package }));
    chooseFile();
  };
  const added = anAddedPackage();
  const NEW = anItem(9, added.title, { content: { kind: 'scorm' } });
  /** The course once the package is the last item of its second module. */
  const withPackage = (revision: number): CourseModules => {
    const [first, second] = theModules().modules;
    return theModules({ revision, modules: [first!, { ...second!, items: [NEW] }] });
  };

  const arrivesIn = (course: CourseModules) =>
    vi.mocked(sendPackage).mockResolvedValue({
      ok: true,
      added,
      stored: { itemId: NEW.id, course },
    });

  beforeEach(() => {
    vi.mocked(lookAt).mockResolvedValue({ ok: true, kind: 'scorm' });
    arrivesIn(withPackage(5));
  });

  it('sends it at once when nothing is changed, and shows the new item', async () => {
    show();
    await choosePackage('Practice');
    await screen.findByRole('heading', { name: P.doneTitle });
    expect(saveModulesAction).not.toHaveBeenCalled();
    const place = { kind: 'module', id: moduleId(2) };
    expect(vi.mocked(sendPackage).mock.calls[0]?.[0]).toMatchObject({ place, kind: 'scorm' });
    await press(E.done);
    expect(button(E.itemActions(added.title))).toBe(document.activeElement);
    expect(router.push).not.toHaveBeenCalled();
    rename('Before you start');
    await press(C.save);
    expect(sent()[0]).toMatchObject({ revision: 5 });
  });

  it('saves first, as the module may not be there yet', async () => {
    const made = { id: moduleId(101), title: 'Untitled', items: [NEW] };
    arrivesIn(theModules({ revision: 6, modules: [...theModules().modules, made] }));
    show();
    await press(E.newModule);
    await choosePackage('Untitled');
    await screen.findByRole('heading', { name: P.doneTitle });
    expect(sent()[0]?.modules).toHaveLength(3);
    const place = { kind: 'module', id: moduleId(101) };
    expect(vi.mocked(sendPackage).mock.calls[0]?.[0]).toMatchObject({ place });
  });

  it('gives a course from before its first module, also when nothing is changed', async () => {
    const [first] = theModules().modules;
    const modules = theModules({
      modules: [{ id: COURSE_ID, title: null, items: first?.items.slice(0, 1) ?? [] }],
    });
    const divided = { id: COURSE_ID, title: 'Untitled', items: [NEW] };
    arrivesIn(theModules({ revision: 6, modules: [divided] }));
    show({ view: { kind: 'modules', modules } });
    await choosePackage('Untitled');
    await screen.findByRole('heading', { name: P.doneTitle });
    expect(sent()[0]?.modules[0]).toMatchObject({ id: COURSE_ID, title: 'Untitled' });
  });

  it('closes and says why when what was changed could not be saved', async () => {
    vi.mocked(saveModulesAction).mockResolvedValue({ kind: 'forbidden' });
    show();
    rename('Before you start');
    await choosePackage('Practice');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('alert').textContent).toMatch(/no longer change this course/);
    expect(sendPackage).not.toHaveBeenCalled();
    expect(field().value).toBe('Before you start');
  });

  it('shows the item when it arrived without an answer', async () => {
    vi.mocked(sendPackage).mockImplementation(({ file }, onSent) => {
      onSent(file.size);
      return Promise.resolve({ ok: false, code: 'unreachable', problems: [] });
    });
    vi.mocked(readModulesAction).mockResolvedValue({ kind: 'modules', modules: withPackage(5) });
    show();
    await choosePackage('Practice');
    await screen.findByRole('heading', { name: P.refused('height.zip') });
    await press(E.cancel);
    expect(button(E.itemActions(added.title))).toBeTruthy();
  });

  it('puts another in the place of the one an item has', async () => {
    show();
    await press(E.itemActions('Data safety'));
    await userEvent.click(screen.getByRole('menuitem', { name: E.replace }));
    chooseFile();
    await screen.findByRole('heading', { name: P.doneTitle });
    const place = { kind: 'item', id: itemId(2) };
    expect(vi.mocked(sendPackage).mock.calls[0]?.[0]).toMatchObject({ place });
  });

  it('asks before the dialog closes on a package that is being sent', async () => {
    let signal: AbortSignal | undefined;
    vi.mocked(sendPackage).mockImplementation((_what, _onSent, stop) => {
      signal = stop;
      return new Promise(() => undefined);
    });
    show();
    await choosePackage('Practice');
    await screen.findByRole('progressbar');
    await userEvent.keyboard('{Escape}');
    expect(signal?.aborted).toBe(false);
    await press(P.close);
    expect(signal?.aborted).toBe(true);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});

describe('a course that cannot be changed here', () => {
  it('says that a course from before stays in one part once people have started it', () => {
    show({ view: { kind: 'modules', modules: theModules({ canChange: false }) } });
    expect(screen.getByText(C.fixedTitle)).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('says why it cannot be read', () => {
    const problem = { kind: 'error', requestId: 'req-3' } as const;
    show({ view: { kind: 'problem', problem } });
    expect(screen.getByText('req-3')).toBeTruthy();
  });
});
