import 'server-only';
import { UnitProgressQuery } from '@open-lms/contracts';
import { fetchUnitProgress } from '../../../../_api/progress';

/** A team as the filter shows it, with the names of the teams it is in. */
export interface TeamOption {
  id: string;
  name: string;
  path: string;
}
export type TeamsFound =
  { kind: 'found'; teams: TeamOption[]; next: string | null } | { kind: 'failed' };

/** The teams whose name holds what was typed, or the ones at the top; `after` is a page's cursor. */
export async function findTeams(params: URLSearchParams): Promise<TeamsFound> {
  const typed = params.get('q')?.trim() ?? '';
  const after = params.get('after');
  const asked = { ...(typed && { q: typed }), ...(after && { cursor: after }) };
  const query = UnitProgressQuery.safeParse(asked);
  if (!query.success) {
    return { kind: 'failed' };
  }
  const answer = await fetchUnitProgress(new URLSearchParams(asked).toString());
  return answer.ok
    ? {
        kind: 'found',
        next: answer.data.nextCursor,
        teams: answer.data.items.map(({ id, name, path }) => ({
          id,
          name,
          path: path.map((above) => above.name).join(' / '),
        })),
      }
    : { kind: 'failed' };
}
