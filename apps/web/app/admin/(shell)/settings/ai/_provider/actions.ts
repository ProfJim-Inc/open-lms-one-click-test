'use server';

import { runAiProvider, type AiProviderAction, type AiProviderAnswer } from './change';

// A server action, so Next.js checks that a call comes from this site before it runs. The
// argument is typed for the screen only: it is read again as untrusted input.
export async function aiProviderAction(input: AiProviderAction): Promise<AiProviderAnswer> {
  return runAiProvider(input);
}
