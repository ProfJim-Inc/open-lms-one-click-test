// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  anLtiTool,
  aPastedTool,
  aTool,
  PASTED_KEY,
  TOOL_ID,
} from '../../../../../../../test/outside-tools';
import { addTool, changeTool, removeTool, testTool } from '../tools';

const api = vi.hoisted(() => ({
  createLtiTool: vi.fn(),
  changeLtiTool: vi.fn(),
  removeLtiTool: vi.fn(),
  testLtiTool: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock('../../../../../../_api/lti-tools', () => api);
vi.mock('next/cache', () => ({ revalidatePath: api.revalidatePath }));

const PAGE = '/admin/settings/outside-tools';
const INPUT = {
  name: 'Practice coach',
  loginUrl: 'https://tool.example.org/login',
  redirectUris: ['https://tool.example.org/launch'],
  targetLinkUri: 'https://tool.example.org/launch',
  key: { kind: 'public_key', key: PASTED_KEY },
};
const ok = <T>(data: T) => ({ ok: true, data });
const no = (kind: string, more: object = {}) => ({ ok: false, kind, ...more });
const refused = (reason: string, requestId: string | null = null) => ({
  kind: 'refused',
  reason,
  requestId,
});
const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  info.mockClear();
});

describe('adding a tool', () => {
  it('gives the tool back with our addresses, and without the key that was pasted', async () => {
    api.createLtiTool.mockResolvedValue(ok(aPastedTool()));
    const result = await addTool(INPUT);
    expect(result).toEqual({ kind: 'added', tool: aTool({ keyUrl: null }) });
    expect(JSON.stringify(result)).not.toContain(PASTED_KEY);
    expect(api.createLtiTool).toHaveBeenCalledWith({ ...INPUT, custom: {}, allowedFields: [] });
    expect(api.revalidatePath).toHaveBeenCalledWith(PAGE);
  });

  it('logs the id only', async () => {
    api.createLtiTool.mockResolvedValue(ok(anLtiTool()));
    await addTool(INPUT);
    const logged = JSON.stringify(info.mock.calls);
    expect(logged).toContain(TOOL_ID);
    expect(logged).not.toContain('Practice coach');
  });

  it('names the fields the API refused', async () => {
    api.createLtiTool.mockResolvedValue(no('invalid', { paths: ['loginUrl', 'key.key'] }));
    expect(await addTool(INPUT)).toEqual({ kind: 'invalid', fields: ['loginUrl', 'keyText'] });
    api.createLtiTool.mockResolvedValue(no('invalid', { paths: ['body'] }));
    expect(await addTool(INPUT)).toEqual(refused('failed'));
  });

  it('asks the API for nothing when the input is not a tool', async () => {
    expect(await addTool({ name: 'x' })).toEqual(refused('failed'));
    expect(api.createLtiTool).not.toHaveBeenCalled();
  });
});

describe('changing a tool', () => {
  it('sends the change', async () => {
    api.changeLtiTool.mockResolvedValue(ok(anLtiTool()));
    expect(await changeTool(TOOL_ID, { allowedFields: ['name'] })).toEqual({ kind: 'changed' });
    expect(api.changeLtiTool).toHaveBeenCalledWith(TOOL_ID, { allowedFields: ['name'] });
    expect(api.revalidatePath).toHaveBeenCalledWith(PAGE);
  });

  it.each([
    ['../me', { name: 'x' }],
    [TOOL_ID, {}],
    [TOOL_ID, { owner: 'x' }],
  ])('asks the API for nothing about %s with %j', async (id, input) => {
    expect(await changeTool(id, input)).toEqual(refused('failed'));
    expect(api.changeLtiTool).not.toHaveBeenCalled();
  });
});

describe('removing a tool', () => {
  it('removes it', async () => {
    api.removeLtiTool.mockResolvedValue(ok(null));
    expect(await removeTool(TOOL_ID)).toEqual({ kind: 'removed' });
    expect(api.revalidatePath).toHaveBeenCalledWith(PAGE);
  });

  it.each([
    ['conflict', {}, refused('in_use')],
    ['forbidden', {}, refused('not_allowed')],
    ['not_found', {}, refused('gone')],
    ['signed_out', {}, refused('signed_out')],
    ['unavailable', { reason: 'network' }, refused('unreachable')],
    ['unavailable', { reason: 'auth' }, refused('failed')],
    ['unreadable', { requestId: null }, refused('unreachable')],
    ['error', { requestId: 'req-7' }, refused('failed', 'req-7')],
  ])('turns %s %j into what to say', async (kind, more, result) => {
    api.removeLtiTool.mockResolvedValue(no(kind, more));
    expect(await removeTool(TOOL_ID)).toEqual(result);
    expect(api.revalidatePath).not.toHaveBeenCalled();
  });
});

describe('testing a tool', () => {
  it('gives what was found and changes nothing', async () => {
    const check = { login: 'answers', key: 'usable' };
    api.testLtiTool.mockResolvedValue(ok(check));
    expect(await testTool(TOOL_ID)).toEqual({ kind: 'tested', check });
    expect(api.revalidatePath).not.toHaveBeenCalled();
  });

  it('says when it was tested too often', async () => {
    api.testLtiTool.mockResolvedValue(no('too_many'));
    expect(await testTool(TOOL_ID)).toEqual(refused('too_many'));
    expect(await testTool('../me')).toEqual(refused('failed'));
  });
});
