import 'server-only';
import { loadMe, type Me } from '../../_api/me';
import { entryByKey } from '../_menu/menu';
import { decidePage, type AdminState } from './decide';

/** Why the data was not given: what the shell would say, or that the section is closed to them. */
export type DataRefusal = AdminState | { kind: 'page_refused'; requestId: null };

const PAGE_REFUSED = { kind: 'page_refused', requestId: null } as const;

/**
 * Declares a GET route that a page of the admin area reads from while it is open. It asks the
 * same question as the page: nothing is read before `/me` says the person may open the section.
 * What it reads is sent as JSON; a file brings its own `Response`.
 */
export function adminData<T>(
  key: string,
  read: (params: URLSearchParams, me: Me) => Promise<T>,
  refuse: (refusal: DataRefusal) => T,
) {
  const entry = entryByKey(key);
  return async function GET(request: Request): Promise<Response> {
    const decision = decidePage(await loadMe(), entry);
    const body =
      decision.kind === 'allow'
        ? await read(new URL(request.url).searchParams, decision.me)
        : refuse(decision.kind === 'state' ? decision.state : PAGE_REFUSED);
    const answer = body instanceof Response ? body : Response.json(body);
    answer.headers.set('Cache-Control', 'no-store');
    return answer;
  };
}
