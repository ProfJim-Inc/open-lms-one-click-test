import 'server-only';
import {
  AiProviderBody,
  AiProviderId,
  type AiCheckResult,
  type AiProviderSettings,
} from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ApiFailure, ApiResult } from '../../../../../_api/admin-call';
import {
  checkAiProvider,
  chooseAiProvider,
  removeAiProvider,
  saveAiProvider,
} from '../../../../../_api/ai-provider';

const AI_PATH = '/admin/settings/ai';

export type AiField = 'key' | 'model' | 'endpoint';
export type AiProviderFailure =
  /** The fields to put right. */
  | { kind: 'invalid'; fields: AiField[] }
  /** Signed out, or may no longer do this. */
  | { kind: 'refused' }
  /** Something changed since the page was opened. */
  | { kind: 'stale' }
  | { kind: 'failed' };
export type AiProviderAnswer =
  | { kind: 'saved'; settings: AiProviderSettings }
  | { kind: 'checked'; result: AiCheckResult['result'] }
  | AiProviderFailure;

const Input = z.discriminatedUnion('do', [
  z.strictObject({ do: z.literal('save'), provider: AiProviderId, body: AiProviderBody }),
  z.strictObject({ do: z.literal('check'), provider: AiProviderId, body: AiProviderBody }),
  z.strictObject({ do: z.enum(['use', 'remove']), provider: AiProviderId }),
]);
export type AiProviderAction = z.input<typeof Input>;
type Change = Exclude<z.output<typeof Input>, { do: 'check' }>;

const FIELDS: readonly AiField[] = ['key', 'model', 'endpoint'];
const fieldsIn = (paths: readonly string[]): AiField[] =>
  FIELDS.filter((field) => paths.includes(`body.${field}`));

function failureOf(failure: ApiFailure): AiProviderFailure {
  switch (failure.kind) {
    case 'invalid':
      return { kind: 'invalid', fields: fieldsIn(failure.paths) };
    case 'signed_out':
    case 'account':
    case 'forbidden':
      return { kind: 'refused' };
    case 'not_found':
    case 'conflict':
      return { kind: 'stale' };
    default:
      return { kind: 'failed' };
  }
}

function change(input: Change): Promise<ApiResult<AiProviderSettings>> {
  if (input.do === 'save') {
    return saveAiProvider(input.provider, input.body);
  }
  return input.do === 'use' ? chooseAiProvider(input.provider) : removeAiProvider(input.provider);
}

/** Runs one action of the AI provider section. The input is read as untrusted. */
export async function runAiProvider(raw: unknown): Promise<AiProviderAnswer> {
  const input = Input.safeParse(raw);
  if (!input.success) {
    return {
      kind: 'invalid',
      fields: fieldsIn(input.error.issues.map(({ path }) => path.join('.'))),
    };
  }
  const { data } = input;
  if (data.do === 'check') {
    const checked = await checkAiProvider(data.provider, data.body);
    return checked.ok ? { kind: 'checked', result: checked.data.result } : failureOf(checked);
  }
  const saved = await change(data);
  if (!saved.ok) {
    return failureOf(saved);
  }
  revalidatePath(AI_PATH);
  return { kind: 'saved', settings: saved.data };
}
