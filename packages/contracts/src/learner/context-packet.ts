import { z } from 'zod';
import { SkillLevel } from './skills.js';

/** Bumped on any breaking change, so a launched item can tell which shape it received. */
export const CONTEXT_PACKET_VERSION = 1;

// Long enough to open a launch, short enough that a leaked packet is soon useless.
export const MAX_PACKET_LIFETIME_MS = 15 * 60 * 1000;

export const ItemKind = z.enum(['coach', 'roleplay', 'assessment']);
export type ItemKind = z.infer<typeof ItemKind>;

export const ContextRecord = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  url: z.url().optional(),
});
export type ContextRecord = z.infer<typeof ContextRecord>;

// A plain language tag such as en or en-GB; the item falls back to its own default without one.
const Locale = z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/);

const WeakSkill = z.object({
  skillId: z.uuid(),
  name: z.string().min(1),
  level: SkillLevel,
  target: SkillLevel,
});

function hasValidLifetime(packet: { issuedAt: string; expiresAt: string }): boolean {
  const lifetime = Date.parse(packet.expiresAt) - Date.parse(packet.issuedAt);
  return lifetime > 0 && lifetime <= MAX_PACKET_LIFETIME_MS;
}

/**
 * What one coach, roleplay or assessment receives at launch. Built from the learner profile and
 * holding only the fields the admin allows and the learner agreed to; it carries no learner id.
 * The item reports back to `resultUrl` with `attemptId`, which the LMS created for this launch.
 */
export const ContextPacket = z
  .object({
    version: z.literal(CONTEXT_PACKET_VERSION),
    item: z.object({ id: z.guid(), kind: ItemKind }),
    attemptId: z.uuid(),
    resultUrl: z.url(),
    locale: Locale.optional(),
    learner: z.object({
      role: z.string().min(1).optional(),
      teams: z.array(z.string().min(1)).optional(),
    }),
    weakSkills: z.array(WeakSkill),
    context: z
      .object({
        accounts: z.array(ContextRecord).optional(),
        deals: z.array(ContextRecord).optional(),
        docs: z.array(ContextRecord).optional(),
        tickets: z.array(ContextRecord).optional(),
      })
      .optional(),
    issuedAt: z.iso.datetime(),
    expiresAt: z.iso.datetime(),
  })
  .refine(hasValidLifetime, 'expiresAt must be after issuedAt and within the maximum lifetime');
export type ContextPacket = z.infer<typeof ContextPacket>;
