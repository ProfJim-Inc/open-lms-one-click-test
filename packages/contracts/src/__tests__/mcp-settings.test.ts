import { describe, expect, it } from 'vitest';
import { McpSettings, UpdateMcpSettings } from '../index.js';

const input = { enabled: true, claude: false, chatgpt: true, version: 0 };
describe('MCP organization settings', () => {
  it('accepts preferences and a concurrency version', () => {
    expect(UpdateMcpSettings.parse(input)).toEqual(input);
    expect(McpSettings.parse({ ...input, serverEnabled: false, url: null }).url).toBeNull();
  });
  it.each([
    { enabled: 'false' },
    { version: -1 },
    { version: 1.5 },
    { claude: null },
    { chatgpt: undefined },
    { serverEnabled: true },
    { organisationId: 'other' },
    { url: 'https://invalid.example' },
  ])('rejects invalid or server-owned fields %j', (patch) => {
    expect(UpdateMcpSettings.safeParse({ ...input, ...patch }).success).toBe(false);
  });
});
