import 'server-only';
import { MAX_SEARCH_LENGTH } from '@open-lms/contracts';
import type { Course } from '../../../../_api/course-shape';
import { fetchReportCourses } from '../../../../_api/courses';
import type { LearnerCounts } from './model';

const PAGE_SIZE = '100';
/** Enough for a thousand drafts. A draft beyond that is shown without its numbers. */
const MOST_PAGES = 10;

/**
 * How many learners each of these drafts has, by id. `query` narrows the list they are looked up
 * in, as the API is asked. A draft whose numbers could not be read is left out.
 */
export async function loadDraftCounts(
  ids: readonly string[],
  query: string,
): Promise<ReadonlyMap<string, LearnerCounts>> {
  const wanted = new Set(ids);
  const found = new Map<string, LearnerCounts>();
  const asked = new URLSearchParams(query);
  asked.set('published', 'false');
  asked.set('limit', PAGE_SIZE);
  for (let page = 0; page < MOST_PAGES && found.size < wanted.size; page += 1) {
    const answer = await fetchReportCourses(asked.toString());
    if (!answer.ok) {
      return found;
    }
    for (const { id, learners, completed } of answer.data.items) {
      if (wanted.has(id)) {
        found.set(id, { learners, completed });
      }
    }
    if (answer.data.nextCursor === null) {
      return found;
    }
    asked.set('cursor', answer.data.nextCursor);
  }
  return found;
}

/** The same for one course, which the API lists by its title. Null for a published one. */
export async function loadCountsOf({
  id,
  title,
  published,
}: Course): Promise<LearnerCounts | null> {
  if (published) {
    return null;
  }
  const query = new URLSearchParams({ search: title.slice(0, MAX_SEARCH_LENGTH) });
  return (await loadDraftCounts([id], query.toString())).get(id) ?? null;
}
