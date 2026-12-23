import type { SaveModulesBody } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import type { CourseModules } from '../../../../../_api/course-shape';
import type { ModulesAnswer } from '../../_actions/modules';
import { editOf, withChange, type Edit } from '../edit';
import { saveEdit } from '../save-edit';

const COURSE = '22222222-2222-4222-8222-222222222201';
const page = (id: string) => ({
  id,
  title: id,
  description: null,
  content: {
    kind: 'link',
    url: `https://learn.example.org/${id}`,
    completionRule: 'on_confirm',
  } as const,
  started: false,
});
const modules = (revision: number, title: string, ...items: string[]): CourseModules => ({
  courseId: COURSE,
  revision,
  canChange: true,
  modules: [{ id: 'm1', title, items: items.map(page) }],
});
const said = (stored: CourseModules): ModulesAnswer => ({ kind: 'modules', modules: stored });
const CHANGED: ModulesAnswer = { kind: 'modules_changed' };
const LOST: ModulesAnswer = { kind: 'unreachable' };

const mine = (): Edit =>
  withChange(editOf(modules(4, 'The basics', 'a')), {
    do: 'rename_module',
    key: 'm1',
    title: 'Mine',
  });

/** Saves against an API that gives these answers, in order, and tells what it was asked. */
async function saving(edit: Edit, answers: { save?: ModulesAnswer[]; read?: ModulesAnswer[] }) {
  const calls: string[] = [];
  const next = (list: ModulesAnswer[] = []): Promise<ModulesAnswer> => {
    const answer = list.shift();
    return answer ? Promise.resolve(answer) : Promise.reject(new Error('no answer left'));
  };
  const end = await saveEdit({
    courseId: COURSE,
    edit,
    onSend: () => calls.push('marked'),
    save: (_, { revision }: SaveModulesBody) => {
      calls.push(`save ${revision}`);
      return next(answers.save);
    },
    read: () => {
      calls.push('read');
      return next(answers.read);
    },
  });
  return { end, calls };
}

describe('saving the modules', () => {
  it('sends them once, with the version they started from', async () => {
    const { end, calls } = await saving(mine(), { save: [said(modules(5, 'Mine', 'a'))] });
    expect(end.kind).toBe('saved');
    expect(calls).toEqual(['marked', 'save 4']);
  });

  it('brings in what someone else saved, and leaves the next save to the person', async () => {
    const { end, calls } = await saving(mine(), {
      save: [CHANGED],
      read: [said(modules(5, 'The basics', 'a', 'b'))],
    });
    expect(calls).toEqual(['marked', 'save 4', 'read']);
    expect(end).toMatchObject({
      kind: 'merged',
      edit: { revision: 5, draft: [{ title: 'Mine', items: [{ id: 'a' }, { id: 'b' }] }] },
    });
  });

  it('saves again by itself when their change makes no difference here', async () => {
    const { end, calls } = await saving(mine(), {
      save: [CHANGED, said(modules(7, 'Mine', 'a'))],
      read: [said(modules(6, 'The basics', 'a'))],
    });
    expect(end.kind).toBe('saved');
    expect(calls).toEqual(['marked', 'save 4', 'read', 'marked', 'save 6']);
  });

  it('looks first when the last answer was lost, and does not save twice', async () => {
    const first = await saving(mine(), { save: [LOST] });
    expect(first.end).toMatchObject({ kind: 'refused', failure: LOST });
    const again = first.end.kind === 'refused' ? first.end.edit : mine();
    const { end, calls } = await saving(again, { read: [said(modules(5, 'Mine', 'a'))] });
    expect(end.kind).toBe('saved');
    expect(calls).toEqual(['read']);
  });

  it('sends it again when the lost one never arrived', async () => {
    const first = await saving(mine(), { save: [LOST] });
    const again = first.end.kind === 'refused' ? first.end.edit : mine();
    const { end, calls } = await saving(again, {
      read: [said(modules(4, 'The basics', 'a'))],
      save: [said(modules(5, 'Mine', 'a'))],
    });
    expect(end.kind).toBe('saved');
    expect(calls).toEqual(['read', 'marked', 'save 4']);
  });

  it('says why it was refused, with everything still there', async () => {
    const { end } = await saving(mine(), { save: [{ kind: 'conflict' }] });
    expect(end).toEqual({ kind: 'refused', edit: mine(), failure: { kind: 'conflict' } });
  });

  it('counts a call that broke as one without an answer', async () => {
    const { end } = await saving(mine(), {});
    expect(end).toMatchObject({ kind: 'refused', failure: LOST, edit: { sent: [{ since: [] }] } });
  });

  it('never saves over what they changed without a word, not even when it looks the same', async () => {
    const { end } = await saving(mine(), {
      save: [CHANGED],
      read: [said(modules(5, 'Theirs', 'a'))],
    });
    expect(end).toMatchObject({
      kind: 'merged',
      clashes: { shown: ['Mine'] },
      edit: { revision: 5 },
    });
  });

  it('knows a try that arrived while the next one was on its way', async () => {
    const first = await saving(mine(), { save: [LOST] });
    const again = first.end.kind === 'refused' ? first.end.edit : mine();
    const { end, calls } = await saving(again, {
      read: [said(modules(4, 'The basics', 'a')), said(modules(5, 'Mine', 'a'))],
      save: [CHANGED],
    });
    expect(end.kind).toBe('saved');
    expect(calls).toEqual(['read', 'marked', 'save 4', 'read']);
  });
});
