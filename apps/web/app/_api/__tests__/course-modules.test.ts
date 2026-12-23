// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COURSE_ID } from '../../../test/courses';
import { theModules } from '../../../test/modules';
import { fetchModules, saveModules } from '../course-modules';

const SESSION = { token: 'abc.def', baseUrl: 'http://api.test' };
const answers = (status: number, body: unknown) => {
  const call = vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));
  vi.stubGlobal('fetch', call);
  return call;
};
const refusal = (code: string) => ({ error: { code, message: 'x', requestId: 'req-1' } });
afterEach(() => vi.unstubAllGlobals());

describe('the modules of a course', () => {
  it('keeps an item of a type this build does not know', async () => {
    const [first] = theModules().modules;
    const items = [{ ...first?.items[0], content: { kind: 'assessment', questions: 3 } }];
    answers(200, theModules({ modules: [{ ...first, items }] as never }));
    const result = await fetchModules(COURSE_ID, SESSION);
    expect(result.ok && result.data.modules[0]?.items[0]?.content).toEqual({ kind: 'other' });
  });

  it('are saved all at once, with the revision they started from', async () => {
    const call = answers(200, theModules({ revision: 5 }));
    const body = { revision: 4, modules: [] };
    expect(await saveModules(COURSE_ID, body, SESSION)).toMatchObject({ ok: true });
    const [address, init] = call.mock.calls[0] ?? [];
    expect(String(address)).toBe(`http://api.test/courses/${COURSE_ID}/modules`);
    expect(init?.method).toBe('PUT');
    expect(JSON.parse(String(init?.body))).toEqual(body);
  });

  it('says where an item is that the library no longer offers', async () => {
    const path = 'modules.0.items.2.libraryItemId';
    const { error } = refusal('library_item_unavailable');
    answers(409, { error: { ...error, details: [{ path, message: 'x' }] } });
    const result = await saveModules(COURSE_ID, { revision: 4, modules: [] }, SESSION);
    expect(result).toEqual({ ok: false, kind: 'not_in_library', path });
  });

  it.each([
    ['modules_changed', 'modules_changed'],
    ['conflict', 'conflict'],
  ])('tells %s from the other refusals', async (code, kind) => {
    answers(409, refusal(code));
    const result = await saveModules(COURSE_ID, { revision: 4, modules: [] }, SESSION);
    expect(result).toMatchObject({ ok: false, kind });
  });
});
