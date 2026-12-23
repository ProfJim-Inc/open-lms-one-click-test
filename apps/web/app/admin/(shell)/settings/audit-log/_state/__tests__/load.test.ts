import type { AuditEvent } from '@open-lms/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { anAuditEvent } from '../../../../../../../test/audit';
import { aPerson, PERSON_ID } from '../../../../../../../test/people';
import { fetchAuditEvents } from '../../../../../../_api/audit-events';
import { loadPerson } from '../../../../../../_api/people';
import { NO_FILTERS } from '../address';
import { loadAudit } from '../load';

vi.mock('../../../../../../_api/audit-events', () => ({ fetchAuditEvents: vi.fn() }));
vi.mock('../../../../../../_api/people', () => ({ loadPerson: vi.fn() }));
vi.mock('../units', () => ({ unitNamesOf: vi.fn().mockResolvedValue({ u1: 'Sales' }) }));

const page = (items: AuditEvent[], nextCursor: string | null = null) =>
  ({ ok: true, data: { items, nextCursor } }) as const;

beforeEach(() => {
  vi.mocked(fetchAuditEvents).mockReset();
  vi.mocked(loadPerson).mockReset();
});

describe('reading a page of the log', () => {
  it('gives the records and where the next page starts', async () => {
    const event = anAuditEvent();
    vi.mocked(fetchAuditEvents).mockResolvedValue(page([event], 'c2'));
    expect(await loadAudit(NO_FILTERS)).toEqual({
      kind: 'records',
      state: NO_FILTERS,
      records: [event],
      units: { u1: 'Sales' },
      next: 'c2',
      recovered: false,
      names: { who: null, about: null },
    });
  });

  it('goes back to the newest page when only the page link is bad', async () => {
    vi.mocked(fetchAuditEvents)
      .mockResolvedValueOnce({ ok: false, kind: 'invalid', paths: ['query.cursor'] })
      .mockResolvedValueOnce(page([anAuditEvent()]));
    const view = await loadAudit({ ...NO_FILTERS, after: 'old' });
    expect(view).toMatchObject({ kind: 'records', recovered: true, state: { after: null } });
  });

  it('keeps a search the API stopped apart from other problems', async () => {
    vi.mocked(fetchAuditEvents).mockResolvedValueOnce({ ok: false, kind: 'too_broad' });
    expect(await loadAudit(NO_FILTERS)).toMatchObject({ problem: { kind: 'too_broad' } });
    vi.mocked(fetchAuditEvents).mockResolvedValueOnce({ ok: false, kind: 'forbidden' });
    expect(await loadAudit(NO_FILTERS)).toMatchObject({ problem: { kind: 'forbidden' } });
  });
});

describe('naming the people the filters hold', () => {
  it('takes the name from the records when they have it', async () => {
    const event = anAuditEvent({
      subject: { type: 'person', id: PERSON_ID, name: 'Rosa Lind', status: 'removed' },
    });
    vi.mocked(fetchAuditEvents).mockResolvedValue(page([event]));
    const view = await loadAudit({ ...NO_FILTERS, about: PERSON_ID });
    expect(view.names).toEqual({ who: null, about: 'Rosa Lind' });
    expect(loadPerson).not.toHaveBeenCalled();
  });

  it('asks for the person otherwise, and says nothing when there is none', async () => {
    vi.mocked(fetchAuditEvents).mockResolvedValue(page([]));
    vi.mocked(loadPerson).mockResolvedValueOnce({ ok: true, data: aPerson() });
    expect((await loadAudit({ ...NO_FILTERS, who: PERSON_ID })).names.who).toBe('Farid Haddad');
    vi.mocked(loadPerson).mockResolvedValueOnce({ ok: false, kind: 'not_found' });
    expect((await loadAudit({ ...NO_FILTERS, who: PERSON_ID })).names.who).toBeNull();
  });

  it('does not look up the directory sync', async () => {
    vi.mocked(fetchAuditEvents).mockResolvedValue(page([]));
    await loadAudit({ ...NO_FILTERS, who: 'directory' });
    expect(loadPerson).not.toHaveBeenCalled();
  });
});
