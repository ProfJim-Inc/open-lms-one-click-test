import 'server-only';
import { PathLearnersQuery, type PathLearner, type PathReport } from '@open-lms/contracts';
import { fetchPathLearners, fetchPathReport } from '../../../../../_api/learning-paths';
import { onlyTheCursor, problemOf, type ListProblem } from '../../../../_list/problem';
import type { AddressParams } from '../../_list/list-state';

export type LearnersFilter = PathLearnersQuery['status'];

export type PathLearnersView =
  | {
      kind: 'learners';
      report: PathReport;
      learners: PathLearner[];
      filter: LearnersFilter;
      after: string | null;
      next: string | null;
    }
  | { kind: 'missing' }
  | { kind: 'problem'; problem: ListProblem };

const PAGE_SIZE = '50';
const { cursor: Cursor } = PathLearnersQuery.shape;

function askedFor({ after, show }: AddressParams): {
  after: string | null;
  filter: LearnersFilter;
} {
  const cursor = Cursor.safeParse(after);
  return {
    after: cursor.success ? (cursor.data ?? null) : null,
    filter: show === 'overdue' ? 'overdue' : 'all',
  };
}

/** One page of a path's people with its totals. A page link gone stale gives the first page. */
export async function loadPathLearners(
  pathId: string,
  params: AddressParams,
): Promise<PathLearnersView> {
  const { after, filter } = askedFor(params);
  const query = new URLSearchParams({
    limit: PAGE_SIZE,
    status: filter,
    ...(after === null ? {} : { cursor: after }),
  });
  const [report, page] = await Promise.all([
    fetchPathReport(pathId),
    fetchPathLearners(pathId, query.toString()),
  ]);
  if (!page.ok && onlyTheCursor(page, after)) {
    return loadPathLearners(pathId, { show: params.show });
  }
  if (report.ok && page.ok) {
    const { items: learners, nextCursor: next } = page.data;
    return { kind: 'learners', report: report.data, learners, filter, after, next };
  }
  const failure = report.ok ? page : report;
  if (failure.ok) {
    throw new Error('one of the two reads failed');
  }
  return failure.kind === 'not_found'
    ? { kind: 'missing' }
    : { kind: 'problem', problem: problemOf(failure) };
}
