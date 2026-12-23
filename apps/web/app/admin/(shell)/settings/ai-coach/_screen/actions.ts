'use server';

import { changeCoach, changeCoachPicture, type AiCoachResult } from './change';

// Server actions, so Next.js checks that a call comes from this site before it runs.
export async function changeCoachAction(input: unknown): Promise<AiCoachResult> {
  return changeCoach(input);
}

export async function changeCoachPictureAction(input: unknown): Promise<AiCoachResult> {
  return changeCoachPicture(input);
}
