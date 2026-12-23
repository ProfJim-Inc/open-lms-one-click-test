import { z } from 'zod';

export const SetupChoices = z.strictObject({
  signIn: z.enum(['company', 'google', 'password']),
  people: z.enum(['sync', 'first-sign-in', 'csv']),
  content: z.enum(['bring', 'upload', 'empty']),
});
export type SetupChoices = z.infer<typeof SetupChoices>;

const Version = z.int().nonnegative();

export const CompleteSetup = z.strictObject({
  // Trimming first would hide tabs and line breaks at the ends.
  name: z
    .string()
    .regex(/^[^\p{Cc}\p{Cs}]*$/u)
    .trim()
    .min(1)
    .max(80),
  choices: SetupChoices,
  version: Version,
});
export type CompleteSetup = z.infer<typeof CompleteSetup>;

export const Setup = z.object({
  name: z.string(),
  choices: SetupChoices.nullable(),
  completedAt: z.iso.datetime().nullable(),
  version: Version,
});
export type Setup = z.infer<typeof Setup>;
