import { AUDIT_LIMITS, AuditEventsQuery, laterThan } from '@open-lms/contracts';
import { z } from 'zod';
import { readParam, type AddressParams } from '../../../../_list/search-state';
import { ACTION_GROUPS, GROUP_KEYS, type ActionGroup } from '../_copy/actions';

export const AUDIT_PATH = '/admin/settings/audit-log';
export const PAGE_SIZE = AUDIT_LIMITS.defaultPageSize;
/** Stands for the directory sync in the "who" filter, which takes a person's id otherwise. */
export const DIRECTORY = 'directory';

/** What decides which records the log shows. It lives in the address. */
export interface AuditState {
  group: ActionGroup | null;
  /** A person's id, or `directory` for every change the directory sync made. */
  who: string | null;
  /** A person the changes were made to. */
  about: string | null;
  /** Inclusive start and exclusive end, with an offset, as the API takes them. */
  from: string | null;
  to: string | null;
  /** The API's cursor for this page; null on the first page. */
  after: string | null;
}

const { shape } = AuditEventsQuery;
const Group = z.enum(GROUP_KEYS);
const Id = shape.actorId.unwrap();
const Who = z.union([z.literal(DIRECTORY), Id]);
const Time = shape.from.unwrap();

/** A start after its end is dropped as a pair: neither half alone is what was asked for. */
function range(from: string | null, to: string | null): Pick<AuditState, 'from' | 'to'> {
  const backwards = from !== null && to !== null && !laterThan(to, from);
  return backwards ? { from: null, to: null } : { from, to };
}

/** A mistyped address still shows the log: anything the API would refuse is dropped. */
export function parseAuditState(params: AddressParams): AuditState {
  return {
    group: readParam(Group, params.group),
    who: readParam(Who, params.who),
    about: readParam(Id, params.about),
    ...range(readParam(Time, params.from), readParam(Time, params.to)),
    after: readParam(shape.cursor.unwrap(), params.after),
  };
}

const ORDER = ['group', 'who', 'about', 'from', 'to', 'after'] as const;

/** The address of the log in this state. */
export function auditHref(state: AuditState): string {
  const kept = ORDER.flatMap((key) => {
    const value = state[key];
    return value === null ? [] : [[key, value] as [string, string]];
  });
  const query = new URLSearchParams(kept).toString();
  return query === '' ? AUDIT_PATH : `${AUDIT_PATH}?${query}`;
}

function setWho(query: URLSearchParams, who: string | null): void {
  if (who === DIRECTORY) {
    query.set('actorType', 'scim_token');
  } else if (who !== null) {
    query.set('actorId', who);
  }
}

function filtersOf(state: AuditState): URLSearchParams {
  const query = new URLSearchParams();
  setWho(query, state.who);
  if (state.about !== null) {
    query.set('subjectType', 'person');
    query.set('subjectId', state.about);
  }
  const actions = state.group === null ? [] : ACTION_GROUPS[state.group];
  actions.forEach((action) => query.append('action', action));
  const rest: [string, string | null][] = [
    ['from', state.from],
    ['to', state.to],
  ];
  rest.forEach(([name, value]) => value !== null && query.set(name, value));
  return query;
}

/** The query a file of the log is asked with: every record the filters leave, on any page. */
export const toApiFilters = (state: AuditState): string => filtersOf(state).toString();

/** The query the API is asked with: the same filters, one page. */
export function toApiQuery(state: AuditState): string {
  const query = filtersOf(state);
  if (state.after !== null) {
    query.set('cursor', state.after);
  }
  query.set('limit', String(PAGE_SIZE));
  return query.toString();
}

/** Where the page gets the file of what its filters leave. */
export const exportHref = (state: AuditState): string =>
  auditHref({ ...state, after: null }).replace(AUDIT_PATH, `${AUDIT_PATH}/export`);

/** A new filter starts again at the first page. */
export const withFilters = (state: AuditState, change: Partial<AuditState>): AuditState => ({
  ...state,
  ...change,
  after: null,
});

export const NO_FILTERS: AuditState = {
  group: null,
  who: null,
  about: null,
  from: null,
  to: null,
  after: null,
};

export const hasFilters = (state: AuditState): boolean =>
  auditHref({ ...state, after: null }) !== AUDIT_PATH;
