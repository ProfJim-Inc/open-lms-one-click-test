'use server';

import { changeLook, changePicture, type BrandResult } from './change';

// Server actions, so Next.js checks that a call comes from this site before it runs.
export async function changeLookAction(input: unknown): Promise<BrandResult> {
  return changeLook(input);
}

export async function changePictureAction(kind: unknown, input: unknown): Promise<BrandResult> {
  return changePicture(kind, input);
}
