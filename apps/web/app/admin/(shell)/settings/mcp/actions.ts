'use server';
import { McpSettings, UpdateMcpSettings } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { callAdminApi } from '../../../../_api/admin-call';

export type SaveResult =
  { kind: 'saved'; settings: McpSettings } | { kind: 'conflict' | 'refused' | 'failed' };
export async function saveMcp(input: unknown): Promise<SaveResult> {
  const parsed = UpdateMcpSettings.safeParse(input);
  if (!parsed.success) {
    return { kind: 'failed' };
  }
  const result = await callAdminApi({
    path: '/admin/mcp',
    method: 'PATCH',
    body: parsed.data,
    shape: McpSettings,
  });
  if (result.ok) {
    revalidatePath('/admin/settings/mcp');
    return { kind: 'saved', settings: result.data };
  }
  switch (result.kind) {
    case 'conflict':
      return { kind: 'conflict' };
    case 'forbidden':
    case 'account':
    case 'signed_out':
      return { kind: 'refused' };
    default:
      return { kind: 'failed' };
  }
}
