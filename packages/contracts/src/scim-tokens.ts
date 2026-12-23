import { z } from 'zod';

/** What an IT admin sends to make an account sync (SCIM) token. */
export const NewScimTokenBody = z.strictObject({
  label: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^\p{Cc}]*$/u)
    .optional(),
});
export type NewScimTokenBody = z.infer<typeof NewScimTokenBody>;

/** What is known about a token after it was made. Never the secret. */
export const ScimToken = z.object({
  id: z.guid(),
  label: z.string().nullable(),
  createdAt: z.iso.datetime(),
  lastUsedAt: z.iso.datetime().nullable(),
  revokedAt: z.iso.datetime().nullable(),
});
export type ScimToken = z.infer<typeof ScimToken>;

export const ScimTokenList = z.object({ items: z.array(ScimToken) });
export type ScimTokenList = z.infer<typeof ScimTokenList>;

/** A token just made. This is the only answer that holds its secret. */
export const IssuedScimToken = ScimToken.extend({ token: z.string().min(1) });
export type IssuedScimToken = z.infer<typeof IssuedScimToken>;
