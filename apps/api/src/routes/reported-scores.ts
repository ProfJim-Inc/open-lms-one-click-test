import { type ReportedScore } from '@open-lms/contracts';
import { type Database, type KeptResult, listKeptResults } from '@open-lms/db';
import { type cmi5, lti, type scorm } from '@open-lms/standards';
import { outcomeOf } from '../cmi5/outcome.js';

type Reported = Omit<ReportedScore, 'item'>;

type Judged = Pick<scorm.ScormOutcome, 'success' | 'scoreRaw' | 'scoreScaled'>;

function fromPackage({ success, scoreRaw, scoreScaled }: Judged, completed: boolean): Reported {
  const verdict = success === 'unknown' ? null : success;
  // Until then the content is still counting: a first right answer may be 25%.
  const final = completed || verdict !== null;
  return { scaled: scoreScaled, raw: scoreRaw, verdict, final };
}

// LTI has no pass mark, so a tool never says whether someone passed.
function fromTool(kept: NonNullable<KeptResult['lti']>): Reported {
  const { scoreScaled, final } = lti.scoreOutcome(kept);
  return { scaled: scoreScaled, raw: kept.scoreGiven, verdict: null, final };
}

function reportedBy({ scorm: run, cmi5: played, lti: result, completedAt }: KeptResult) {
  const completed = completedAt !== null;
  if (run) {
    return fromPackage(run, completed);
  }
  if (played) {
    return fromPackage(outcomeOf(played.record as cmi5.Cmi5Registration), completed);
  }
  return result && fromTool(result);
}

function toScore(kept: KeptResult): ReportedScore[] {
  const reported = reportedBy(kept);
  const says = reported && (reported.scaled ?? reported.raw ?? reported.verdict) !== null;
  return says ? [{ item: kept.item, ...reported }] : [];
}

/** Adds to each enrolment of a page what its content reported. */
export async function withScores<T extends { enrolmentId: string }>(
  db: Database,
  organisationId: string,
  items: readonly T[],
): Promise<(T & { scores: ReportedScore[] })[]> {
  const ids = items.map(({ enrolmentId }) => enrolmentId);
  const scores = new Map(ids.map((id): [string, ReportedScore[]] => [id, []]));
  for (const kept of await listKeptResults(db, organisationId, ids)) {
    scores.get(kept.enrolmentId)?.push(...toScore(kept));
  }
  return items.map((item) => ({ ...item, scores: scores.get(item.enrolmentId) ?? [] }));
}
