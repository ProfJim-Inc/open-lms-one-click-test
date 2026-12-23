import 'server-only';
import { LibraryListQuery, type LibraryContent } from '@open-lms/contracts';
import { fetchLibrary, type LibraryItem } from '../../../../../_api/library';
import { failureOf, type Failure } from '../../_actions/outcome';

/** An item of the library as a course needs it: enough to copy it into a module. */
export interface LibraryPick {
  id: string;
  title: string;
  description: string | null;
  content: LibraryContent;
  thumbnailUrl: string | null;
}

export type FindResult = { kind: 'found'; items: LibraryPick[]; next: string | null } | Failure;

const Question = LibraryListQuery.pick({ search: true, cursor: true });
const FIND_PAGE = '20';

// A course cannot take an item of a type newer than this build from here.
function toPick({ id, title, description, content, thumbnailUrl }: LibraryItem): LibraryPick[] {
  return content.kind === 'other' ? [] : [{ id, title, description, content, thumbnailUrl }];
}

/** One page of the library for a search, newest first. Called from the browser, so it is checked. */
export async function findItems(input: unknown): Promise<FindResult> {
  const question = Question.safeParse(input);
  if (!question.success) {
    return { kind: 'failed', requestId: null };
  }
  const { search, cursor } = question.data;
  const query = new URLSearchParams({
    ...(search ? { search } : {}),
    ...(cursor ? { cursor } : {}),
    forCourse: 'true',
    limit: FIND_PAGE,
  });
  const answer = await fetchLibrary(query.toString());
  return answer.ok
    ? { kind: 'found', items: answer.data.items.flatMap(toPick), next: answer.data.nextCursor }
    : failureOf(answer);
}
