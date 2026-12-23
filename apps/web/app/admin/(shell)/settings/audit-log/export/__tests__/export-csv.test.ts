// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signedInAs } from '../../../../../../../test/me';
import { fetchAuditCsv } from '../../../../../../_api/audit-events';
import { loadMe } from '../../../../../../_api/me';
import { GET } from '../route';

vi.mock('../../../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../../../../_api/audit-events', () => ({ fetchAuditCsv: vi.fn() }));

const CSV = '\ufeff"Who"\r\n';
const get = (query = '') =>
  GET(new Request(`http://web.test/admin/settings/audit-log/export${query}`));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadMe).mockResolvedValue(signedInAs('it_admin'));
  const data = new TextEncoder().encode(CSV).buffer as ArrayBuffer;
  vi.mocked(fetchAuditCsv).mockResolvedValue({ ok: true, data });
});

describe('the file of the audit log', () => {
  it('is the bytes the API sent, to be saved and never kept by a cache', async () => {
    const response = await get();
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new TextEncoder().encode(CSV));
    expect(Object.fromEntries(response.headers)).toMatchObject({
      'cache-control': 'no-store',
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="audit-log.csv"',
    });
  });

  it("asks for the page's filters, and for no single page", async () => {
    await get('?who=directory&from=2026-12-01T00:00:00.000Z&after=c1');
    expect(vi.mocked(fetchAuditCsv).mock.calls[0]?.[0]).toBe(
      'actorType=scim_token&from=2026-12-01T00%3A00%3A00.000Z',
    );
  });

  it('is refused, unread, to someone who may not open the page', async () => {
    vi.mocked(loadMe).mockResolvedValue(signedInAs('author'));
    expect((await get()).status).toBe(403);
    expect(fetchAuditCsv).not.toHaveBeenCalled();
  });

  it.each([
    ['query_too_broad', 400, 400],
    ['forbidden', 403, 403],
    ['unreachable', 0, 502],
    ['unexpected', 200, 502],
  ] as const)('says %s (%i) as %i and nothing else', async (code, status, answered) => {
    const failure = { code, status, requestId: null };
    vi.mocked(fetchAuditCsv).mockResolvedValue({ ok: false, failure });
    const response = await get();
    expect([response.status, await response.text()]).toEqual([answered, '']);
  });
});
