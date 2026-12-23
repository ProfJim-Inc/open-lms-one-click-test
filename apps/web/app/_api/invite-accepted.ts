import 'server-only';
import { INVITE_ACCEPTED } from '@open-lms/contracts';
import { z } from 'zod';

/** What the API answered about a link: its status and whatever JSON came with it. */
export interface LinkAnswer {
  status: number;
  body: unknown;
}

const NOT_FOUND = 404;
const Refusal = z.object({
  error: z.object({
    code: z.literal('not_found'),
    details: z.array(z.object({ path: z.string(), message: z.string() })),
  }),
});

/**
 * Whether the person already came in through this link. The API answers it like any link that
 * does not work, with one detail added. This is the only place that knows the shape.
 */
export function wasAccepted({ status, body }: LinkAnswer): boolean {
  const refusal = Refusal.safeParse(body);
  return (
    status === NOT_FOUND &&
    refusal.success &&
    refusal.data.error.details.some(
      ({ path, message }) => path === INVITE_ACCEPTED.path && message === INVITE_ACCEPTED.message,
    )
  );
}
