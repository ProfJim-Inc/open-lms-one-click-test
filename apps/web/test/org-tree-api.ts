import type { OrgUnit, OrgUnitMember } from '@open-lms/contracts';
import { vi } from 'vitest';

const PAGE = 25;

/** Answers the page's reads from a list of units, as the web server does, and counts them. */
export interface FakeTreeApi {
  units: OrgUnit[];
  members: OrgUnitMember[];
  asked: URLSearchParams[];
  /** While true, every read fails as a lost connection does. */
  down: boolean;
}

function pageOf<T>(items: readonly T[], cursor: string | null): object {
  const from = Number(cursor ?? 0);
  const next = from + PAGE < items.length ? String(from + PAGE) : null;
  return { ok: true, data: { items: items.slice(from, from + PAGE), nextCursor: next } };
}

function answerTo(api: FakeTreeApi, query: URLSearchParams): object {
  const { units, members } = api;
  const cursor = query.get('cursor');
  if (query.get('view') === 'members') {
    const q = query.get('q') ?? '';
    return pageOf(
      members.filter((member) => member.email.includes(q)),
      cursor,
    );
  }
  if (query.get('view') === 'unit') {
    const unit = units.find(({ id }) => id === query.get('id'));
    return unit ? { ok: true, data: unit } : { ok: false, problem: 'not_found', requestId: null };
  }
  const q = query.get('q')?.toLowerCase();
  const parent = query.get('parent');
  const found = units.filter((unit) =>
    q === undefined ? unit.parentId === parent : unit.name.toLowerCase().includes(q),
  );
  return pageOf(found, cursor);
}

export function fakeTreeApi(units: OrgUnit[], members: OrgUnitMember[] = []): FakeTreeApi {
  const api: FakeTreeApi = { units, members, asked: [], down: false };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const query = new URL(url, 'http://web.test').searchParams;
      api.asked.push(query);
      if (api.down) {
        throw new TypeError('no connection');
      }
      return Response.json(answerTo(api, query));
    }),
  );
  return api;
}
