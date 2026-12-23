import { z } from 'zod';
import { ContextPolicy, ContextSource } from './context-policy.js';
import { hasUniqueKeys } from './unique.js';

/** The item a policy is for. Any id Postgres can hold, in lower case like the groups' ids. */
export const ContextPolicyParams = z.object({ itemId: z.guid().toLowerCase() });
export type ContextPolicyParams = z.infer<typeof ContextPolicyParams>;

/** What an admin sends to set an item's policy; the item comes from the path. */
export const ContextPolicyBody = z.strictObject({
  allowedFields: ContextPolicy.shape.allowedFields,
});
export type ContextPolicyBody = z.infer<typeof ContextPolicyBody>;

/** An item's policy. With no stored policy it is `allowedFields: []` and has no `updatedAt`. */
export const ContextPolicyResponse = ContextPolicy.extend({
  updatedAt: z.iso.datetime().optional(),
});
export type ContextPolicyResponse = z.infer<typeof ContextPolicyResponse>;

const NoticeVersion = z.string().min(1).max(100);

/**
 * The sources a learner's consent gates today. `hr` stays a `ContextSource`, but role, team and
 * skills go into a packet on the item's policy alone, so a consent for it would gate nothing.
 */
export const ConsentSource = ContextSource.exclude(['hr']);
export type ConsentSource = z.infer<typeof ConsentSource>;

/**
 * A learner's answer for one source, with the version of the notice text they were shown. The
 * server refuses any version but its current one for that source.
 */
export const ConsentBody = z.strictObject({
  granted: z.boolean(),
  noticeVersion: NoticeVersion,
});
export type ConsentBody = z.infer<typeof ConsentBody>;

/** A learner's current answer for one source. A source never answered is no, with no date. */
export const ConsentStatus = z.object({
  source: ConsentSource,
  granted: z.boolean(),
  updatedAt: z.iso.datetime().optional(),
});
export type ConsentStatus = z.infer<typeof ConsentStatus>;

/** One source in the list, with the version of the notice to show before asking again. */
export const ConsentListItem = ConsentStatus.extend({ noticeVersion: NoticeVersion });
export type ConsentListItem = z.infer<typeof ConsentListItem>;

const listsEverySourceOnce = (consents: readonly ConsentStatus[]): boolean =>
  consents.length === ConsentSource.options.length &&
  hasUniqueKeys(consents, (consent) => consent.source);

export const ConsentsResponse = z.object({
  consents: z.array(ConsentListItem).refine(listsEverySourceOnce, 'List every source once'),
});
export type ConsentsResponse = z.infer<typeof ConsentsResponse>;
