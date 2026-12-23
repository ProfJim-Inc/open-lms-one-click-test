import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aPage } from '../../../../../../test/modules';
import { navigation, resetNavigation } from '../../../../../../test/next-navigation';
import { renderInTheme } from '../../../../../../test/render';
import { addToolCourseAction } from '../../_actions/actions';
import type { SaveResult } from '../../_actions/change';
import { EMPTY_FORM } from '../../_form/course-form';
import { FIELD_ERRORS } from '../../_form/form-copy';
import { NEW_EDIT } from '../../_modules/edit';
import { keepCourse, readKeptCourse, type KeptCourse } from '../../_new/kept-course';
import { TOOL_COPY } from '../tool-copy';
import { ToolCourseScreen, type ToolCourseScreenProps } from '../ToolCourseScreen';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../_actions/actions', () => ({ addToolCourseAction: vi.fn() }));

const COACH = { id: '3f0a6f52-8a43-4c1c-9d0f-5d8c1b0f7a11', name: 'Practice coach' };
const STUDIO = { id: '3f0a6f52-8a43-4c1c-9d0f-5d8c1b0f7a12', name: 'Roleplay studio' };
const COURSE_ID = '22222222-2222-4222-8222-222222222201';
const OWNER = 'the person typing';

const show = (changes: Partial<ToolCourseScreenProps> = {}) =>
  renderInTheme(
    <ToolCourseScreen
      view={{ kind: 'list', tools: [COACH, STUDIO] }}
      asked={null}
      isFromNew={false}
      owner={OWNER}
      {...changes}
    />,
  );
const actor = userEvent.setup();
const nameField = () => screen.getByRole<HTMLInputElement>('textbox', { name: /^Course name/ });
const toolField = () => screen.getByRole('combobox', { name: 'Outside tool' });
const choose = async (name: string) => {
  await actor.click(toolField());
  await actor.click(screen.getByRole('option', { name }));
};
const save = () => actor.click(screen.getByRole('button', { name: 'Save as draft' }));

const kept = (changes: Partial<KeptCourse> = {}) =>
  keepCourse(OWNER, {
    step: 'content',
    values: { ...EMPTY_FORM, title: 'Hard talks', description: 'Practise them.' },
    edit: NEW_EDIT,
    ...changes,
  });

beforeEach(() => {
  window.sessionStorage.clear();
  resetNavigation('/admin/courses/new/tool');
  vi.mocked(addToolCourseAction).mockReset();
  vi.mocked(addToolCourseAction).mockResolvedValue({ kind: 'saved', id: COURSE_ID });
});
afterEach(cleanup);

