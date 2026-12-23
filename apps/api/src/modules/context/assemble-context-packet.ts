import { type ItemKind } from '@open-lms/contracts';
import { type Database } from '@open-lms/db';
import { silentLog, type Log, type LogEntry } from '../../http/request-context.js';
import { getLearnerProfile } from '../profile/profile.service.js';
import { buildContextPacket, type ContextPacketResult } from './build-context-packet.js';
import { findGrantedSources } from './consent.queries.js';
import { installModeOf } from './install-mode.js';
import { type ContextRecords } from './packet-rules.js';
import { findPolicy } from './policy.queries.js';

export interface AssembleInput {
  organisationId: string;
  userId: string;
  item: { id: string; kind: ItemKind };
  attemptId: string;
  resultUrl: string;
  locale?: string;
  /** Fetched by connectors for this launch. */
  records?: ContextRecords;
  now: Date;
  /** Usually `contextInstallMode(process.env)`; unset or unknown is `internal-only`. */
  installMode?: string;
  /** Usually the route handler's `log`, so the line carries the request id and the caller. */
  log?: Log;
}

export type AssembledPacket = ContextPacketResult | { ok: false; reason: 'not-found' };

// Ids, counts and block names only: the packet itself holds names, skills and record titles.
function outcomeOf(item: AssembleInput['item'], result: AssembledPacket): LogEntry {
  if (!result.ok) {
    return { level: 'info', msg: 'context packet refused', itemId: item.id, reason: result.reason };
  }
  const { weakSkills, context } = result.packet;
  return {
    level: 'info',
    msg: 'context packet built',
    itemId: item.id,
    itemKind: item.kind,
    weakSkillCount: weakSkills.length,
    blocks: Object.keys(context ?? {}),
  };
}

/**
 * Reads the learner's profile, the item's policy and the learner's consents, all in one
 * organisation, and builds the packet from them. No policy row means the item gets nothing.
 */
export async function assembleContextPacket(
  db: Database,
  input: AssembleInput,
): Promise<AssembledPacket> {
  const { log = silentLog, ...rest } = input;
  const result = await assemble(db, rest);
  log(outcomeOf(input.item, result));
  return result;
}

async function assemble(db: Database, input: Omit<AssembleInput, 'log'>): Promise<AssembledPacket> {
  const { organisationId, userId, installMode, ...launch } = input;
  // Nothing about the learner is even read on an install that may send nothing.
  const mode = installModeOf(installMode);
  if (mode === 'internal-only') {
    return { ok: false, reason: 'internal-only' };
  }
  const profile = await getLearnerProfile(db, organisationId, userId);
  if (!profile) {
    return { ok: false, reason: 'not-found' };
  }
  const [policy, granted] = await Promise.all([
    findPolicy(db, { organisationId, itemId: launch.item.id }),
    findGrantedSources(db, { organisationId, userId }),
  ]);
  return buildContextPacket({
    ...launch,
    profile,
    policy: policy?.allowedFields ?? [],
    consents: new Set(granted),
    installMode: mode,
  });
}
