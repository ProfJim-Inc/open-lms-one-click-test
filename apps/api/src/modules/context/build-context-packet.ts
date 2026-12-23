import {
  CONTEXT_PACKET_VERSION,
  ContextPacket,
  MAX_PACKET_LIFETIME_MS,
  type ContextField,
  type ContextSource,
  type ItemKind,
  type LearnerProfile,
} from '@open-lms/contracts';
import { LEARNER_RULES, RECORD_RULES, weakSkillsOf, type ContextRecords } from './packet-rules.js';

/** `internal-only` installs keep every learner detail inside the network. */
export type InstallMode = 'connected' | 'internal-only';

export interface ContextPacketInput {
  profile: LearnerProfile;
  item: { id: string; kind: ItemKind };
  policy: readonly ContextField[];
  /** The sources the learner said yes to. */
  consents: ReadonlySet<ContextSource>;
  /** Fetched by connectors for this launch; a missing or empty list is left out. */
  records?: ContextRecords;
  attemptId: string;
  resultUrl: string;
  locale?: string;
  now: Date;
  installMode: InstallMode;
}

export type ContextPacketResult =
  { ok: true; packet: ContextPacket } | { ok: false; reason: 'internal-only' };

function learnerOf(profile: LearnerProfile, allowed: ReadonlySet<ContextField>) {
  return LEARNER_RULES.filter((rule) => allowed.has(rule.field)).reduce<ContextPacket['learner']>(
    (learner, rule) => ({ ...learner, ...rule.pick(profile) }),
    {},
  );
}

function contextOf(input: ContextPacketInput, allowed: ReadonlySet<ContextField>) {
  const blocks = RECORD_RULES.filter(
    (rule) => allowed.has(rule.field) && input.consents.has(rule.consent),
  )
    .map((rule) => [rule.field, input.records?.[rule.field] ?? []] as const)
    .filter(([, records]) => records.length > 0);
  return blocks.length > 0 ? Object.fromEntries(blocks) : undefined;
}

/**
 * Builds what one item receives at launch: only fields the admin allows, and for outside
 * records only sources the learner agreed to. Throws if the result breaks the contract,
 * since that is a bug in the caller's input, not a refusal.
 */
export function buildContextPacket(input: ContextPacketInput): ContextPacketResult {
  if (input.installMode === 'internal-only') {
    return { ok: false, reason: 'internal-only' };
  }
  const allowed = new Set(input.policy);
  const context = contextOf(input, allowed);
  const packet = ContextPacket.parse({
    version: CONTEXT_PACKET_VERSION,
    item: input.item,
    attemptId: input.attemptId,
    resultUrl: input.resultUrl,
    ...(input.locale ? { locale: input.locale } : {}),
    learner: learnerOf(input.profile, allowed),
    weakSkills: allowed.has('skills') ? weakSkillsOf(input.profile) : [],
    ...(context ? { context } : {}),
    issuedAt: input.now.toISOString(),
    expiresAt: new Date(input.now.getTime() + MAX_PACKET_LIFETIME_MS).toISOString(),
  });
  return { ok: true, packet };
}
