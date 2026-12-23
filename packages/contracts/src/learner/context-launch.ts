import { z } from 'zod';

/**
 * What the course page needs to open a coach or roleplay: the address for its iframe, and the
 * signed packet to hand over in the start message. `signedPacket` is null when no context could
 * be built or signed: the item then runs as it does with no LMS behind it.
 */
export const ContextLaunchResponse = z.object({
  /** New on every launch. The result is reported under it; it is also the packet's `jti`. */
  launchId: z.guid(),
  launchUrl: z.url(),
  signedPacket: z.string().min(1).nullable(),
});
export type ContextLaunchResponse = z.infer<typeof ContextLaunchResponse>;
