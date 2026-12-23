import { z } from 'zod';
import { hasUniqueKeys } from './unique.js';

/** Learner data a launched item may be given; anything not listed can never be sent. */
export const ContextField = z.enum([
  'role',
  'team',
  'skills',
  'accounts',
  'deals',
  'docs',
  'tickets',
]);
export type ContextField = z.infer<typeof ContextField>;

export const ContextPolicy = z.object({
  itemId: z.guid(),
  allowedFields: z
    .array(ContextField)
    .refine((fields) => hasUniqueKeys(fields, (field) => field), 'Each field may be listed once'),
});
export type ContextPolicy = z.infer<typeof ContextPolicy>;

export const ContextSource = z.enum(['hr', 'crm', 'docs', 'tickets']);
export type ContextSource = z.infer<typeof ContextSource>;

/** A learner's yes or no for one source; the packet leaves out sources without a yes. */
export const ConsentRef = z.object({
  userId: z.uuid(),
  source: ContextSource,
  granted: z.boolean(),
  at: z.iso.datetime(),
});
export type ConsentRef = z.infer<typeof ConsentRef>;
