import { parseDuration } from '../../xapi/formats/duration.js';
import { formatTimestamp } from '../../xapi/formats/timestamp.js';
import { type Statement } from '../../xapi/statement/types.js';
import { CMI5_EXTENSIONS, type Cmi5Verb } from '../vocabulary.js';
import { cmi5VerbOf, timeOf } from './context.js';
import { auRecord, withRecord } from './records.js';
import {
  type Cmi5AuRecord,
  type Cmi5Registration,
  type Cmi5Score,
  type Cmi5Session,
  type Cmi5StatementKind,
} from './types.js';

const PERCENT = 100;

function scoreOf(statement: Statement): Cmi5Score | null {
  const score = statement.result?.score;
  return score === undefined
    ? null
    : {
        scaled: score.scaled ?? null,
        raw: score.raw ?? null,
        min: score.min ?? null,
        max: score.max ?? null,
      };
}

function progressOf(statement: Statement, record: Cmi5AuRecord): number | null {
  const value = statement.result?.extensions?.[CMI5_EXTENSIONS.progress];
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= PERCENT
    ? (value as number)
    : record.progress;
}

function laterOf(known: string | null, at: string): string {
  return known !== null && Date.parse(known) > Date.parse(at) ? known : at;
}

type Applied = { session: Cmi5Session; record: Cmi5AuRecord };

function applyJudgement(
  statement: Statement,
  verb: Cmi5Verb,
  at: string,
  applied: Applied,
): Applied {
  const { session, record } = applied;
  if (verb === 'completed') {
    return { session, record: { ...record, completedAt: at } };
  }
  const judgement = { at, score: scoreOf(statement) };
  if (verb === 'passed') {
    return { session, record: { ...record, passed: judgement } };
  }
  const later = record.failed === null || Date.parse(record.failed.at) <= Date.parse(at);
  return later ? { session, record: { ...record, failed: judgement } } : applied;
}

function applyVerb(statement: Statement, session: Cmi5Session, record: Cmi5AuRecord): Applied {
  const verb = cmi5VerbOf(statement);
  if (verb === undefined) {
    return { session, record };
  }
  const at = formatTimestamp(timeOf(statement));
  const next = { ...session, verbs: [...session.verbs, verb] };
  if (verb === 'initialized') {
    return { session: { ...next, phase: 'initialized', initializedAt: at }, record };
  }
  if (verb === 'terminated') {
    const seconds = parseDuration(statement.result?.duration ?? '') ?? 0;
    return {
      session: {
        ...next,
        phase: 'terminated',
        terminatedAt: at,
        terminatedReceivedAt: next.lastReceivedAt,
      },
      record: { ...record, totalSeconds: record.totalSeconds + seconds },
    };
  }
  return applyJudgement(statement, verb, at, { session: next, record });
}

/** The registration after an accepted cmi5 defined or allowed statement. */
export function applyStatement(
  registration: Cmi5Registration,
  statement: Statement,
  kind: Cmi5StatementKind,
  now: number,
): Cmi5Registration {
  const session = registration.session;
  if (session === null || kind === 'not-allowed') {
    return registration;
  }
  const record = auRecord(registration, session.activityId);
  const received = {
    ...session,
    latestAt: laterOf(session.latestAt, formatTimestamp(timeOf(statement))),
    lastReceivedAt: formatTimestamp(now),
  };
  const progressed = { ...record, progress: progressOf(statement, record) };
  const applied =
    kind === 'defined'
      ? applyVerb(statement, received, progressed)
      : { session: received, record: progressed };
  return { ...withRecord(registration, applied.record), session: applied.session };
}