describe('a course from an outside tool', () => {
  it('is saved with the chosen tool, and its page says it is a draft', async () => {
    show();
    await actor.type(nameField(), 'Hard talks');
    await choose('Roleplay studio');
    await save();
    expect(addToolCourseAction).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Hard talks' }),
      STUDIO.id,
    );
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith(`/admin/courses/${COURSE_ID}?added=1`),
    );
  });

  it('starts with the tool it was opened for, or the only one there is', () => {
    show({ asked: STUDIO.id });
    expect(toolField().textContent).toContain('Roleplay studio');
    cleanup();
    show({ view: { kind: 'list', tools: [COACH] } });
    expect(toolField().textContent).toContain('Practice coach');
    cleanup();
    show();
    expect(toolField().textContent).toContain(TOOL_COPY.chooseTool);
    expect(screen.queryByText(TOOL_COPY.toolRefused)).toBeNull();
  });

  it('says that the tool it was opened for is gone, and takes no other in its place', async () => {
    show({ asked: 'a tool that is gone', view: { kind: 'list', tools: [COACH] } });
    expect(toolField().textContent).toContain(TOOL_COPY.chooseTool);
    expect(screen.getByText(TOOL_COPY.toolRefused)).toBeTruthy();
    await choose('Practice coach');
    expect(screen.queryByText(TOOL_COPY.toolRefused)).toBeNull();
  });

  it('asks for the name and the tool, and sends nothing without both', async () => {
    show();
    await save();
    expect(screen.getByText(FIELD_ERRORS.titleNeeded)).toBeTruthy();
    expect(screen.getByText(TOOL_COPY.toolNeeded)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(nameField()));
    await actor.type(nameField(), 'Hard talks');
    await save();
    expect(document.activeElement).toBe(toolField());
    expect(addToolCourseAction).not.toHaveBeenCalled();
  });

  it('says when the tool is gone, and keeps what was typed', async () => {
    vi.mocked(addToolCourseAction).mockResolvedValue({ kind: 'conflict' });
    show({ asked: COACH.id });
    await actor.type(nameField(), 'Hard talks');
    await save();
    expect(await screen.findByText(TOOL_COPY.toolRefused)).toBeTruthy();
    expect(nameField().value).toBe('Hard talks');
    await choose('Roleplay studio');
    expect(screen.queryByText(TOOL_COPY.toolRefused)).toBeNull();
  });

  it.each([
    ['no answer came', { kind: 'unreachable' } as const],
    ['the answer was broken', { kind: 'failed', requestId: 'req-8' } as const],
  ])('says where to look for the draft before saving again when %s', async (_, result) => {
    vi.mocked(addToolCourseAction).mockResolvedValue(result);
    show({ asked: COACH.id });
    await actor.type(nameField(), 'Hard talks');
    await save();
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(TOOL_COPY.lookFirst),
    );
    expect(nameField().value).toBe('Hard talks');
  });

  it('says who adds a tool when there is none, or why the list is not there', () => {
    show({ view: { kind: 'list', tools: [] } });
    expect(screen.getByText(TOOL_COPY.noneBody)).toBeTruthy();
    cleanup();
    show({ view: { kind: 'problem', problem: { kind: 'error', requestId: 'req-7' } } });
    expect(screen.getByText('req-7')).toBeTruthy();
  });
});

describe('opened from a new course', () => {
  it('brings the name and details along, and leaves nothing behind once it is saved', async () => {
    kept();
    show({ isFromNew: true, asked: COACH.id });
    expect(nameField().value).toBe('Hard talks');
    const back = screen.getByRole('link', { name: 'Cancel' });
    expect(back.getAttribute('href')).toBe('/admin/courses/new?step=content');
    await save();
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(readKeptCourse(OWNER)).toBeNull();
  });

  it('keeps a new course that was changed while this one was being saved', async () => {
    let answer: (result: SaveResult) => void = () => undefined;
    vi.mocked(addToolCourseAction).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    kept();
    show({ isFromNew: true, asked: COACH.id });
    await save();
    kept({ values: { ...EMPTY_FORM, title: 'Something newer' } });
    answer({ kind: 'saved', id: COURSE_ID });
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(readKeptCourse(OWNER)?.values.title).toBe('Something newer');
  });

  it.each([
    ['has something in it', { edit: withItem() }],
    ['is saved in part', { courseId: COURSE_ID }],
    ['may be saved', { sent: { title: 'Hard talks', at: 1 } }],
  ])('leaves a new course alone that %s', async (_, changes) => {
    kept(changes);
    show({ isFromNew: true, asked: COACH.id });
    expect(nameField().value).toBe('');
    await actor.type(nameField(), 'Another');
    await save();
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(readKeptCourse(OWNER)?.values.title).toBe('Hard talks');
  });

  it('does not bring them along from Settings', () => {
    kept();
    show({ asked: COACH.id });
    expect(nameField().value).toBe('');
  });
});

function withItem(): KeptCourse['edit'] {
  const [first] = NEW_EDIT.draft;
  const content = aPage('A page');
  const item = { key: 'new-2', id: null, title: 'A page', description: null, content };
  return { ...NEW_EDIT, draft: [{ ...first!, items: [{ ...item, started: false }] }] };
}
