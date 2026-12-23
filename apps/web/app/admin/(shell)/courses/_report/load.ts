import 'server-only';
import { MAX_SEARCH_LENGTH } from '@open-lms/contracts';
import { fetchReportCourses } from '../../../../_api/courses';

/**
 * The course's title for its report. The API gives a progress reader titles in its list only, so
 * the address carries the title as a search, and what is shown is what the API lists for this id.
 */
export async function loadReportTitle(id: string, hint: unknown): Promise<string | null> {
  if (typeof hint !== 'string' || hint.trim() === '') {
    return null;
  }
  const search = hint.slice(0, MAX_SEARCH_LENGTH);
  const answer = await fetchReportCourses(new URLSearchParams({ search, limit: '100' }).toString());
  return answer.ok ? (answer.data.items.find((course) => course.id === id)?.title ?? null) : null;
}
